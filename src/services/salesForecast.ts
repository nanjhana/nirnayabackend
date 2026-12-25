export interface SalesRecord {
  date: string;
  unitsSold: number | null;
  price: number | null;
  isPromo?: boolean;
  isWeekend?: boolean;
  reviewsText?: string; // noisy field stripped during preprocessing
}

export interface ForecastOutput {
  cleanedRecordsCount: number;
  selectedFeatures: { feature: string; pearsonR: number; cv: number }[];
  nextPeriodForecast: number;
  shortTermComponent: number;
  longTermTrend: number;
}

export function preprocessSalesData(raw: SalesRecord[]): Required<Omit<SalesRecord, 'reviewsText'>>[] {
  const validUnits = raw.map((r) => r.unitsSold).filter((v): v is number => v !== null && !Number.isNaN(v));
  const validPrices = raw.map((r) => r.price).filter((v): v is number => v !== null && !Number.isNaN(v));

  const median = (arr: number[]) => {
    if (!arr.length) return 0;
    const sorted = [...arr].sort((a, b) => a - b);
    const mid = Math.floor(sorted.length / 2);
    return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
  };

  const unitsFallback = median(validUnits);
  const priceFallback = median(validPrices);

  // Strip noisy reviewsText and impute missing sales/price values
  return raw.map((r) => ({
    date: r.date,
    unitsSold: r.unitsSold ?? unitsFallback,
    price: r.price ?? priceFallback,
    isPromo: Boolean(r.isPromo),
    isWeekend: Boolean(r.isWeekend),
  }));
}

function pearsonCorrelation(x: number[], y: number[]): number {
  const n = x.length;
  if (n < 2) return 0;
  const meanX = x.reduce((a, b) => a + b, 0) / n;
  const meanY = y.reduce((a, b) => a + b, 0) / n;
  let num = 0, denX = 0, denY = 0;
  for (let i = 0; i < n; i++) {
    const dx = x[i] - meanX;
    const dy = y[i] - meanY;
    num += dx * dy;
    denX += dx * dx;
    denY += dy * dy;
  }
  return denX && denY ? Math.round((num / Math.sqrt(denX * denY)) * 1000) / 1000 : 0;
}

function coefficientOfVariation(values: number[]): number {
  if (!values.length) return 0;
  const mean = values.reduce((a, b) => a + b, 0) / values.length;
  if (mean === 0) return 0;
  const variance = values.reduce((s, v) => s + (v - mean) ** 2, 0) / values.length;
  return Math.round((Math.sqrt(variance) / mean) * 1000) / 1000;
}

export function forecastSalesHybrid(raw: SalesRecord[], shortWindow = 3): ForecastOutput {
  const data = preprocessSalesData(raw);
  const units = data.map((d) => d.unitsSold);
  const prices = data.map((d) => d.price);
  const promos = data.map((d) => (d.isPromo ? 1 : 0));

  const selectedFeatures = [
    { feature: 'price', pearsonR: pearsonCorrelation(prices, units), cv: coefficientOfVariation(prices) },
    { feature: 'isPromo', pearsonR: pearsonCorrelation(promos, units), cv: coefficientOfVariation(promos) },
  ].filter((f) => Math.abs(f.pearsonR) >= 0.05);

  // Short-term convolutional-style moving average (recent spikes)
  const recent = units.slice(-shortWindow);
  const shortTermComponent = recent.length ? recent.reduce((a, b) => a + b, 0) / recent.length : 0;

  // Long-term exponentially smoothed trend
  const alpha = 0.3;
  let longTermTrend = units[0] ?? 0;
  for (let i = 1; i < units.length; i++) {
    longTermTrend = alpha * units[i] + (1 - alpha) * longTermTrend;
  }

  const nextPeriodForecast = Math.max(0, Math.round(0.6 * shortTermComponent + 0.4 * longTermTrend));

  return {
    cleanedRecordsCount: data.length,
    selectedFeatures,
    nextPeriodForecast,
    shortTermComponent: Math.round(shortTermComponent * 10) / 10,
    longTermTrend: Math.round(longTermTrend * 10) / 10,
  };
}
