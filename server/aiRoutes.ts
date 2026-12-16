import { Router, type Response } from 'express';
import { GoogleGenAI } from '@google/genai';
import { requireAuth, type AuthenticatedRequest } from './auth.ts';
import {
  findSellerById,
  getSellerProducts,
  getSellerOrders,
  getSellerActions,
  computeSellerAnalytics,
} from './db.ts';
import { optimizeProductPricingRL } from './mlEngine.ts';

const router = Router();
const PRIMARY_GEMINI_MODEL = 'gemini-4-hydrogen';
const FALLBACK_GEMINI_MODEL = 'gemini-3.5-flash-lite';
const PRIMARY_TIMEOUT_MS = 12000;
const FALLBACK_TIMEOUT_MS = 20000;
const QUOTA_COOLDOWN_MS = 15 * 60 * 1000;
let primaryQuotaCooldownUntil = 0;

// Enforce authentication on ALL AI routes
router.use(requireAuth);

function getGeminiClient():
  | { client: GoogleGenAI }
  | { errorStatus: number; code: string; message: string } {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || !apiKey.trim() || apiKey.trim() === 'MY_GEMINI_API_KEY') {
    return {
      errorStatus: 503,
      code: 'GEMINI_KEY_MISSING',
      message:
        'Gemini API key is not configured on the server. Set GEMINI_API_KEY in Settings > Secrets to enable live AI responses.',
    };
  }
  return {
    client: new GoogleGenAI({
      apiKey: apiKey.trim(),
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
        timeout: FALLBACK_TIMEOUT_MS,
      },
    }),
  };
}

class GeminiTimeoutError extends Error {
  constructor(ms: number) {
    super(`Gemini AI request timed out after ${Math.round(ms / 1000)}s`);
    this.name = 'GeminiTimeoutError';
  }
}

class InvalidAiFormatError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'InvalidAiFormatError';
  }
}

async function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      promise,
      new Promise<never>((_resolve, reject) => {
        timer = setTimeout(() => reject(new GeminiTimeoutError(ms)), ms);
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

function isRateLimitError(err: unknown): boolean {
  const status = (err as { status?: number })?.status;
  const raw = (err instanceof Error ? err.message : String(err)).toUpperCase();
  return (
    status === 429 ||
    raw.includes('RESOURCE_EXHAUSTED') ||
    raw.includes('RATE LIMIT') ||
    raw.includes('"CODE":429') ||
    raw.startsWith('429 ')
  );
}

function mapGeminiError(err: unknown): { status: number; code: string; message: string } {
  if (err instanceof GeminiTimeoutError) {
    return {
      status: 504,
      code: 'GEMINI_TIMEOUT',
      message: 'Gemini AI timed out while responding. Please retry in a few seconds.',
    };
  }
  if (err instanceof InvalidAiFormatError) {
    return {
      status: 502,
      code: 'INVALID_AI_FORMAT',
      message: err.message,
    };
  }

  const raw = err instanceof Error ? err.message : String(err);
  const statusMatch = (err as { status?: number })?.status;
  const lower = raw.toLowerCase();

  if (lower.includes('timeout') || lower.includes('aborted') || lower.includes('etimedout')) {
    return {
      status: 504,
      code: 'GEMINI_TIMEOUT',
      message: 'Gemini AI timed out while responding. Please retry in a few seconds.',
    };
  }
  if (raw.includes('API_KEY_INVALID') || statusMatch === 400) {
    return {
      status: 400,
      code: 'API_KEY_INVALID',
      message:
        'The configured Gemini API key appears invalid. Please verify GEMINI_API_KEY in Settings > Secrets.',
    };
  }
  if (raw.includes('PERMISSION_DENIED') || statusMatch === 403) {
    return {
      status: 403,
      code: 'PERMISSION_DENIED',
      message: 'Gemini API permission denied. Please check your API key in Settings > Secrets.',
    };
  }
  if (isRateLimitError(err)) {
    return {
      status: 429,
      code: 'RESOURCE_EXHAUSTED',
      message:
        'Gemini API rate limit or quota exceeded. Please retry shortly or check your quota in Settings > Secrets.',
    };
  }
  if (raw.includes('NOT_FOUND') || statusMatch === 404) {
    return {
      status: 404,
      code: 'MODEL_NOT_FOUND',
      message: 'Requested Gemini model was not found.',
    };
  }
  if (raw.includes('UNAVAILABLE') || raw.includes('"code":503') || statusMatch === 503) {
    return {
      status: 503,
      code: 'GEMINI_UNAVAILABLE',
      message: 'Gemini AI is experiencing temporary high demand. Please retry in a few seconds.',
    };
  }
  return {
    status: 502,
    code: 'GEMINI_UPSTREAM_ERROR',
    message: `Gemini AI request failed: ${raw}`,
  };
}

function isFailoverEligible(err: unknown): boolean {
  if (err instanceof GeminiTimeoutError) return true;
  if (isRateLimitError(err)) return true;
  const status = (err as { status?: number })?.status;
  const raw = (err instanceof Error ? err.message : String(err)).toUpperCase();
  return (
    status === 500 ||
    status === 502 ||
    status === 503 ||
    status === 504 ||
    raw.includes('UNAVAILABLE') ||
    raw.includes('TIMEOUT') ||
    raw.includes('ABORTED')
  );
}

function extractInteractionText(interaction: {
  output_text?: string;
  steps?: Array<{
    type?: string;
    content?: Array<{ type?: string; text?: string }>;
  }>;
}): string {
  if (typeof interaction.output_text === 'string' && interaction.output_text.trim()) {
    return interaction.output_text.trim();
  }
  if (Array.isArray(interaction.steps)) {
    const collected: string[] = [];
    for (const step of interaction.steps) {
      if (step?.type === 'model_output' && Array.isArray(step.content)) {
        for (const block of step.content) {
          if (block?.type === 'text' && typeof block.text === 'string' && block.text.trim()) {
            collected.push(block.text);
          }
        }
      }
    }
    const joined = collected.join('').trim();
    if (joined) return joined;
  }
  return '';
}

function parseJsonFromText(rawText: string): unknown {
  const stripped = rawText
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();

  try {
    return JSON.parse(stripped);
  } catch {
    // Attempt to isolate the outermost JSON object or array if surrounding prose slipped in
    const objStart = stripped.indexOf('{');
    const objEnd = stripped.lastIndexOf('}');
    if (objStart !== -1 && objEnd > objStart) {
      try {
        return JSON.parse(stripped.slice(objStart, objEnd + 1));
      } catch {
        // continue to array check
      }
    }
    const arrStart = stripped.indexOf('[');
    const arrEnd = stripped.lastIndexOf(']');
    if (arrStart !== -1 && arrEnd > arrStart) {
      try {
        return JSON.parse(stripped.slice(arrStart, arrEnd + 1));
      } catch {
        // throw structured format error below
      }
    }
    throw new InvalidAiFormatError('Gemini returned an unreadable JSON diagnosis. Please retry.');
  }
}

async function runGeminiInteraction(
  client: GoogleGenAI,
  params: {
    input: string;
    system_instruction: string;
    response_format?: {
      type: 'text';
      mime_type: 'application/json';
      schema?: Record<string, unknown>;
    };
  }
) {
  const tryModel = async (model: string, timeoutMs: number, retry503 = false) => {
    const invoke = () =>
      withTimeout(
        client.interactions.create(
          {
            model,
            input: params.input,
            system_instruction: params.system_instruction,
            ...(model === PRIMARY_GEMINI_MODEL ? { generation_config: { thinking_level: 'low' } } : {}),
            ...(params.response_format ? { response_format: params.response_format } : {}),
            store: false,
          },
          { maxRetries: 0 }
        ),
        timeoutMs
      );

    try {
      return await invoke();
    } catch (err) {
      const status = (err as { status?: number })?.status;
      const raw = (err instanceof Error ? err.message : String(err)).toUpperCase();
      const is503 = status === 503 || raw.includes('UNAVAILABLE');
      if (retry503 && is503) {
        await new Promise((r) => setTimeout(r, 400));
        return invoke();
      }
      throw err;
    }
  };

  if (Date.now() < primaryQuotaCooldownUntil) {
    return tryModel(FALLBACK_GEMINI_MODEL, FALLBACK_TIMEOUT_MS, true);
  }

  try {
    return await tryModel(PRIMARY_GEMINI_MODEL, PRIMARY_TIMEOUT_MS, false);
  } catch (err) {
    if (!isFailoverEligible(err)) {
      throw err;
    }
    if (isRateLimitError(err)) {
      primaryQuotaCooldownUntil = Date.now() + QUOTA_COOLDOWN_MS;
    }
    return tryModel(FALLBACK_GEMINI_MODEL, FALLBACK_TIMEOUT_MS, true);
  }
}

function buildSellerContextSummary(sellerId: string): string {
  const seller = findSellerById(sellerId);
  const products = getSellerProducts(sellerId);
  const orders = getSellerOrders(sellerId);
  const actions = getSellerActions(sellerId);
  const analytics = computeSellerAnalytics(sellerId, '30d', 'all');

  // Keep catalog concise (up to 30 key SKUs) so large CSV stores stay fast within token budgets
  const prioritizedProducts = [...products]
    .sort((a, b) => {
      const aUrgency =
        (a.daysOfStockLeft <= 7 ? 3 : 0) +
        (a.profit < 0 ? 3 : 0) +
        (a.returnRate >= 15 ? 2 : 0);
      const bUrgency =
        (b.daysOfStockLeft <= 7 ? 3 : 0) +
        (b.profit < 0 ? 3 : 0) +
        (b.returnRate >= 15 ? 2 : 0);
      if (bUrgency !== aUrgency) return bUrgency - aUrgency;
      return b.revenue - a.revenue;
    })
    .slice(0, 30);

  const productLines = prioritizedProducts.map(
    (p) =>
      `- ${p.sku} (${p.name}): Category=${p.category}, MRP=₹${p.basePrice}, Selling=₹${p.sellingPrice}, Cost=₹${p.costPrice}, Discount=${p.discountPercent}%, Stock=${p.stockQuantity} pcs, ReorderLevel=${p.reorderLevel}, Velocity=${p.dailyVelocity}/day, DaysLeft=${p.daysOfStockLeft}, MonthlySales=${p.monthlySales}, Revenue=₹${p.revenue}, NetProfit=₹${p.profit} (${p.profitMargin}%), ReturnRate=${p.returnRate}%, RTORate=${p.rtoRate}%, Stage=${p.lifecycleStage}, PrimaryReturnReason=${p.primaryReturnReason}`
  );

  const recentOrderLines = orders.slice(0, 12).map(
    (o) =>
      `- ${o.orderId} (${o.date}): ${o.sku} x${o.quantity}, ₹${o.amount}, ${o.paymentMethod}, Channel=${o.channel}, City=${o.city} (${o.pincode}), Risk=${o.riskLevel} (${o.riskScore}/100), Status=${o.status}`
  );

  const actionLines = actions.slice(0, 10).map(
    (a) =>
      `- [${a.priority.toUpperCase()}${a.completed ? ' - DONE' : ''}] ${a.title} (${a.relatedSku}): ${a.expectedBenefit}`
  );

  const ml = analytics.mlInsights;
  const forecastLines = (ml?.skuForecasts || []).slice(0, 15).map(
    (f) =>
      `- ${f.sku}: Regime=${f.demandRegime}, CV=${f.coefficientOfVariation}, Cluster=${f.fuzzyCluster} (${f.fuzzyConfidence}%), Predicted30d=${f.predicted30DayUnits} pcs, SafetyStock=${f.safetyStockUnits}, SuggestedReorder=${f.recommendedReorderQty} pcs, CorrelatedPeers=${f.correlatedPeers.map((p) => `${p.sku}(r=${p.pcc})`).join(',') || 'None'}`
  );
  const pricingLines = (ml?.pricingRecommendations || []).slice(0, 10).map(
    (pr) =>
      `- ${pr.sku}: Current=₹${pr.currentPrice} (${pr.currentDiscount}% off) -> RL-Optimal=₹${pr.optimalPrice} (${pr.optimalDiscount}% off), Margin=${pr.projectedMargin}%, ProfitGain=+₹${pr.profitGain}`
  );
  const bundleLines = (ml?.bundleMatches || []).slice(0, 6).map(
    (b) =>
      `- Bundle ${b.targetSku} (${b.targetName}) + ${b.partnerSku} (${b.partnerName}) @ ${b.suggestedBundleDiscount}% combo (Affinity=${Math.round(b.affinityScore * 100)}%)`
  );

  return [
    `SELLER PROFILE (Strictly isolated to sellerId=${sellerId}):`,
    `Business: ${seller?.profile.businessName || 'Seller Store'}`,
    `Owner: ${seller?.profile.name || 'Owner'}`,
    `Hub: ${seller?.profile.hubLocation || 'Primary Hub'}`,
    `Guardrails: MaxDiscount=${seller?.profile.guardrails.maxDiscount ?? 25}%, MinMarginFloor=${seller?.profile.guardrails.minMarginFloor ?? 15}%, MaxAutoPOSpend=₹${seller?.profile.guardrails.maxAutoPOSpend ?? 50000}`,
    ``,
    `30-DAY STORE METRICS:`,
    `- Total Sales: ₹${analytics.totalSales.toLocaleString('en-IN')}`,
    `- Total Orders: ${analytics.totalOrders}`,
    `- Net Profit: ₹${analytics.actualProfit.toLocaleString('en-IN')} (${analytics.profitMargin}% margin)`,
    `- Return Rate: ${analytics.returnRate}% (${analytics.returnedCount} returns)`,
    `- RTO Rate: ${analytics.rtoRate}% (${analytics.rtoCount} RTOs, Reverse Loss: ₹${analytics.reverseCourierLoss.toLocaleString('en-IN')})`,
    ``,
    `PRODUCT CATALOG (${products.length} total SKUs, showing ${prioritizedProducts.length}):`,
    ...(productLines.length ? productLines : ['- No products added yet.']),
    ``,
    `RECENT ORDERS (${orders.length} total logged):`,
    ...(recentOrderLines.length ? recentOrderLines : ['- No orders logged yet.']),
    ``,
    `FUZZY LIM FORECASTING & VOLATILITY (SD/CV/PCC Cross-Learning):`,
    ...(forecastLines.length ? forecastLines : ['- Insufficient SKU data.']),
    ``,
    `RL PROFIT-REWARD PRICING & BUNDLE RECOMMENDATIONS:`,
    ...(pricingLines.length ? pricingLines : ['- Current pricing near optimum.']),
    ...(bundleLines.length ? bundleLines : []),
    ``,
    ml?.returnModelMetrics
      ? `MAHALANOBIS + BOOSTED RETURN MODEL VALIDATION: Accuracy=${ml.returnModelMetrics.accuracy}%, Precision=${ml.returnModelMetrics.precision}%, Recall=${ml.returnModelMetrics.recall}% (${ml.returnModelMetrics.evaluatedOrders} resolved orders)`
      : ``,
    ``,
    `PENDING RECOMMENDATIONS (${actions.filter((a) => !a.completed).length} pending):`,
    ...(actionLines.length ? actionLines : ['- None.']),
  ]
    .filter((l) => l !== undefined)
    .join('\n');
}

function getLanguageInstruction(lang: string | undefined): string {
  if (lang === 'hi') {
    return 'Respond in clear, natural Hindi (Devanagari script) suitable for an Indian e-commerce seller, keeping SKUs and ₹ figures clear.';
  }
  if (lang === 'kn') {
    return 'Respond in clear, natural Kannada (ಕನ್ನಡ script) suitable for an Indian e-commerce seller, keeping SKUs and ₹ figures clear.';
  }
  return 'Respond in clear, concise, actionable English with ₹ currency figures.';
}

const EXPLAIN_RESPONSE_SCHEMA = {
  type: 'object',
  properties: {
    explanations: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          id: { type: 'string' },
          title: { type: 'string' },
          sku: { type: 'string' },
          category: { type: 'string' },
          whyDidItHappen: { type: 'string' },
          whatWillHappenNext: { type: 'string' },
          whatShouldIDo: { type: 'string' },
          evidenceNumbers: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                label: { type: 'string' },
                value: { type: 'string' },
              },
              required: ['label', 'value'],
            },
          },
        },
        required: [
          'id',
          'title',
          'sku',
          'category',
          'whyDidItHappen',
          'whatWillHappenNext',
          'whatShouldIDo',
          'evidenceNumbers',
        ],
      },
    },
  },
  required: ['explanations'],
} as const;

// POST /api/ai/copilot — Seller-isolated AI Decision Copilot
router.post('/copilot', async (req: AuthenticatedRequest, res: Response) => {
  const sellerId = req.sellerId!;
  const { message, history, language } = req.body as {
    message?: string;
    history?: Array<{ sender: 'user' | 'bot'; text: string }>;
    language?: string;
  };

  if (!message || typeof message !== 'string' || !message.trim()) {
    res.status(400).json({ code: 'INVALID_INPUT', error: 'Message is required.' });
    return;
  }

  const trimmedMessage = message.trim();
  if (trimmedMessage.length > 2000) {
    res.status(400).json({ code: 'INVALID_INPUT', error: 'Message must be 2000 characters or fewer.' });
    return;
  }

  const gemini = getGeminiClient();
  if ('errorStatus' in gemini) {
    res.status(gemini.errorStatus).json({ code: gemini.code, error: gemini.message });
    return;
  }

  try {
    const contextSummary = buildSellerContextSummary(sellerId);
    const cleanedHistory = Array.isArray(history)
      ? history
          .filter(
            (h): h is { sender: 'user' | 'bot'; text: string } =>
              Boolean(h) &&
              (h.sender === 'user' || h.sender === 'bot') &&
              typeof h.text === 'string' &&
              h.text.trim().length > 0
          )
          .slice(-6)
      : [];

    // Drop trailing duplicate if caller sent current user message inside history
    if (
      cleanedHistory.length > 0 &&
      cleanedHistory[cleanedHistory.length - 1].sender === 'user' &&
      cleanedHistory[cleanedHistory.length - 1].text.trim() === trimmedMessage
    ) {
      cleanedHistory.pop();
    }

    const historySnippet = cleanedHistory
      .map((h) => `${h.sender === 'user' ? 'Seller' : 'Nirnaya'}: ${h.text.trim().slice(0, 500)}`)
      .join('\n');

    const prompt = [
      contextSummary,
      historySnippet ? `\nRECENT CONVERSATION:\n${historySnippet}` : '',
      `\nSELLER QUESTION:\n${trimmedMessage}`,
    ]
      .filter(Boolean)
      .join('\n');

    const interaction = await runGeminiInteraction(gemini.client, {
      input: prompt,
      system_instruction:
        `You are Nirnaya, an expert e-commerce business decision copilot. ` +
        `Answer strictly using ONLY the authenticated seller's data provided in the context. Never invent SKUs, numbers, or data from other sellers. ` +
        `Highlight concrete SKUs, ₹ figures, and clear next actions. Keep responses under 220 words. ${getLanguageInstruction(language)}`,
    });

    const text = extractInteractionText(interaction);
    if (!text) {
      res.status(502).json({ code: 'EMPTY_AI_RESPONSE', error: 'Gemini returned an empty response.' });
      return;
    }

    res.json({ reply: text, sellerId });
  } catch (err) {
    const mapped = mapGeminiError(err);
    res.status(mapped.status).json({ code: mapped.code, error: mapped.message });
  }
});

// POST /api/ai/explain — Explainable AI Recommendations grounded in Seller's live records
router.post('/explain', async (req: AuthenticatedRequest, res: Response) => {
  const sellerId = req.sellerId!;
  const { language } = (req.body || {}) as { language?: string };

  const products = getSellerProducts(sellerId);
  const orders = getSellerOrders(sellerId);
  if (products.length === 0 && orders.length === 0) {
    res.status(400).json({
      code: 'NO_STORE_DATA',
      error: 'Add at least one product SKU or order before generating an AI diagnosis.',
    });
    return;
  }

  const gemini = getGeminiClient();
  if ('errorStatus' in gemini) {
    res.status(gemini.errorStatus).json({ code: gemini.code, error: gemini.message });
    return;
  }

  try {
    const contextSummary = buildSellerContextSummary(sellerId);
    const interaction = await runGeminiInteraction(gemini.client, {
      input: `${contextSummary}\n\nGenerate up to 3 top explainable operational decisions for this seller based strictly on their current products and orders.`,
      system_instruction:
        `You are Nirnaya's Explainable AI Engine. Produce structured diagnostic decisions strictly from the authenticated seller's live SKUs and metrics. ` +
        `Populate the JSON object with an "explanations" array (up to 3 items), each containing exact string fields: "id", "title", "sku", "category", "whyDidItHappen", "whatWillHappenNext", "whatShouldIDo", and "evidenceNumbers" (3-4 { "label": string, "value": string } items). ` +
        `${getLanguageInstruction(language)}`,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: EXPLAIN_RESPONSE_SCHEMA as unknown as Record<string, unknown>,
      },
    });

    const rawText = extractInteractionText(interaction);
    if (!rawText) {
      res.status(502).json({ code: 'EMPTY_AI_RESPONSE', error: 'Gemini returned an empty diagnosis.' });
      return;
    }

    const parsed = parseJsonFromText(rawText) as
      | Record<string, unknown>
      | Array<Record<string, unknown>>;
    const items = Array.isArray(parsed)
      ? parsed
      : Array.isArray(parsed?.explanations)
      ? (parsed.explanations as Array<Record<string, unknown>>)
      : null;

    if (!items || items.length === 0) {
      res.status(502).json({ code: 'INVALID_AI_FORMAT', error: 'Gemini returned invalid structured JSON.' });
      return;
    }

    const normalized = items.slice(0, 3).map((item: Record<string, unknown>, idx: number) => ({
      id: String(item.id || `ai-exp-${idx + 1}`),
      title: String(item.title || 'Operational Recommendation'),
      sku: String(item.sku || 'STORE'),
      category: String(item.category || 'Operations'),
      whyDidItHappen: String(item.whyDidItHappen || ''),
      whatWillHappenNext: String(item.whatWillHappenNext || ''),
      whatShouldIDo: String(item.whatShouldIDo || ''),
      evidenceNumbers: Array.isArray(item.evidenceNumbers)
        ? item.evidenceNumbers.map((ev: Record<string, unknown>) => ({
            label: String(ev.label || 'Metric'),
            value: String(ev.value || '-'),
          }))
        : [],
    }));

    res.json({ explanations: normalized, sellerId });
  } catch (err) {
    const mapped = mapGeminiError(err);
    res.status(mapped.status).json({ code: mapped.code, error: mapped.message });
  }
});

// POST /api/ai/forecast — Seller-isolated Demand & Reorder Brief
router.post('/forecast', async (req: AuthenticatedRequest, res: Response) => {
  const sellerId = req.sellerId!;
  const { language } = (req.body || {}) as { language?: string };

  const products = getSellerProducts(sellerId);
  const orders = getSellerOrders(sellerId);
  if (products.length === 0 && orders.length === 0) {
    res.status(400).json({
      code: 'NO_STORE_DATA',
      error: 'Add at least one product SKU or order before generating an AI demand brief.',
    });
    return;
  }

  const gemini = getGeminiClient();
  if ('errorStatus' in gemini) {
    res.status(gemini.errorStatus).json({ code: gemini.code, error: gemini.message });
    return;
  }

  try {
    const contextSummary = buildSellerContextSummary(sellerId);
    const interaction = await runGeminiInteraction(gemini.client, {
      input: `${contextSummary}\n\nProvide a concise 30-day demand & inventory risk brief highlighting stockout risks, surging SKUs, and reorder priorities.`,
      system_instruction:
        `You are Nirnaya's Demand Planning Engine. Analyze only the authenticated seller's products and order velocities. Keep output crisp (max 150 words) with bullet points. ${getLanguageInstruction(language)}`,
    });

    const text = extractInteractionText(interaction);
    if (!text) {
      res.status(502).json({ code: 'EMPTY_AI_RESPONSE', error: 'Gemini returned an empty response.' });
      return;
    }

    res.json({ brief: text, sellerId });
  } catch (err) {
    const mapped = mapGeminiError(err);
    res.status(mapped.status).json({ code: mapped.code, error: mapped.message });
  }
});

// POST /api/ai/whatif — AI Scenario Stress-Test for Seller's SKU
router.post('/whatif', async (req: AuthenticatedRequest, res: Response) => {
  const sellerId = req.sellerId!;
  const { sku, sellingPrice, discountPercent, expectedOrders, shippingCost, language } = (req.body ||
    {}) as {
    sku?: string;
    sellingPrice?: number;
    discountPercent?: number;
    expectedOrders?: number;
    shippingCost?: number;
    language?: string;
  };

  if (!sku || typeof sku !== 'string' || !sku.trim()) {
    res.status(400).json({ code: 'INVALID_INPUT', error: 'SKU is required.' });
    return;
  }

  const sellerProducts = getSellerProducts(sellerId);
  const product = sellerProducts.find((p) => p.sku === sku.trim());
  if (!product) {
    res.status(404).json({ code: 'NOT_FOUND', error: 'Product not found for your seller account.' });
    return;
  }

  const parseFiniteOr = (val: unknown, fallback: number, min = 0, max = 1_000_000): number | null => {
    if (val === undefined || val === null) return fallback;
    const num = Number(val);
    if (!Number.isFinite(num) || num < min || num > max) return null;
    return Math.round(num * 100) / 100;
  };

  const safePrice = parseFiniteOr(sellingPrice, product.sellingPrice, 0, 1_000_000);
  const safeDiscount = parseFiniteOr(discountPercent, product.discountPercent, 0, 100);
  const safeOrders = parseFiniteOr(expectedOrders, product.monthlySales, 0, 1_000_000);
  const safeShipping = parseFiniteOr(shippingCost, 100, 0, 100_000);

  if (safePrice === null || safeDiscount === null || safeOrders === null || safeShipping === null) {
    res.status(400).json({ code: 'INVALID_INPUT', error: 'Scenario inputs must be valid non-negative numbers.' });
    return;
  }

  const gemini = getGeminiClient();
  if ('errorStatus' in gemini) {
    res.status(gemini.errorStatus).json({ code: gemini.code, error: gemini.message });
    return;
  }

  try {
    const seller = findSellerById(sellerId);
    const guardrails = seller?.profile.guardrails;
    const maxDiscount = guardrails?.maxDiscount ?? 25;
    const minMarginFloor = guardrails?.minMarginFloor ?? 15;
    const pricingRec = optimizeProductPricingRL(product, guardrails);
    const prompt = [
      `Seller: ${seller?.profile.businessName || 'Seller Store'}`,
      `Guardrails: MaxDiscount=${maxDiscount}%, MinMarginFloor=${minMarginFloor}%`,
      `Product: ${product.name} (${product.sku})`,
      `Current: MRP ₹${product.basePrice}, Selling ₹${product.sellingPrice} (${product.discountPercent}% off), Cost ₹${product.costPrice}, MonthlyOrders ${product.monthlySales}, CurrentProfit ₹${product.profit}, ReturnRate ${product.returnRate}%`,
      `RL Profit-Reward Benchmark: OptimalPrice ₹${pricingRec.optimalPrice} (${pricingRec.optimalDiscount}% off, ProjectedMargin ${pricingRec.projectedMargin}%, MonthlyProfit ₹${pricingRec.projectedMonthlyProfit})`,
      `Proposed What-If Scenario: Selling ₹${safePrice}, Discount ${safeDiscount}%, ExpectedOrders ${safeOrders}, Shipping ₹${safeShipping}`,
      `Evaluate whether this scenario respects the seller's margin floor, compares well against the RL optimal price, and handles return-rate reality. Give a concise 3-bullet verdict.`,
    ].join('\n');

    const interaction = await runGeminiInteraction(gemini.client, {
      input: prompt,
      system_instruction: `You are Nirnaya's Pricing & Margin Guardrail Analyst. Be specific and concise (max 120 words). ${getLanguageInstruction(language)}`,
    });

    const text = extractInteractionText(interaction);
    if (!text) {
      res.status(502).json({ code: 'EMPTY_AI_RESPONSE', error: 'Gemini returned an empty analysis.' });
      return;
    }

    res.json({ analysis: text, sellerId });
  } catch (err) {
    const mapped = mapGeminiError(err);
    res.status(mapped.status).json({ code: mapped.code, error: mapped.message });
  }
});

export default router;

