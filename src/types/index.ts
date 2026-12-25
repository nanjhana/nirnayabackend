export type Language = 'en' | 'hi' | 'kn';

export type NavigationTab =
  | 'overview'
  | 'profit'
  | 'sales'
  | 'discounts'
  | 'demand'
  | 'stock'
  | 'returns'
  | 'reasons'
  | 'products'
  | 'whatif'
  | 'explain'
  | 'copilot'
  | 'actions'
  | 'upload'
  | 'settings';

export type DateRange = 'today' | '7d' | '30d' | '90d';
export type SalesChannel = 'all' | 'amazon' | 'flipkart' | 'meesho' | 'direct';

export interface Product {
  id: string;
  sellerId?: string;
  sku: string;
  name: string;
  nameHi: string;
  nameKn: string;
  category: string;
  basePrice: number;
  sellingPrice: number;
  costPrice: number;
  discountPercent: number;
  stockQuantity: number;
  reorderLevel: number;
  dailyVelocity: number;
  daysOfStockLeft: number;
  monthlySales: number;
  totalOrders: number;
  revenue: number;
  profit: number;
  profitMargin: number;
  returnRate: number;
  rtoRate: number;
  lifecycleStage: 'growing' | 'stable' | 'declining' | 'dead';
  primaryReturnReason: string;
  demandTrend: 'up' | 'down' | 'steady';
  image?: string;
}

export type OrderStatus =
  | 'Pending Verification'
  | 'Verified via Email'
  | 'Ready to Pack'
  | 'Dispatched'
  | 'Delivered'
  | 'Returned'
  | 'RTO';

export interface MlOrderRiskAttribution {
  factor: string;
  impact: number;
}

export interface MlSkuForecastInsight {
  sku: string;
  stdDev: number;
  coefficientOfVariation: number;
  demandRegime: 'steady' | 'volatile' | 'intermittent';
  fuzzyCluster: string;
  fuzzyConfidence: number;
  correlatedPeers: { sku: string; pcc: number }[];
  predicted30DayUnits: number;
  safetyStockUnits: number;
  recommendedReorderQty: number;
}

export interface MlPricingRecommendation {
  sku: string;
  currentPrice: number;
  currentDiscount: number;
  optimalPrice: number;
  optimalDiscount: number;
  projectedMonthlyProfit: number;
  projectedMargin: number;
  profitGain: number;
  respectsGuardrails: boolean;
}

export interface MlBundleMatch {
  targetSku: string;
  targetName: string;
  partnerSku: string;
  partnerName: string;
  affinityScore: number;
  suggestedBundleDiscount: number;
}

export interface MlAnalyticsInsights {
  skuForecasts: MlSkuForecastInsight[];
  pricingRecommendations: MlPricingRecommendation[];
  bundleMatches: MlBundleMatch[];
  returnModelMetrics: {
    evaluatedOrders: number;
    accuracy: number;
    precision: number;
    recall: number;
    f1: number;
    confusionMatrix: { tp: number; fp: number; tn: number; fn: number };
    topFeatureImportances: { feature: string; importance: number }[];
  };
}

export interface OrderRecord {
  id: string;
  orderId: string;
  sellerId: string;
  date: string; // YYYY-MM-DD
  customerName: string;
  city: string;
  pincode: string;
  sku: string;
  productName: string;
  quantity: number;
  amount: number;
  costPrice: number;
  courierCost: number;
  marketplaceFee: number;
  channel: 'amazon' | 'flipkart' | 'meesho' | 'direct';
  paymentMethod: 'COD' | 'PREPAID';
  riskScore: number;
  riskLevel: 'high' | 'medium' | 'low';
  reason: string;
  riskAttribution?: MlOrderRiskAttribution[];
  returnReason?: string;
  status: OrderStatus;
  createdAt: string;
}

export interface ActionItem {
  id: string;
  sellerId?: string;
  title: string;
  titleHi: string;
  titleKn: string;
  description: string;
  descriptionHi: string;
  descriptionKn: string;
  reason: string;
  reasonHi: string;
  reasonKn: string;
  relatedSku: string;
  relatedProductName: string;
  priority: 'urgent' | 'important' | 'normal';
  expectedBenefit: string;
  expectedBenefitHi: string;
  expectedBenefitKn: string;
  category: 'stock' | 'discount' | 'return' | 'pricing' | 'marketing';
  completed: boolean;
  dateAdded: string;
}

export interface PrivacySettings {
  behavioralTracking: boolean;
  locationPersonalization: boolean;
  crossChannelAnalytics: boolean;
  deduplicateRecommendations: boolean;
  maxRecommendationsPerBucket: number;
}

export interface EmailPreferences {
  orderConfirmations: boolean;
  stockAndDemandAlerts: boolean;
  pricingAlerts: boolean;
}

export interface UserProfile {
  id?: string;
  name: string;
  email: string;
  businessName: string;
  gstin: string;
  phone: string;
  preferredLanguage: Language;
  primaryChannel: string;
  hubLocation: string;
  guardrails: {
    maxDiscount: number;
    minMarginFloor: number;
    maxAutoPOSpend: number;
    emailAlerts: boolean;
    dailyEmailDigest: boolean;
    lowStockGuardrail: boolean;
  };
  privacySettings?: PrivacySettings;
  emailPreferences?: EmailPreferences;
}

export interface ToastNotification {
  id: string;
  type: 'success' | 'info' | 'warning' | 'error';
  message: string;
}

export interface DailyTrendPoint {
  date: string;
  isoDate: string;
  sales: number;
  profit: number;
  orders: number;
}

export interface ReturnReasonSummary {
  reason: string;
  reasonHi: string;
  reasonKn: string;
  percentage: number;
  count: number;
  impactRupees: number;
  action: string;
}

export interface OmnichannelDimensionMetric {
  label: string;
  orders: number;
  revenue: number;
  profitMargin: number;
  returnRate: number;
}

export interface OmnichannelDimensions {
  customer: OmnichannelDimensionMetric[];
  product: OmnichannelDimensionMetric[];
  location: OmnichannelDimensionMetric[];
  time: OmnichannelDimensionMetric[];
  channel: OmnichannelDimensionMetric[];
}

export interface AnalyticsSummary {
  totalSales: number;
  totalOrders: number;
  totalUnits: number;
  avgOrderValue: number;
  totalExpenses: number;
  actualProfit: number;
  profitMargin: number;
  returnRate: number;
  returnedCount: number;
  rtoRate: number;
  rtoCount: number;
  reverseCourierLoss: number;
  expenseBreakdown: {
    cogs: number;
    shipping: number;
    platformFee: number;
    returnsLoss: number;
  };
  dailyTrend: DailyTrendPoint[];
  categoryDistribution: {
    name: string;
    value: number;
    amount: number;
    color: string;
  }[];
  returnReasons: ReturnReasonSummary[];
  omnichannelDimensions?: OmnichannelDimensions;
  mlInsights?: MlAnalyticsInsights;
}

export interface ExplanationItem {
  id: string;
  title: string;
  sku: string;
  category: string;
  whyDidItHappen: string;
  whatWillHappenNext: string;
  whatShouldIDo: string;
  evidenceNumbers: { label: string; value: string }[];
}

export interface CsvImportResult {
  category: 'orders' | 'products' | 'inventory' | 'returns';
  fileName: string;
  healthScore: number;
  missingValues: number;
  imputedValues?: number;
  outliersFlagged?: number;
  duplicates: number;
  importedCount: number;
  updatedCount: number;
  totalRows: number;
  previewRows: Record<string, string | number>[];
}
