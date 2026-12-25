import { Router, type Response } from 'express';
import {
  requireAuth,
  verifyPassword,
  signToken,
  verifyToken,
  revokeToken,
  setSessionCookie,
  clearSessionCookie,
  extractTokenFromRequest,
  DEFAULT_TOKEN_TTL_SECONDS,
  type AuthenticatedRequest,
} from './auth.ts';
import {
  findSellerByEmail,
  findSellerById,
  createSellerAccount,
  updateSellerProfile,
  getSellerProducts,
  createSellerProduct,
  updateSellerProduct,
  deleteSellerProduct,
  getSellerOrders,
  createSellerOrder,
  updateSellerOrder,
  deleteSellerOrder,
  getSellerActions,
  toggleSellerAction,
  regenerateSellerActions,
  computeSellerAnalytics,
} from './db.ts';
import { analyzeCsvNumericColumns, resolveImputedNumeric } from './mlEngine.ts';
import {
  isValidEmail,
  sendOrderConfirmationEmail,
  sendNotificationEmail,
  type OrderEmailItem,
} from './emailService.ts';
import type { DateRange, SalesChannel, OrderStatus } from '../src/types/index.ts';

const router = Router();

// --- Public Health Check ---
router.get('/health', (_req, res) => {
  res.json({ ok: true, service: 'nirnaya-api', timestamp: new Date().toISOString() });
});

// --- Auth Routes ---

router.post('/auth/login', (req, res) => {
  const { email, password } = req.body as { email?: string; password?: string };
  if (!email || !password || typeof email !== 'string' || typeof password !== 'string') {
    res.status(400).json({ code: 'INVALID_INPUT', error: 'Email and password are required.' });
    return;
  }

  const seller = findSellerByEmail(email);
  if (!seller || !verifyPassword(password, seller.passwordHash)) {
    res.status(401).json({ code: 'INVALID_CREDENTIALS', error: 'Invalid email or password.' });
    return;
  }

  const { token, payload } = signToken(seller.id, seller.email, DEFAULT_TOKEN_TTL_SECONDS);
  setSessionCookie(req, res, token, DEFAULT_TOKEN_TTL_SECONDS);

  res.json({
    accessToken: token,
    expiresAt: payload.exp * 1000,
    seller: seller.profile,
  });
});

router.post('/auth/signup', async (req, res) => {
  const { email, password, name, businessName, preferredLanguage } = req.body as {
    email?: string;
    password?: string;
    name?: string;
    businessName?: string;
    preferredLanguage?: 'en' | 'hi' | 'kn';
  };

  if (!email || !password || !name || typeof email !== 'string' || typeof password !== 'string') {
    res.status(400).json({ code: 'INVALID_INPUT', error: 'Name, email, and password are required.' });
    return;
  }
  if (password.length < 6) {
    res.status(400).json({ code: 'WEAK_PASSWORD', error: 'Password must be at least 6 characters.' });
    return;
  }

  const existing = findSellerByEmail(email);
  if (existing) {
    res.status(409).json({ code: 'EMAIL_EXISTS', error: 'An account with this email already exists.' });
    return;
  }

  const seller = await createSellerAccount({
    email,
    password,
    name,
    businessName: businessName || `${name}'s Store`,
    preferredLanguage,
  });

  const { token, payload } = signToken(seller.id, seller.email, DEFAULT_TOKEN_TTL_SECONDS);
  setSessionCookie(req, res, token, DEFAULT_TOKEN_TTL_SECONDS);

  res.status(201).json({
    accessToken: token,
    expiresAt: payload.exp * 1000,
    seller: seller.profile,
  });
});

router.post('/auth/demo', (req, res) => {
  const { sellerKey } = (req.body || {}) as { sellerKey?: 'angel' | 'apex' };
  const targetEmail =
    sellerKey === 'apex' ? 'vikram.bhatia@apexretail.in' : 'angelkumawat2810@gmail.com';
  const seller = findSellerByEmail(targetEmail);
  if (!seller) {
    res.status(404).json({ code: 'DEMO_NOT_FOUND', error: 'Demo seller profile not found.' });
    return;
  }

  const { token, payload } = signToken(seller.id, seller.email, DEFAULT_TOKEN_TTL_SECONDS);
  setSessionCookie(req, res, token, DEFAULT_TOKEN_TTL_SECONDS);

  res.json({
    accessToken: token,
    expiresAt: payload.exp * 1000,
    seller: seller.profile,
  });
});

router.get('/auth/session', (req, res) => {
  const { token } = extractTokenFromRequest(req);
  if (!token) {
    res.status(401).json({ code: 'NO_SESSION', error: 'Not signed in.' });
    return;
  }

  const verification = verifyToken(token);
  if (!verification.valid) {
    clearSessionCookie(req, res);
    res.status(401).json({
      code: verification.code,
      error:
        verification.code === 'TOKEN_EXPIRED'
          ? 'Your session has expired. Please sign in again.'
          : 'Invalid session token.',
    });
    return;
  }

  const seller = findSellerById(verification.payload.sub);
  if (!seller) {
    clearSessionCookie(req, res);
    res.status(401).json({ code: 'SELLER_NOT_FOUND', error: 'Seller account not found.' });
    return;
  }

  res.json({
    accessToken: token,
    expiresAt: verification.payload.exp * 1000,
    seller: seller.profile,
  });
});

router.post('/auth/logout', (req, res) => {
  const { token } = extractTokenFromRequest(req);
  if (token) {
    const verification = verifyToken(token);
    if (verification.valid) {
      revokeToken(verification.payload);
    }
  }
  clearSessionCookie(req, res);
  res.json({ ok: true });
});

// Allows testing expired-token handling end-to-end
router.post('/auth/expire-session', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  if (req.tokenPayload) {
    revokeToken(req.tokenPayload);
  }
  clearSessionCookie(req, res);
  res.json({ ok: true, message: 'Session token revoked server-side.' });
});

// --- Protected Seller Routes ---
router.use(requireAuth);

router.get('/seller/profile', (req: AuthenticatedRequest, res: Response) => {
  const seller = findSellerById(req.sellerId!);
  if (!seller) {
    res.status(404).json({ code: 'NOT_FOUND', error: 'Seller not found.' });
    return;
  }
  res.json({ profile: seller.profile });
});

router.patch('/seller/profile', async (req: AuthenticatedRequest, res: Response) => {
  const body = req.body || {};
  const sanitizedUpdates: Record<string, unknown> = {};
  if (typeof body.name === 'string' && body.name.trim()) sanitizedUpdates.name = body.name.trim();
  if (typeof body.businessName === 'string' && body.businessName.trim()) {
    sanitizedUpdates.businessName = body.businessName.trim();
  }
  if (typeof body.phone === 'string') sanitizedUpdates.phone = body.phone.trim();
  if (typeof body.gstin === 'string') sanitizedUpdates.gstin = body.gstin.trim();
  if (typeof body.hubLocation === 'string') sanitizedUpdates.hubLocation = body.hubLocation.trim();
  if (typeof body.primaryChannel === 'string') {
    sanitizedUpdates.primaryChannel = body.primaryChannel.trim();
  }
  if (
    body.preferredLanguage === 'en' ||
    body.preferredLanguage === 'hi' ||
    body.preferredLanguage === 'kn'
  ) {
    sanitizedUpdates.preferredLanguage = body.preferredLanguage;
  }
  if (body.guardrails && typeof body.guardrails === 'object') {
    sanitizedUpdates.guardrails = {
      maxDiscount: Number(body.guardrails.maxDiscount ?? 25),
      minMarginFloor: Number(body.guardrails.minMarginFloor ?? 15),
      maxAutoPOSpend: Number(body.guardrails.maxAutoPOSpend ?? 50000),
      emailAlerts: Boolean(body.guardrails.emailAlerts ?? body.guardrails.whatsappAlerts ?? true),
      dailyEmailDigest: Boolean(body.guardrails.dailyEmailDigest ?? true),
      lowStockGuardrail: Boolean(body.guardrails.lowStockGuardrail ?? true),
    };
  }
  if (body.privacySettings && typeof body.privacySettings === 'object') {
    const rawCap = Number(body.privacySettings.maxRecommendationsPerBucket ?? 3);
    sanitizedUpdates.privacySettings = {
      behavioralTracking: Boolean(body.privacySettings.behavioralTracking ?? true),
      locationPersonalization: Boolean(body.privacySettings.locationPersonalization ?? true),
      crossChannelAnalytics: Boolean(body.privacySettings.crossChannelAnalytics ?? true),
      deduplicateRecommendations: Boolean(body.privacySettings.deduplicateRecommendations ?? true),
      maxRecommendationsPerBucket: Math.max(1, Math.min(4, Number.isFinite(rawCap) ? Math.round(rawCap) : 3)),
    };
  }
  if (body.emailPreferences && typeof body.emailPreferences === 'object') {
    sanitizedUpdates.emailPreferences = {
      orderConfirmations: Boolean(body.emailPreferences.orderConfirmations ?? true),
      stockAndDemandAlerts: Boolean(body.emailPreferences.stockAndDemandAlerts ?? true),
      pricingAlerts: Boolean(body.emailPreferences.pricingAlerts ?? true),
    };
  }

  const updated = await updateSellerProfile(req.sellerId!, sanitizedUpdates);
  if (!updated) {
    res.status(404).json({ code: 'NOT_FOUND', error: 'Seller not found.' });
    return;
  }
  res.json({ profile: updated });
});

// --- Products Routes (Seller-Isolated) ---

router.get('/products', (req: AuthenticatedRequest, res: Response) => {
  const products = getSellerProducts(req.sellerId!);
  res.json({ products });
});

router.post('/products', async (req: AuthenticatedRequest, res: Response) => {
  const { name, sku, basePrice, sellingPrice, costPrice } = req.body || {};
  if (!name || typeof name !== 'string' || !name.trim()) {
    res.status(400).json({ code: 'INVALID_INPUT', error: 'Product name is required.' });
    return;
  }
  const product = await createSellerProduct(req.sellerId!, {
    ...req.body,
    sku,
    basePrice: Number(basePrice) || 999,
    sellingPrice: Number(sellingPrice) || Number(basePrice) || 999,
    costPrice: Number(costPrice) || 400,
  });
  res.status(201).json({ product });
});

router.patch('/products/:id', async (req: AuthenticatedRequest, res: Response) => {
  const id = String(req.params.id || '');
  const updated = await updateSellerProduct(req.sellerId!, id, req.body || {});
  if (!updated) {
    res.status(404).json({ code: 'NOT_FOUND', error: 'Product not found for this seller.' });
    return;
  }
  res.json({ product: updated });
});

router.delete('/products/:id', async (req: AuthenticatedRequest, res: Response) => {
  const id = String(req.params.id || '');
  const deleted = await deleteSellerProduct(req.sellerId!, id);
  if (!deleted) {
    res.status(404).json({ code: 'NOT_FOUND', error: 'Product not found for this seller.' });
    return;
  }
  res.json({ ok: true });
});

// --- Orders & Returns Routes (Seller-Isolated) ---

router.get('/orders', (req: AuthenticatedRequest, res: Response) => {
  const orders = getSellerOrders(req.sellerId!);
  res.json({ orders });
});

router.post('/orders', async (req: AuthenticatedRequest, res: Response) => {
  const { customerName, city, pincode, sku, quantity, amount, courierCost, channel, paymentMethod, status } =
    req.body || {};
  if (!customerName || !sku) {
    res.status(400).json({ code: 'INVALID_INPUT', error: 'Customer name and SKU are required.' });
    return;
  }
  const order = await createSellerOrder(req.sellerId!, {
    customerName,
    city: city || 'Mumbai',
    pincode: pincode || '400001',
    sku,
    quantity,
    amount,
    courierCost,
    channel,
    paymentMethod,
    status,
  });
  res.status(201).json({ order });
});

router.patch('/orders/:orderId', async (req: AuthenticatedRequest, res: Response) => {
  const orderId = String(req.params.orderId || '');
  const { status, returnReason } = req.body as { status?: OrderStatus; returnReason?: string };
  const allowedStatuses: OrderStatus[] = [
    'Pending Verification',
    'Verified via Email',
    'Ready to Pack',
    'Dispatched',
    'Delivered',
    'Returned',
    'RTO',
  ];
  if (status && !allowedStatuses.includes(status)) {
    res.status(400).json({ code: 'INVALID_STATUS', error: 'Invalid order status.' });
    return;
  }
  const updated = await updateSellerOrder(req.sellerId!, orderId, { status, returnReason });
  if (!updated) {
    res.status(404).json({ code: 'NOT_FOUND', error: 'Order not found for this seller.' });
    return;
  }
  res.json({ order: updated });
});

router.delete('/orders/:orderId', async (req: AuthenticatedRequest, res: Response) => {
  const orderId = String(req.params.orderId || '');
  const deleted = await deleteSellerOrder(req.sellerId!, orderId);
  if (!deleted) {
    res.status(404).json({ code: 'NOT_FOUND', error: 'Order not found for this seller.' });
    return;
  }
  res.json({ ok: true });
});

// --- Email Confirmation & Notification Routes (Resend HTTP API, Seller-Isolated) ---

router.post('/orders/confirm-email', async (req: AuthenticatedRequest, res: Response) => {
  const sellerId = req.sellerId!;
  const body = (req.body || {}) as {
    to?: string;
    email?: string;
    customerName?: string;
    orderId?: string;
    totalAmount?: number;
    items?: Array<{ name?: string; sku?: string; quantity?: number; price?: number }>;
  };

  const to = String(body.to ?? body.email ?? '').trim();
  const orderId = typeof body.orderId === 'string' ? body.orderId.trim() : '';

  if (!isValidEmail(to)) {
    res.status(400).json({ code: 'INVALID_EMAIL', error: 'Please provide a valid recipient email address.' });
    return;
  }

  if (!orderId || orderId.length > 100) {
    res.status(400).json({ code: 'INVALID_INPUT', error: 'A valid orderId is required.' });
    return;
  }

  const parsedTotal = Number(body.totalAmount);
  if (!Number.isFinite(parsedTotal) || parsedTotal < 0 || parsedTotal > 100_000_000) {
    res.status(400).json({ code: 'INVALID_INPUT', error: 'totalAmount must be a valid non-negative number.' });
    return;
  }

  // Scope lookup strictly to the authenticated seller's orders
  const sellerOrder = getSellerOrders(sellerId).find(
    (o) => o.orderId.toLowerCase() === orderId.toLowerCase()
  );

  const customerName =
    typeof body.customerName === 'string' && body.customerName.trim()
      ? body.customerName.trim().slice(0, 120)
      : sellerOrder?.customerName || 'Valued Customer';

  const items: OrderEmailItem[] = Array.isArray(body.items) && body.items.length > 0
    ? body.items
        .filter((it) => it && typeof it.name === 'string' && it.name.trim())
        .slice(0, 25)
        .map((it) => ({
          name: String(it.name).trim().slice(0, 160),
          sku: typeof it.sku === 'string' ? it.sku.trim().slice(0, 60) : undefined,
          quantity: Math.max(1, Math.min(10000, Math.round(Number(it.quantity) || 1))),
          price: Number.isFinite(Number(it.price)) && Number(it.price) >= 0 ? Number(it.price) : 0,
        }))
    : sellerOrder
    ? [
        {
          name: sellerOrder.productName,
          sku: sellerOrder.sku,
          quantity: sellerOrder.quantity,
          price: sellerOrder.quantity > 0 ? sellerOrder.amount / sellerOrder.quantity : sellerOrder.amount,
        },
      ]
    : [];

  const result = await sendOrderConfirmationEmail({
    to,
    customerName,
    orderId: sellerOrder?.orderId || orderId,
    totalAmount: parsedTotal,
    items,
  });

  if (!result.ok) {
    console.warn(`[email] Order confirmation failed for ${orderId} (${result.code}): ${result.error}`);
    res.status(result.status).json({ ok: false, code: result.code, error: result.error });
    return;
  }

  let updatedOrder = sellerOrder || null;
  if (sellerOrder && sellerOrder.status === 'Pending Verification') {
    updatedOrder = await updateSellerOrder(sellerId, sellerOrder.orderId, {
      status: 'Verified via Email',
    });
  }

  console.info(`[email] Order confirmation sent for ${orderId} to ${to} (id=${result.id})`);
  res.json({
    ok: true,
    id: result.id,
    orderId: sellerOrder?.orderId || orderId,
    order: updatedOrder,
  });
});

router.post('/notifications/send-email', async (req: AuthenticatedRequest, res: Response) => {
  const sellerId = req.sellerId!;
  const body = (req.body || {}) as {
    to?: string;
    email?: string;
    subject?: string;
    heading?: string;
    message?: string;
    actionLabel?: string;
    actionUrl?: string;
  };

  const to = String(body.to ?? body.email ?? '').trim();
  const subject = typeof body.subject === 'string' ? body.subject.trim() : '';
  const heading = typeof body.heading === 'string' ? body.heading.trim() : '';
  const message = typeof body.message === 'string' ? body.message.trim() : '';
  const actionLabel = typeof body.actionLabel === 'string' ? body.actionLabel.trim().slice(0, 60) : undefined;
  const actionUrl = typeof body.actionUrl === 'string' ? body.actionUrl.trim().slice(0, 500) : undefined;

  if (!isValidEmail(to)) {
    res.status(400).json({ code: 'INVALID_EMAIL', error: 'Please provide a valid recipient email address.' });
    return;
  }

  if (!subject || subject.length > 180) {
    res.status(400).json({ code: 'INVALID_INPUT', error: 'A subject line (up to 180 chars) is required.' });
    return;
  }

  if (!message || message.length > 4000) {
    res.status(400).json({ code: 'INVALID_INPUT', error: 'A notification message (up to 4000 chars) is required.' });
    return;
  }

  const result = await sendNotificationEmail({
    to,
    subject,
    heading: heading || subject,
    message,
    actionLabel,
    actionUrl,
  });

  if (!result.ok) {
    console.warn(`[email] Notification failed for seller=${sellerId} (${result.code}): ${result.error}`);
    res.status(result.status).json({ ok: false, code: result.code, error: result.error });
    return;
  }

  console.info(`[email] Notification sent for seller=${sellerId} to ${to} (id=${result.id})`);
  res.json({
    ok: true,
    id: result.id,
  });
});

// --- Action Items Routes (Seller-Isolated) ---

router.get('/actions', (req: AuthenticatedRequest, res: Response) => {
  const actions = getSellerActions(req.sellerId!);
  res.json({ actionItems: actions });
});

router.post('/actions/refresh', async (req: AuthenticatedRequest, res: Response) => {
  const actions = await regenerateSellerActions(req.sellerId!);
  res.json({ actionItems: actions });
});

router.patch('/actions/:id', async (req: AuthenticatedRequest, res: Response) => {
  const id = String(req.params.id || '');
  const updated = await toggleSellerAction(req.sellerId!, id);
  if (!updated) {
    res.status(404).json({ code: 'NOT_FOUND', error: 'Action item not found for this seller.' });
    return;
  }
  res.json({ actionItem: updated });
});

// --- Live Analytics Route (Seller-Isolated) ---

const handleAnalyticsSummary = (req: AuthenticatedRequest, res: Response) => {
  const dateRange = (req.query.dateRange as DateRange) || '30d';
  const channel = (req.query.channel as SalesChannel) || 'all';
  const summary = computeSellerAnalytics(req.sellerId!, dateRange, channel);
  res.json({ summary });
};

router.get('/analytics/summary', handleAnalyticsSummary);
router.get('/dashboard/summary', handleAnalyticsSummary);

// --- Real CSV Parsing & Importing Route (Seller-Isolated) ---

function parseCsvLines(csvText: string): string[][] {
  const rows: string[][] = [];
  let currentRow: string[] = [];
  let currentField = '';
  let inQuotes = false;

  const normalized = csvText.replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  for (let i = 0; i < normalized.length; i++) {
    const ch = normalized[i];
    if (ch === '"') {
      if (inQuotes && normalized[i + 1] === '"') {
        currentField += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      currentRow.push(currentField.trim());
      currentField = '';
    } else if (ch === '\n' && !inQuotes) {
      currentRow.push(currentField.trim());
      if (currentRow.some((c) => c !== '')) {
        rows.push(currentRow);
      }
      currentRow = [];
      currentField = '';
    } else {
      currentField += ch;
    }
  }
  if (currentField !== '' || currentRow.length > 0) {
    currentRow.push(currentField.trim());
    if (currentRow.some((c) => c !== '')) {
      rows.push(currentRow);
    }
  }
  return rows;
}

router.post('/import/csv', async (req: AuthenticatedRequest, res: Response) => {
  const sellerId = req.sellerId!;
  const { category, fileName, csvText } = req.body as {
    category?: 'orders' | 'products' | 'inventory' | 'returns';
    fileName?: string;
    csvText?: string;
  };

  if (!csvText || typeof csvText !== 'string' || !csvText.trim()) {
    res.status(400).json({ code: 'EMPTY_CSV', error: 'CSV content is empty.' });
    return;
  }

  const targetCategory = category || 'orders';
  const parsed = parseCsvLines(csvText);
  if (parsed.length < 2) {
    res.status(400).json({
      code: 'INVALID_CSV',
      error: 'CSV must contain a header row and at least one data row.',
    });
    return;
  }

  const headers = parsed[0].map((h) => h.toLowerCase().replace(/\s+/g, '_'));
  const dataRows = parsed.slice(1);

  let missingValues = 0;
  let imputedValues = 0;
  let outliersFlagged = 0;
  let duplicates = 0;
  let importedCount = 0;
  let updatedCount = 0;

  const existingProducts = getSellerProducts(sellerId);
  const existingOrders = getSellerOrders(sellerId);
  const seenOrderIds = new Set(existingOrders.map((o) => o.orderId.toLowerCase()));
  const seenSkus = new Set(existingProducts.map((p) => p.sku.toLowerCase()));

  const rowObjects: Record<string, string>[] = dataRows.map((row) => {
    const obj: Record<string, string> = {};
    headers.forEach((h, idx) => {
      const val = row[idx] ?? '';
      if (val === '') missingValues++;
      obj[h] = val;
    });
    return obj;
  });

  // Two-pass Paper 4 preprocessing: compute column medians & 3-sigma outlier bounds before ingestion
  const numericCols = [
    'selling_price',
    'amount',
    'courier_cost',
    'qty',
    'quantity',
    'base_price',
    'mrp',
    'cost_price',
    'stock_quantity',
    'stock',
  ];
  const csvStats = analyzeCsvNumericColumns(rowObjects, numericCols);
  const previewRows: Record<string, string | number>[] = [];

  for (const obj of rowObjects) {
    if (targetCategory === 'orders') {
      const orderId = obj.order_id || `ORD-CSV-${Math.floor(1000 + Math.random() * 8999)}`;
      const sku = (obj.sku || existingProducts[0]?.sku || 'NEW-SKU').toUpperCase();
      const matchedProd = existingProducts.find((p) => p.sku === sku);
      const rawPriceKey = obj.selling_price !== undefined ? 'selling_price' : 'amount';
      const resolvedAmount = resolveImputedNumeric(
        obj.selling_price ?? obj.amount,
        rawPriceKey,
        csvStats,
        matchedProd?.sellingPrice || 799
      );
      const resolvedCourier = resolveImputedNumeric(obj.courier_cost, 'courier_cost', csvStats, 90);
      const resolvedQty = resolveImputedNumeric(
        obj.qty ?? obj.quantity,
        obj.qty !== undefined ? 'qty' : 'quantity',
        csvStats,
        1
      );
      if (resolvedAmount.wasImputed) imputedValues++;
      if (resolvedCourier.wasImputed) imputedValues++;
      if (resolvedAmount.isOutlier || resolvedQty.isOutlier) outliersFlagged++;

      const amount = resolvedAmount.value;
      const courierCost = resolvedCourier.value;
      const quantity = Math.max(1, Math.round(resolvedQty.value));
      const paymentMethod = (obj.payment_method || 'PREPAID').toUpperCase() === 'COD' ? 'COD' : 'PREPAID';
      const channelRaw = (obj.channel || 'amazon').toLowerCase();
      const channel =
        channelRaw === 'flipkart' || channelRaw === 'meesho' || channelRaw === 'direct'
          ? channelRaw
          : 'amazon';

      if (seenOrderIds.has(orderId.toLowerCase())) {
        duplicates++;
      } else {
        seenOrderIds.add(orderId.toLowerCase());
        await createSellerOrder(sellerId, {
          orderId,
          sku,
          quantity,
          amount: amount || undefined,
          courierCost,
          channel,
          paymentMethod,
          customerName: obj.customer_name || 'CSV Buyer',
          city: obj.city || 'Pune',
          pincode: obj.customer_pincode || obj.pincode || '411001',
          date: obj.order_date && /^\d{4}-\d{2}-\d{2}$/.test(obj.order_date) ? obj.order_date : undefined,
        });
        importedCount++;
      }

      if (previewRows.length < 10) {
        previewRows.push({
          orderId,
          sku,
          qty: quantity,
          amount: amount || 799,
          channel,
          date: obj.order_date || new Date().toISOString().slice(0, 10),
        });
      }
    } else if (targetCategory === 'products') {
      const sku = (obj.sku || `SKU-${Date.now().toString().slice(-4)}`).toUpperCase();
      const name = obj.name || obj.product_name || sku;
      const baseRes = resolveImputedNumeric(
        obj.base_price ?? obj.mrp,
        obj.base_price !== undefined ? 'base_price' : 'mrp',
        csvStats,
        999
      );
      const basePrice = Math.max(1, baseRes.value);
      const sellRes = resolveImputedNumeric(obj.selling_price, 'selling_price', csvStats, basePrice);
      const sellingPrice = sellRes.value;
      const costRes = resolveImputedNumeric(
        obj.cost_price,
        'cost_price',
        csvStats,
        Math.round(sellingPrice * 0.5)
      );
      const costPrice = costRes.value;
      const stockRes = resolveImputedNumeric(
        obj.stock_quantity ?? obj.stock,
        obj.stock_quantity !== undefined ? 'stock_quantity' : 'stock',
        csvStats,
        20
      );
      const stockQuantity = Math.max(0, Math.round(stockRes.value));

      if (baseRes.wasImputed) imputedValues++;
      if (sellRes.wasImputed) imputedValues++;
      if (costRes.wasImputed) imputedValues++;
      if (stockRes.wasImputed) imputedValues++;
      if (baseRes.isOutlier || sellRes.isOutlier || stockRes.isOutlier) outliersFlagged++;

      if (seenSkus.has(sku.toLowerCase())) {
        await updateSellerProduct(sellerId, sku, {
          name,
          basePrice,
          sellingPrice,
          costPrice,
          stockQuantity,
          category: obj.category || 'General',
        });
        updatedCount++;
      } else {
        seenSkus.add(sku.toLowerCase());
        await createSellerProduct(sellerId, {
          sku,
          name,
          category: obj.category || 'General',
          basePrice,
          sellingPrice,
          costPrice,
          stockQuantity,
          reorderLevel: Number(obj.reorder_level || 15),
          dailyVelocity: Number(obj.daily_velocity || 1.2),
        });
        importedCount++;
      }

      if (previewRows.length < 10) {
        previewRows.push({ sku, name, sellingPrice, costPrice, stockQuantity });
      }
    } else if (targetCategory === 'inventory') {
      const sku = (obj.sku || '').toUpperCase();
      const stockRes = resolveImputedNumeric(
        obj.stock_quantity ?? obj.stock,
        obj.stock_quantity !== undefined ? 'stock_quantity' : 'stock',
        csvStats,
        0
      );
      if (stockRes.wasImputed) imputedValues++;
      if (stockRes.isOutlier) outliersFlagged++;
      const stockQuantity = Math.max(0, Math.round(stockRes.value));
      if (sku && seenSkus.has(sku.toLowerCase())) {
        await updateSellerProduct(sellerId, sku, { stockQuantity });
        updatedCount++;
      }
      if (previewRows.length < 10) {
        previewRows.push({ sku: sku || 'N/A', stockQuantity });
      }
    } else if (targetCategory === 'returns') {
      const orderId = obj.order_id || '';
      const returnReason = obj.return_reason || 'Size / Fit Mismatch';
      const nextStatus: OrderStatus =
        (obj.status || '').toUpperCase() === 'RTO' ? 'RTO' : 'Returned';
      if (orderId) {
        const updated = await updateSellerOrder(sellerId, orderId, {
          status: nextStatus,
          returnReason,
        });
        if (updated) updatedCount++;
      }
      if (previewRows.length < 10) {
        previewRows.push({ orderId: orderId || 'N/A', status: nextStatus, returnReason });
      }
    }
  }

  await regenerateSellerActions(sellerId);

  const totalCells = Math.max(1, dataRows.length * headers.length);
  const healthScore = Math.max(
    40,
    Math.min(
      100,
      Math.round(
        100 -
          (missingValues / totalCells) * 35 -
          (duplicates / dataRows.length) * 30 -
          (outliersFlagged / dataRows.length) * 15
      )
    )
  );

  res.json({
    result: {
      category: targetCategory,
      fileName: fileName || 'upload.csv',
      healthScore,
      missingValues,
      imputedValues,
      outliersFlagged,
      duplicates,
      importedCount,
      updatedCount,
      totalRows: dataRows.length,
      previewRows,
    },
  });
});

export default router;
