import type { PrivacySettings, Product } from '../types';

export interface CatalogProduct {
  id: string;
  sku?: string;
  name: string;
  category: string;
  price: number;
  basePrice?: number;
  costPrice?: number;
  discountPercent?: number;
  profitMargin?: number;
  salesVelocity: number;
  tags: string[];
}

export interface ScoredRecommendation extends CatalogProduct {
  bucket: 'relevant' | 'inspiring' | 'insightful';
  score: number;
  reason: string;
}

export interface RecommendationResult {
  relevant: ScoredRecommendation[];   // Matches search/category/behavior
  inspiring: ScoredRecommendation[];  // Novel / complementary categories
  insightful: ScoredRecommendation[]; // High-velocity trends in price tier
  qualityMetrics: {
    totalShown: number;
    duplicatesRemoved: number;
    uniqueCategories: number;
    diversityScore: number; // 0-100 (higher = less information cocoon)
    cappedPerBucket: number;
    privacyMode: 'personalized' | 'privacy-safe';
  };
}

export function productToCatalogProduct(p: Product): CatalogProduct {
  const tags: string[] = [p.category.toLowerCase(), p.lifecycleStage];
  if (p.demandTrend === 'up') tags.push('trending');
  if (p.profitMargin >= 40) tags.push('high-margin');
  if (p.returnRate <= 5) tags.push('low-return');
  if (/ethnic|kurta|saree|dupatta|anarkali/i.test(`${p.name} ${p.category}`)) tags.push('festive');
  if (/leather|office|laptop|wallet|usb|charger|cable/i.test(`${p.name} ${p.category}`)) tags.push('everyday');
  if (/jaipur|handblock|brass|floral/i.test(p.name)) tags.push('artisan');
  if (/cotton|combed|comfort|cushion/i.test(p.name)) tags.push('comfort');
  return {
    id: p.id,
    sku: p.sku,
    name: p.name,
    category: p.category,
    price: p.sellingPrice,
    basePrice: p.basePrice,
    costPrice: p.costPrice,
    discountPercent: p.discountPercent,
    profitMargin: p.profitMargin,
    salesVelocity: p.dailyVelocity,
    tags,
  };
}

/**
 * Relevance + Inspiration + Insightful recommendation engine (Yin et al., 2025)
 * with explicit privacy consent scoping and information-quality guardrails
 * (deduplication + capping to prevent information cocoons).
 */
export function getPersonalizedRecommendations(
  catalog: CatalogProduct[],
  currentProduct: CatalogProduct,
  options?: {
    maxPerBucket?: number;
    privacySettings?: PrivacySettings;
    hubLocation?: string;
  }
): RecommendationResult {
  const privacy = options?.privacySettings;
  const useBehavioral = privacy?.behavioralTracking ?? true;
  const useLocation = privacy?.locationPersonalization ?? true;
  const deduplicate = privacy?.deduplicateRecommendations ?? true;
  const maxPerBucket = Math.max(1, Math.min(4, options?.maxPerBucket ?? privacy?.maxRecommendationsPerBucket ?? 3));

  const seen = new Set<string>([currentProduct.id]);
  let duplicatesRemoved = 0;

  const pickWithGuardrails = (
    items: CatalogProduct[],
    bucket: 'relevant' | 'inspiring' | 'insightful',
    scorer: (item: CatalogProduct) => { score: number; reason: string }
  ): ScoredRecommendation[] => {
    const out: ScoredRecommendation[] = [];
    for (const item of items) {
      if (item.id === currentProduct.id) continue;
      if (deduplicate && seen.has(item.id)) {
        duplicatesRemoved++;
        continue;
      }
      if (out.length >= maxPerBucket) break;
      if (deduplicate) seen.add(item.id);
      const { score, reason } = scorer(item);
      out.push({ ...item, bucket, score, reason });
    }
    return out;
  };

  // 1. Relevance: same category & close price band (respects behavioral consent)
  const relevantPool = catalog
    .filter((p) => p.id !== currentProduct.id)
    .filter((p) => p.category === currentProduct.category)
    .sort((a, b) =>
      useBehavioral
        ? Math.abs(a.price - currentProduct.price) - Math.abs(b.price - currentProduct.price)
        : b.salesVelocity - a.salesVelocity
    );

  const relevant = pickWithGuardrails(relevantPool, 'relevant', (item) => {
    const priceDiffPct = Math.round(
      (Math.abs(item.price - currentProduct.price) / Math.max(1, currentProduct.price)) * 100
    );
    return {
      score: Math.max(60, Math.min(98, 96 - Math.round(priceDiffPct * 0.4))),
      reason: useBehavioral
        ? `Same category & within ${priceDiffPct}% of current price tier`
        : `Catalog match in ${item.category} (privacy-safe mode)`,
    };
  });

  // 2. Inspiration: novel cross-category complements sharing style/use-case tags
  const inspiringPool = catalog
    .filter((p) => p.id !== currentProduct.id && p.category !== currentProduct.category)
    .map((p) => ({
      item: p,
      sharedTags: p.tags.filter((t) => currentProduct.tags.includes(t)).length,
    }))
    .sort((a, b) => b.sharedTags - a.sharedTags || b.item.salesVelocity - a.item.salesVelocity)
    .map((x) => x.item);

  const inspiring = pickWithGuardrails(inspiringPool, 'inspiring', (item) => {
    const shared = item.tags.filter((t) => currentProduct.tags.includes(t));
    return {
      score: Math.min(95, 72 + shared.length * 8 + Math.round(item.salesVelocity * 2)),
      reason:
        shared.length > 0
          ? `Complementary ${item.category} pairing (${shared.slice(0, 2).join(', ')})`
          : `Cross-category discovery in ${item.category}`,
    };
  });

  // 3. Insightful: high-velocity trend & segment suggestions (uses location note only if opted in)
  const insightfulPool = catalog
    .filter((p) => p.id !== currentProduct.id)
    .filter((p) => p.price >= currentProduct.price * 0.55 && p.price <= currentProduct.price * 1.45)
    .sort((a, b) => b.salesVelocity - a.salesVelocity);

  const locationHint =
    useLocation && options?.hubLocation
      ? ` near ${options.hubLocation.split(' ')[0]}`
      : '';

  const insightful = pickWithGuardrails(insightfulPool, 'insightful', (item) => ({
    score: Math.min(97, 75 + Math.round(item.salesVelocity * 4) + (item.profitMargin && item.profitMargin > 35 ? 6 : 0)),
    reason: `Trending ${item.salesVelocity.toFixed(1)} pcs/day${locationHint} · ${
      item.profitMargin !== undefined ? `${item.profitMargin}% margin` : 'strong velocity'
    }`,
  }));

  const allShown = [...relevant, ...inspiring, ...insightful];
  const uniqueCategories = new Set(allShown.map((i) => i.category)).size;
  const diversityScore =
    allShown.length > 0
      ? Math.min(100, Math.round((uniqueCategories / Math.min(allShown.length, 4)) * 100))
      : 100;

  return {
    relevant,
    inspiring,
    insightful,
    qualityMetrics: {
      totalShown: allShown.length,
      duplicatesRemoved,
      uniqueCategories,
      diversityScore,
      cappedPerBucket: maxPerBucket,
      privacyMode: useBehavioral || useLocation ? 'personalized' : 'privacy-safe',
    },
  };
}
