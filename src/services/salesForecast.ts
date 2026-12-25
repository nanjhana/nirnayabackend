export interface SalesRecord {
  date: string;
  unitsSold: number | null;
  price: number | null;
  isPromo?: boolean;
  isWeekend?: boolean;
  reviewsText?: string; // noisy field stripped during preprocessing
}

export interface CleanedSalesRecord {
  date: string;
  unitsSold: number;
  price: number;
  isPromo: boolean;
  isWeekend: boolean;
}

export interface SelectedFeatureMetric {
  feature: string;
  label: string;
  pearsonR: number;
  cv: number;
  stdDev: number;
  importanceScore: number; // 0..1 normalized FIS
  selected: boolean;
}

export interface TemporalForecastPoint {
  period: string;
  historical: number;
  shortTermCnn: number;
  longTermLstm: number;
  hybridForecast: number;
}

export interface ForecastOutput {
  rawRecordsCount: number;
  cleanedRecordsCount: number;
  noisyFieldsRemoved: string[];
  imputedValuesCount: number;
  outliersCappedCount: number;
  selectedFeatures: SelectedFeatureMetric[];
  nextPeriodForecast: number;
  shortTermComponent: number;
  longTermTrend: number;
  attentionWeights: { shortTerm: number; longTerm: number };
  timeline: TemporalForecastPoint[];
}

export function preprocessSalesData(raw: SalesRecord[]): {
  cleaned: CleanedSalesRecord[];
  noisyFieldsRemoved: string[];
  imputedValuesCount: number;
  outliersCappedCount: number;
} {
  const validUnits = raw
    .map((r) => r.unitsSold)
    .filter((v): v is number => v !== null && !Number.isNaN(v) && v >= 0);
  const validPrices = raw
    .map((r) => r.price)
    .filter((v): v is number => v !== null && !Number.isNaN(v) && v >= 0);

  const calcMedian = (arr: number[]) => {
    if (!arr.length) return 0;
    const sorted = [...arr].sort((a, b) => a - b);
    const mid = Math.floor(sorted.length / 2);
    return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
  };

  const calcMean = (arr: number[]) =>
    arr.length ? arr.reduce((a, b) => a + b, 0) / arr.length : 0;
  const calcStd = (arr: number[]) => {
    if (arr.length <= 1) return 0;
    const m = calcMean(arr);
    return Math.sqrt(arr.reduce((s, v) => s + (v - m) ** 2, 0) / arr.length);
  };

  const unitsFallback = calcMedian(validUnits);
  const priceFallback = calcMedian(validPrices);
  const unitsMean = calcMean(validUnits);
  const unitsStd = calcStd(validUnits);
  const upperCap = unitsStd > 0 ? Math.round(unitsMean + 3 * unitsStd) : Infinity;

  let imputedValuesCount = 0;
  let outliersCappedCount = 0;
  let strippedReviews = false;

  const cleaned: CleanedSalesRecord[] = raw.map((r) => {
    if (r.reviewsText !== undefined) strippedReviews = true;

    let unitsVal = r.unitsSold;
    if (unitsVal === null || Number.isNaN(unitsVal) || unitsVal < 0) {
      unitsVal = unitsFallback;
      imputedValuesCount++;
    } else if (unitsVal > upperCap) {
      unitsVal = upperCap;
      outliersCappedCount++;
    }

    let priceVal = r.price;
    if (priceVal === null || Number.isNaN(priceVal) || priceVal < 0) {
      priceVal = priceFallback;
      imputedValuesCount++;
    }

    return {
      date: r.date,
      unitsSold: Math.round(unitsVal * 100) / 100,
      price: Math.round(priceVal * 100) / 100,
      isPromo: Boolean(r.isPromo),
      isWeekend: Boolean(r.isWeekend),
    };
  });

  return {
    cleaned,
    noisyFieldsRemoved: strippedReviews ? ['reviewsText'] : [],
    imputedValuesCount,
    outliersCappedCount,
  };
}

function pearsonCorrelation(x: number[], y: number[]): number {
  const n = Math.min(x.length, y.length);
  if (n < 2) return 0;
  const meanX = x.reduce((a, b) => a + b, 0) / n;
  const meanY = y.reduce((a, b) => a + b, 0) / n;
  let num = 0;
  let denX = 0;
  let denY = 0;
  for (let i = 0; i < n; i++) {
    const dx = x[i] - meanX;
    const dy = y[i] - meanY;
    num += dx * dy;
    denX += dx * dx;
    denY += dy * dy;
  }
  return denX && denY ? Math.round((num / Math.sqrt(denX * denY)) * 1000) / 1000 : 0;
}

function stdDev(values: number[]): number {
  if (values.length <= 1) return 0;
  const mean = values.reduce((a, b) => a + b, 0) / values.length;
  return Math.round(Math.sqrt(values.reduce((s, v) => s + (v - mean) ** 2, 0) / values.length) * 100) / 100;
}

function coefficientOfVariation(values: number[]): number {
  if (!values.length) return 0;
  const mean = values.reduce((a, b) => a + b, 0) / values.length;
  if (mean === 0) return 0;
  return Math.round((stdDev(values) / mean) * 1000) / 1000;
}

function sigmoid(x: number): number {
  return 1 / (1 + Math.exp(-Math.max(-10, Math.min(10, x))));
}

/**
 * Hybrid Temporal Forecast (CNN-style short-term spike extraction + LSTM-style
 * gated trend memory + Pearson/CV/FIS feature selection; Birajdar et al. 2024
 * & Waghmare et al. 2025).
 */
export function forecastSalesHybrid(raw: SalesRecord[], shortWindow = 3): ForecastOutput {
  const { cleaned, noisyFieldsRemoved, imputedValuesCount, outliersCappedCount } =
    preprocessSalesData(raw);

  const units = cleaned.map((d) => d.unitsSold);
  const prices = cleaned.map((d) => d.price);
  const promos = cleaned.map((d) => (d.isPromo ? 1 : 0));
  const weekends = cleaned.map((d) => (d.isWeekend ? 1 : 0));

  const rawFeatures: Array<{ feature: string; label: string; values: number[] }> = [
    { feature: 'price', label: 'Unit Selling Price', values: prices },
    { feature: 'isPromo', label: 'Promo / Sale Event Flag', values: promos },
    { feature: 'isWeekend', label: 'Weekend Demand Cycle', values: weekends },
  ];

  const scored = rawFeatures.map((f) => {
    const r = pearsonCorrelation(f.values, units);
    const cv = coefficientOfVariation(f.values);
    const sd = stdDev(f.values);
    const rawScore = Math.abs(r) * 0.72 + Math.min(1, cv) * 0.28;
    return { feature: f.feature, label: f.label, pearsonR: r, cv, stdDev: sd, rawScore };
  });
  const totalRawScore = scored.reduce((s, f) => s + f.rawScore, 0) || 1;
  const selectedFeatures: SelectedFeatureMetric[] = scored
    .map((f) => ({
      feature: f.feature,
      label: f.label,
      pearsonR: f.pearsonR,
      cv: f.cv,
      stdDev: f.stdDev,
      importanceScore: Math.round((f.rawScore / totalRawScore) * 100) / 100,
      selected: Math.abs(f.pearsonR) >= 0.05 || f.rawScore / totalRawScore >= 0.15,
    }))
    .sort((a, b) => b.importanceScore - a.importanceScore);

  // 1. Short-term convolutional kernel filter (captures recent spikes/holidays)
  const kernel = [0.15, 0.25, 0.6];
  const recent = units.slice(-shortWindow);
  const shortTermComponent =
    recent.length > 0
      ? recent.reduce((acc, v, idx) => {
          const w = recent.length === 3 ? kernel[idx] : 1 / recent.length;
          return acc + v * w;
        }, 0)
      : 0;

  // 2. Long-term LSTM-style gated trend cell
  let cellState = units[0] ?? 0;
  let hiddenState = units[0] ?? 0;
  const meanUnits = units.length ? units.reduce((a, b) => a + b, 0) / units.length : 1;

  for (let i = 1; i < units.length; i++) {
    const deltaNorm = (units[i] - hiddenState) / Math.max(1, meanUnits);
    const forgetGate = sigmoid(0.8 - Math.abs(deltaNorm) * 0.35);
    const inputGate = sigmoid(0.25 + (promos[i] ? 0.45 : 0) + (weekends[i] ? 0.25 : 0));
    cellState = forgetGate * cellState + inputGate * units[i];
    const outputGate = sigmoid(0.4 + 0.1 * deltaNorm);
    hiddenState = outputGate * cellState;
  }
  const longTermTrend = Math.max(0, hiddenState);

  // Attention weights balance short-term spikes higher when CV is volatile
  const unitsCv = coefficientOfVariation(units);
  const shortWeight = Math.min(0.68, Math.max(0.42, 0.48 + unitsCv * 0.25));
  const longWeight = 1 - shortWeight;

  const nextPeriodForecast = Math.max(
    0,
    Math.round(shortWeight * shortTermComponent + longWeight * longTermTrend)
  );

  // Generate 6 forward 5-day forecast buckets combining CNN spike + LSTM trend
  const timeline: TemporalForecastPoint[] = Array.from({ length: 6 }, (_, idx) => {
    const period = `Day ${idx * 5 + 1}-${(idx + 1) * 5}`;
    const histRef = units[idx % Math.max(1, units.length)] ?? meanUnits;
    // Short-term CNN spike decays smoothly from recent burst toward holiday hump
    const cnnWave = [1.02, 1.08, 1.16, 1.24, 1.15, 1.06][idx];
    const shortTermCnn = Math.max(1, Math.round(shortTermComponent * cnnWave));
    // Long-term LSTM drifts gently along learned momentum
    const lstmGrowth = longTermTrend >= histRef ? 1 + idx * 0.03 : 1 - idx * 0.015;
    const longTermLstm = Math.max(1, Math.round(longTermTrend * lstmGrowth));
    const hybridForecast = Math.max(
      1,
      Math.round(shortWeight * shortTermCnn + longWeight * longTermLstm)
    );

    return {
      period,
      historical: Math.max(1, Math.round(histRef)),
      shortTermCnn,
      longTermLstm,
      hybridForecast,
    };
  });

  return {
    rawRecordsCount: raw.length,
    cleanedRecordsCount: cleaned.length,
    noisyFieldsRemoved,
    imputedValuesCount,
    outliersCappedCount,
    selectedFeatures,
    nextPeriodForecast,
    shortTermComponent: Math.round(shortTermComponent * 10) / 10,
    longTermTrend: Math.round(longTermTrend * 10) / 10,
    attentionWeights: {
      shortTerm: Math.round(shortWeight * 100),
      longTerm: Math.round(longWeight * 100),
    },
    timeline,
  };
}
