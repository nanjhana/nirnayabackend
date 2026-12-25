export interface ProductPricingInput {
  id: string;
  costPrice: number;
  shippingCost: number;
  currentPrice: number;
  basePrice?: number;
  marketplaceFeeRate?: number; // dynamic by channel (e.g. amazon 0.12, flipkart 0.13, meesho 0.07, direct 0.025)
  demandElasticity?: number;   // negative number, e.g. -1.5
  competitorPrice?: number;
  currentOrders: number;
  returnRatePct?: number;      // e.g. 8.5 for 8.5%
  maxDiscountPct?: number;     // seller guardrail
  minMarginFloorPct?: number;  // seller guardrail
}

export interface DynamicPriceRecommendation {
  recommendedPrice: number;
  expectedOrders: number;
  marketplaceFee: number;
  netProfitPerUnit: number;
  netMarginPct: number;
  simulatedTotalProfit: number;
  profitLiftPercent: number;
  breakEvenPrice: number;
  actionTaken: string;
  stateKey: string;
  qValue: number;
  competitorGapPct: number;
  respectsGuardrails: boolean;
}

export interface RLRewardCurvePoint {
  multiplierPct: number;
  price: number;
  expectedOrders: number;
  netMarginPct: number;
  profit: number;
  reward: number;
  qValue: number;
  isOptimal: boolean;
}

export interface RLOptimizationResult {
  optimal: DynamicPriceRecommendation;
  baseline: DynamicPriceRecommendation;
  curve: RLRewardCurvePoint[];
  episodesTrained: number;
  channelFeeRatePct: number;
}

// Dynamic fee schedule across channels (replaces static flat 12% assumption)
export const CHANNEL_FEE_RATES: Record<'amazon' | 'flipkart' | 'meesho' | 'direct', number> = {
  amazon: 0.12,
  flipkart: 0.135,
  meesho: 0.07,
  direct: 0.025,
};

// Discretized price multipliers relative to currentPrice
const PRICE_ACTIONS = [-0.15, -0.10, -0.05, 0, 0.05, 0.10, 0.15, 0.20];

// Persistent in-memory Q-table keyed by state bucket (priceTier_demandTier_elasticityTier)
const qTable: Record<string, number[]> = {};

function getStateKey(input: ProductPricingInput): string {
  const ratio =
    input.competitorPrice && input.competitorPrice > 0
      ? input.currentPrice / input.competitorPrice
      : 1;
  const priceTier = ratio < 0.94 ? 'LOW' : ratio > 1.06 ? 'HIGH' : 'PARITY';
  const demandTier = input.currentOrders > 90 ? 'HIGH' : input.currentOrders > 30 ? 'MED' : 'LOW';
  const elasticityMag = Math.abs(input.demandElasticity ?? -1.4);
  const elastTier = elasticityMag >= 1.8 ? 'ELASTIC' : elasticityMag <= 1.0 ? 'INELASTIC' : 'BAL';
  return `${priceTier}_${demandTier}_${elastTier}`;
}

export function simulateDynamicPrice(
  input: ProductPricingInput,
  priceMultiplier: number
): DynamicPriceRecommendation {
  const feeRate = input.marketplaceFeeRate ?? 0.12;
  const elasticity = input.demandElasticity ?? -1.4;
  const returnRate = (input.returnRatePct ?? 4) / 100;
  const breakEvenPrice = Math.ceil((input.costPrice + input.shippingCost) / Math.max(0.2, 1 - feeRate));

  const candidatePrice = Math.max(
    breakEvenPrice,
    Math.round(input.currentPrice * (1 + priceMultiplier))
  );

  // Price change elasticity effect
  const priceChangePct =
    input.currentPrice > 0 ? (candidatePrice - input.currentPrice) / input.currentPrice : 0;

  // Cross-price competitor effect: being cheaper than competitor boosts conversion, overpriced penalizes it
  const competitorGapPct =
    input.competitorPrice && input.competitorPrice > 0
      ? ((candidatePrice - input.competitorPrice) / input.competitorPrice) * 100
      : 0;
  const competitorEffect =
    input.competitorPrice && input.competitorPrice > 0
      ? -0.35 * ((candidatePrice - input.competitorPrice) / input.competitorPrice)
      : 0;

  const demandFactor = Math.max(0.2, Math.min(2.1, 1 + elasticity * priceChangePct + competitorEffect));
  const expectedOrders = Math.max(1, Math.round(input.currentOrders * demandFactor));

  const marketplaceFee = Math.round(candidatePrice * feeRate * 100) / 100;
  const reverseFreightExpected = Math.round(input.shippingCost * returnRate * 0.9 * 100) / 100;
  const netProfitPerUnit =
    Math.round(
      (candidatePrice - input.costPrice - input.shippingCost - marketplaceFee - reverseFreightExpected) *
        100
    ) / 100;
  const netMarginPct =
    candidatePrice > 0 ? Math.round((netProfitPerUnit / candidatePrice) * 1000) / 10 : 0;
  const simulatedTotalProfit = Math.round(netProfitPerUnit * expectedOrders);

  const currentFee = input.currentPrice * feeRate;
  const currentProfit =
    (input.currentPrice - input.costPrice - input.shippingCost - currentFee - reverseFreightExpected) *
    input.currentOrders;
  const profitLiftPercent =
    Math.abs(currentProfit) > 1
      ? Math.round(((simulatedTotalProfit - currentProfit) / Math.abs(currentProfit)) * 1000) / 10
      : 0;

  const impliedDiscountPct =
    input.basePrice && input.basePrice > 0
      ? Math.max(0, ((input.basePrice - candidatePrice) / input.basePrice) * 100)
      : 0;
  const respectsGuardrails =
    (input.maxDiscountPct === undefined || impliedDiscountPct <= input.maxDiscountPct) &&
    (input.minMarginFloorPct === undefined || netMarginPct >= input.minMarginFloorPct);

  return {
    recommendedPrice: candidatePrice,
    expectedOrders,
    marketplaceFee,
    netProfitPerUnit,
    netMarginPct,
    simulatedTotalProfit,
    profitLiftPercent,
    breakEvenPrice,
    actionTaken: `${priceMultiplier >= 0 ? '+' : ''}${Math.round(priceMultiplier * 100)}%`,
    stateKey: getStateKey(input),
    qValue: simulatedTotalProfit,
    competitorGapPct: Math.round(competitorGapPct * 10) / 10,
    respectsGuardrails,
  };
}

function computeReward(sim: DynamicPriceRecommendation, input: ProductPricingInput): number {
  let penalty = 0;
  if (input.minMarginFloorPct !== undefined && sim.netMarginPct < input.minMarginFloorPct) {
    penalty += (input.minMarginFloorPct - sim.netMarginPct) * Math.max(200, input.currentOrders * 8);
  }
  if (input.basePrice && input.maxDiscountPct !== undefined && input.basePrice > 0) {
    const impliedDisc = Math.max(0, ((input.basePrice - sim.recommendedPrice) / input.basePrice) * 100);
    if (impliedDisc > input.maxDiscountPct) {
      penalty += (impliedDisc - input.maxDiscountPct) * Math.max(180, input.currentOrders * 6);
    }
  }
  // Gentle stability regularization if price moves too far above competitor
  if (sim.competitorGapPct > 15) {
    penalty += (sim.competitorGapPct - 15) * 60;
  }
  return Math.round(sim.simulatedTotalProfit - penalty);
}

/**
 * Multi-episode Q-learning optimizer returning the optimal action AND the full
 * reward/Q-value curve for interactive visualization (Waghmare et al., 2025).
 */
export function runAdaptiveRLPricing(
  input: ProductPricingInput,
  episodes = 24
): RLOptimizationResult {
  const state = getStateKey(input);
  // Seed/reset state row per call for deterministic UI curve tied to current input sliders
  qTable[state] = PRICE_ACTIONS.map(() => 0);

  const alpha = 0.25;
  const gamma = 0.4;

  const sims = PRICE_ACTIONS.map((mult) => simulateDynamicPrice(input, mult));
  const rewards = sims.map((sim) => computeReward(sim, input));

  for (let ep = 0; ep < episodes; ep++) {
    const maxFutureQ = Math.max(...qTable[state]);
    PRICE_ACTIONS.forEach((_mult, idx) => {
      const target = rewards[idx] + gamma * maxFutureQ * 0.2;
      qTable[state][idx] = qTable[state][idx] + alpha * (target - qTable[state][idx]);
    });
  }

  let bestIdx = 0;
  let bestQ = -Infinity;
  qTable[state].forEach((qv, idx) => {
    if (qv > bestQ) {
      bestQ = qv;
      bestIdx = idx;
    }
  });

  const baseline = simulateDynamicPrice(input, 0);
  const optimal: DynamicPriceRecommendation = {
    ...sims[bestIdx],
    qValue: Math.round(qTable[state][bestIdx]),
  };

  const curve: RLRewardCurvePoint[] = PRICE_ACTIONS.map((mult, idx) => ({
    multiplierPct: Math.round(mult * 100),
    price: sims[idx].recommendedPrice,
    expectedOrders: sims[idx].expectedOrders,
    netMarginPct: sims[idx].netMarginPct,
    profit: sims[idx].simulatedTotalProfit,
    reward: rewards[idx],
    qValue: Math.round(qTable[state][idx]),
    isOptimal: idx === bestIdx,
  }));

  return {
    optimal,
    baseline,
    curve,
    episodesTrained: episodes,
    channelFeeRatePct: Math.round((input.marketplaceFeeRate ?? 0.12) * 1000) / 10,
  };
}

export function getOptimalRLPrice(
  input: ProductPricingInput,
  epsilon = 0
): DynamicPriceRecommendation {
  const result = runAdaptiveRLPricing(input);
  if (epsilon > 0 && Math.random() < epsilon) {
    const randMult = PRICE_ACTIONS[Math.floor(Math.random() * PRICE_ACTIONS.length)];
    return simulateDynamicPrice(input, randMult);
  }
  return result.optimal;
}
