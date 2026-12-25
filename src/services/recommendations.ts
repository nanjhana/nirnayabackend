export interface CatalogProduct {
  id: string;
  name: string;
  category: string;
  price: number;
  salesVelocity: number;
  tags: string[];
}

export interface RecommendationResult {
  relevant: CatalogProduct[];   // Matches search/category
  inspiring: CatalogProduct[];  // Novel / complementary categories
  insightful: CatalogProduct[]; // High-velocity trends in user's price tier
}

export function getPersonalizedRecommendations(
  catalog: CatalogProduct[],
  currentProduct: CatalogProduct,
  maxPerBucket = 4
): RecommendationResult {
  const seen = new Set<string>([currentProduct.id]);

  const pickUnique = (items: CatalogProduct[]) => {
    const out: CatalogProduct[] = [];
    for (const item of items) {
      if (!seen.has(item.id) && out.length < maxPerBucket) {
        seen.add(item.id);
        out.push(item);
      }
    }
    return out;
  };

  // 1. Relevance: same category & close price band
  const relevant = pickUnique(
    catalog
      .filter((p) => p.category === currentProduct.category)
      .sort((a, b) => Math.abs(a.price - currentProduct.price) - Math.abs(b.price - currentProduct.price))
  );

  // 2. Inspiration: different category sharing at least one tag (complements/novelty)
  const inspiring = pickUnique(
    catalog
      .filter((p) => p.category !== currentProduct.category && p.tags.some((t) => currentProduct.tags.includes(t)))
      .sort((a, b) => b.salesVelocity - a.salesVelocity)
  );

  // 3. Insightful: top trending items in a similar price bracket (±30%)
  const insightful = pickUnique(
    catalog
      .filter((p) => p.price >= currentProduct.price * 0.7 && p.price <= currentProduct.price * 1.3)
      .sort((a, b) => b.salesVelocity - a.salesVelocity)
  );

  return { relevant, inspiring, insightful };
}
