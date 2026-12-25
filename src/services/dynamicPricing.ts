export interface ProductPricingInput {
  id: string;
  costPrice: number;
  shippingCost: number;
  currentPrice: number;
  marketplaceFeeRate?: number; // default 0.12 (12%)
  demandElasticity?: number;   // negative number, e.g. -1.5
  competitorPrice?: number;
  currentOrders: number;
}

export interface DynamicPriceRecommendation {
  recommendedPrice: number;
  expectedOrders: number;
  marketplaceFee: number;
  netProfitPerUnit: number;
  simulatedTotalProfit: number;
  profitLiftPercent: number;
  breakEvenPrice: number;
  actionTaken: string;
}

// Discretized price multipliers relative to currentPrice
const PRICE_ACTIONS = [-0.15, -0.10, -0.05, 0, 0.05, 0.10, 0.15];

// In-memory Q-table keyed by state bucket (priceTier_demandTier)
const qTable: Record<string, number[]> = {};

function getStateKey(input: ProductPricingInput): string {
  const ratio = input.competitorPrice ? input.currentPrice / input.competitorPrice : 1;
  const priceTier = ratio < 0.95 ? 'LOW' : ratio > 1.05 ? 'HIGH' : 'PARITY';
  const demandTier = input.currentOrders > 100 ? 'HIGH' : input.currentOrders > 30 ? 'MED' : 'LOW';
  return `${priceTier}_${demandTier}`;
}

export function simulateDynamicPrice(
  input: ProductPricingInput,
  priceMultiplier: number
): DynamicPriceRecommendation {
  const feeRate = input.marketplaceFeeRate ?? 0.12;
  const elasticity = input.demandElasticity ?? -1.4;
  const candidatePrice = Math.max(
    Math.ceil((input.costPrice + input.shippingCost) / (1 - feeRate)),
    Math.round(input.currentPrice * (1 + priceMultiplier))
  );

  const priceChangePct = (candidatePrice - input.currentPrice) / input.currentPrice;
  const demandFactor = Math.max(0.2, 1 + elasticity * priceChangePct);
  const expectedOrders = Math.max(1, Math.round(input.currentOrders * demandFactor));

  const marketplaceFee = Math.round(candidatePrice * feeRate * 100) / 100;
  const netProfitPerUnit = Math.round((candidatePrice - input.costPrice - input.shippingCost - marketplaceFee) * 100) / 100;
  const simulatedTotalProfit = Math.round(netProfitPerUnit * expectedOrders);

  const currentFee = input.currentPrice * feeRate;
  const currentProfit = (input.currentPrice - input.costPrice - input.shippingCost - currentFee) * input.currentOrders;
  const profitLiftPercent = currentProfit > 0 ? Math.round(((simulatedTotalProfit - currentProfit) / currentProfit) * 1000) / 10 : 0;

  return {
    recommendedPrice: candidatePrice,
    expectedOrders,
    marketplaceFee,
    netProfitPerUnit,
    simulatedTotalProfit,
    profitLiftPercent,
    breakEvenPrice: Math.ceil((input.costPrice + input.shippingCost) / (1 - feeRate)),
    actionTaken: `${priceMultiplier >= 0 ? '+' : ''}${Math.round(priceMultiplier * 100)}%`,
  };
}

export function getOptimalRLPrice(
  input: ProductPricingInput,
  epsilon = 0.05
): DynamicPriceRecommendation {
  const state = getStateKey(input);
  if (!qTable[state]) {
    qTable[state] = PRICE_ACTIONS.map(() => 0);
  }

  let bestIdx = 0;
  let bestReward = -Infinity;

  // Evaluate rewards across actions and update Q-values (single-step Bellman update)
  const alpha = 0.2;
  PRICE_ACTIONS.forEach((mult, idx) => {
    const sim = simulateDynamicPrice(input, mult);
    const reward = sim.simulatedTotalProfit;
    qTable[state][idx] = qTable[state][idx] + alpha * (reward - qTable[state][idx]);
    if (qTable[state][idx] > bestReward) {
      bestReward = qTable[state][idx];
      bestIdx = idx;
    }
  });

  const chosenIdx = Math.random() < epsilon ? Math.floor(Math.random() * PRICE_ACTIONS.length) : bestIdx;
  return simulateDynamicPrice(input, PRICE_ACTIONS[chosenIdx]);
}
