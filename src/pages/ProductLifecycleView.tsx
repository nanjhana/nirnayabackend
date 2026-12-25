import React, { useState, useMemo } from 'react';
import { useApp } from '../context/AppContext';
import { Product } from '../types';
import {
  getPersonalizedRecommendations,
  productToCatalogProduct,
} from '../services/recommendations';
import {
  Rocket,
  ShieldCheck,
  TrendingDown,
  Archive,
  ArrowRight,
  Search,
  Plus,
  Pencil,
  Trash2,
  X,
  Package,
  Sparkles,
  Compass,
  Lightbulb,
  Target,
  Shield,
} from 'lucide-react';

interface ProductFormState {
  sku: string;
  name: string;
  category: string;
  basePrice: string;
  sellingPrice: string;
  costPrice: string;
  stockQuantity: string;
  reorderLevel: string;
  dailyVelocity: string;
}

const emptyForm: ProductFormState = {
  sku: '',
  name: '',
  category: 'Kurtas',
  basePrice: '1299',
  sellingPrice: '999',
  costPrice: '480',
  stockQuantity: '40',
  reorderLevel: '15',
  dailyVelocity: '1.5',
};

export const ProductLifecycleView: React.FC = () => {
  const {
    products,
    user,
    language,
    t,
    setCurrentTab,
    createProduct,
    updateProduct,
    deleteProduct,
    addToast,
    triggerConfetti,
  } = useApp();

  const [selectedStage, setSelectedStage] = useState<
    'all' | 'growing' | 'stable' | 'declining' | 'dead'
  >('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [anchorSku, setAnchorSku] = useState('');
  const [modalMode, setModalMode] = useState<'create' | 'edit' | null>(null);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [form, setForm] = useState<ProductFormState>(emptyForm);
  const [submitting, setSubmitting] = useState(false);

  const growing = products.filter((p) => p.lifecycleStage === 'growing');
  const stable = products.filter((p) => p.lifecycleStage === 'stable');
  const declining = products.filter((p) => p.lifecycleStage === 'declining');
  const dead = products.filter((p) => p.lifecycleStage === 'dead');

  const deadTrappedCapital = dead.reduce(
    (sum, p) => sum + p.stockQuantity * p.costPrice,
    0
  );

  const filtered = useMemo(() => {
    return products.filter((p) => {
      if (selectedStage !== 'all' && p.lifecycleStage !== selectedStage) return false;
      if (searchQuery.trim()) {
        const query = searchQuery.toLowerCase();
        const matchesName =
          p.name.toLowerCase().includes(query) ||
          (p.nameHi && p.nameHi.toLowerCase().includes(query)) ||
          (p.nameKn && p.nameKn.toLowerCase().includes(query));
        const matchesSku = p.sku.toLowerCase().includes(query);
        const matchesCat = p.category.toLowerCase().includes(query);
        if (!matchesName && !matchesSku && !matchesCat) return false;
      }
      return true;
    });
  }, [products, selectedStage, searchQuery]);

  const recommendationAnchor = useMemo(
    () => products.find((p) => p.sku === anchorSku) || products[0],
    [products, anchorSku]
  );

  const recommendations = useMemo(() => {
    if (!recommendationAnchor || products.length < 2) return null;
    const catalog = products.map(productToCatalogProduct);
    const anchor = productToCatalogProduct(recommendationAnchor);
    return getPersonalizedRecommendations(catalog, anchor, {
      privacySettings: user.privacySettings,
      hubLocation: user.hubLocation,
    });
  }, [products, recommendationAnchor, user.privacySettings, user.hubLocation]);

  const openCreateModal = () => {
    setEditingProduct(null);
    setForm(emptyForm);
    setModalMode('create');
  };

  const openEditModal = (prod: Product) => {
    setEditingProduct(prod);
    setForm({
      sku: prod.sku,
      name: prod.name,
      category: prod.category,
      basePrice: String(prod.basePrice),
      sellingPrice: String(prod.sellingPrice),
      costPrice: String(prod.costPrice),
      stockQuantity: String(prod.stockQuantity),
      reorderLevel: String(prod.reorderLevel),
      dailyVelocity: String(prod.dailyVelocity),
    });
    setModalMode('edit');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.name.trim()) {
      addToast('Product name is required.', 'warning');
      return;
    }

    const payload: Partial<Product> = {
      sku: form.sku.trim().toUpperCase() || undefined,
      name: form.name.trim(),
      category: form.category.trim() || 'General',
      basePrice: Math.max(1, Number(form.basePrice) || 999),
      sellingPrice: Math.max(1, Number(form.sellingPrice) || 999),
      costPrice: Math.max(1, Number(form.costPrice) || 400),
      stockQuantity: Math.max(0, Math.round(Number(form.stockQuantity) || 0)),
      reorderLevel: Math.max(1, Math.round(Number(form.reorderLevel) || 10)),
      dailyVelocity: Math.max(0, Number(form.dailyVelocity) || 0),
    };

    setSubmitting(true);
    try {
      if (modalMode === 'create') {
        const created = await createProduct(payload);
        triggerConfetti();
        addToast(`Added product ${created.sku} — ${created.name}`, 'success');
      } else if (modalMode === 'edit' && editingProduct) {
        const updated = await updateProduct(editingProduct.id, payload);
        addToast(`Updated ${updated.sku} — ${updated.name}`, 'success');
      }
      setModalMode(null);
    } catch (err) {
      addToast(err instanceof Error ? err.message : 'Failed to save product.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (prod: Product) => {
    try {
      await deleteProduct(prod.id);
      addToast(`Deleted ${prod.sku} from your catalog.`, 'info');
    } catch (err) {
      addToast(err instanceof Error ? err.message : 'Failed to delete product.', 'error');
    }
  };

  return (
    <div className="space-y-6 pb-12">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-slate-900 tracking-tight">
            {t.productsView.title}
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">{t.productsView.subtitle}</p>
        </div>

        <button
          onClick={openCreateModal}
          type="button"
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#073F35] hover:bg-[#0B5145] text-white text-xs font-semibold transition-colors cursor-pointer self-start sm:self-auto"
        >
          <Plus className="w-3.5 h-3.5 text-[#28B99B]" />
          <span>Add Product SKU</span>
        </button>
      </div>

      {/* 4 Lifecycle Stage Selector Cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 sm:gap-4">
        <button
          onClick={() => setSelectedStage(selectedStage === 'growing' ? 'all' : 'growing')}
          type="button"
          className={`p-4 rounded-xl border text-left transition-all cursor-pointer ${
            selectedStage === 'growing'
              ? 'bg-emerald-50/70 border-emerald-500 shadow-xs ring-1 ring-emerald-500'
              : 'bg-white border-slate-200/90 hover:border-slate-300'
          }`}
        >
          <div className="flex items-center justify-between mb-1.5">
            <span className="text-[11px] font-semibold text-emerald-800 uppercase tracking-wide">
              {t.productsView.stageGrowing}
            </span>
            <Rocket className="w-3.5 h-3.5 text-emerald-600" />
          </div>
          <div className="text-xl font-bold text-slate-900 tabular-nums">
            {growing.length} {growing.length === 1 ? 'SKU' : 'SKUs'}
          </div>
          <p className="text-[11px] text-slate-500 mt-0.5">Surging demand & velocity</p>
        </button>

        <button
          onClick={() => setSelectedStage(selectedStage === 'stable' ? 'all' : 'stable')}
          type="button"
          className={`p-4 rounded-xl border text-left transition-all cursor-pointer ${
            selectedStage === 'stable'
              ? 'bg-teal-50/70 border-teal-500 shadow-xs ring-1 ring-teal-500'
              : 'bg-white border-slate-200/90 hover:border-slate-300'
          }`}
        >
          <div className="flex items-center justify-between mb-1.5">
            <span className="text-[11px] font-semibold text-teal-800 uppercase tracking-wide">
              {t.productsView.stageStable}
            </span>
            <ShieldCheck className="w-3.5 h-3.5 text-teal-600" />
          </div>
          <div className="text-xl font-bold text-slate-900 tabular-nums">
            {stable.length} {stable.length === 1 ? 'SKU' : 'SKUs'}
          </div>
          <p className="text-[11px] text-slate-500 mt-0.5">Consistent cashflow core</p>
        </button>

        <button
          onClick={() => setSelectedStage(selectedStage === 'declining' ? 'all' : 'declining')}
          type="button"
          className={`p-4 rounded-xl border text-left transition-all cursor-pointer ${
            selectedStage === 'declining'
              ? 'bg-amber-50/70 border-amber-500 shadow-xs ring-1 ring-amber-500'
              : 'bg-white border-slate-200/90 hover:border-slate-300'
          }`}
        >
          <div className="flex items-center justify-between mb-1.5">
            <span className="text-[11px] font-semibold text-amber-800 uppercase tracking-wide">
              {t.productsView.stageDeclining}
            </span>
            <TrendingDown className="w-3.5 h-3.5 text-amber-600" />
          </div>
          <div className="text-xl font-bold text-slate-900 tabular-nums">
            {declining.length} {declining.length === 1 ? 'SKU' : 'SKUs'}
          </div>
          <p className="text-[11px] text-slate-500 mt-0.5">Slowing velocity or margin risk</p>
        </button>

        <button
          onClick={() => setSelectedStage(selectedStage === 'dead' ? 'all' : 'dead')}
          type="button"
          className={`p-4 rounded-xl border text-left transition-all cursor-pointer ${
            selectedStage === 'dead'
              ? 'bg-rose-50/70 border-rose-500 shadow-xs ring-1 ring-rose-500'
              : 'bg-white border-slate-200/90 hover:border-slate-300'
          }`}
        >
          <div className="flex items-center justify-between mb-1.5">
            <span className="text-[11px] font-semibold text-rose-800 uppercase tracking-wide">
              {t.productsView.stageDead}
            </span>
            <Archive className="w-3.5 h-3.5 text-rose-600" />
          </div>
          <div className="text-xl font-bold text-slate-900 tabular-nums">
            {dead.length} {dead.length === 1 ? 'SKU' : 'SKUs'}
          </div>
          <p className="text-[11px] text-slate-500 mt-0.5 tabular-nums">
            Trapping ₹{deadTrappedCapital.toLocaleString('en-IN')} capital
          </p>
        </button>
      </div>

      {/* Product Recommendation Module: Relevance + Inspiration + Insight (Yin et al., 2025) */}
      {recommendations && recommendationAnchor && (
        <div className="bg-white border border-slate-200/90 p-5 space-y-4">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pb-3 border-b border-slate-100">
            <div>
              <div className="flex items-center gap-1.5 text-sm font-semibold text-slate-900">
                <Sparkles className="w-4 h-4 text-[#28B99B]" />
                <span>Product Recommendations (Relevance · Inspiration · Insight)</span>
              </div>
              <p className="text-xs text-slate-500 mt-0.5">
                Vertical comparisons with deduplicated, capped assortments to avoid information overload
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 text-xs">
              <select
                value={recommendationAnchor.sku}
                onChange={(e) => setAnchorSku(e.target.value)}
                className="bg-slate-50 border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-800 focus:outline-none focus:border-[#073F35]"
              >
                {products.map((p) => (
                  <option key={p.sku} value={p.sku}>
                    Anchor: {p.sku} — {p.name}
                  </option>
                ))}
              </select>

              <button
                type="button"
                onClick={() => setCurrentTab('settings')}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 bg-[#F8F7F2] hover:bg-slate-100 border border-slate-200 text-[11px] font-semibold text-[#073F35] cursor-pointer"
                title="Adjust privacy consent and information quality cap"
              >
                <Shield className="w-3 h-3 text-[#28B99B]" />
                <span>
                  {recommendations.qualityMetrics.privacyMode === 'privacy-safe'
                    ? 'Privacy-Safe Mode'
                    : 'Consent Active'}{' '}
                  · Cap {recommendations.qualityMetrics.cappedPerBucket} · Diversity{' '}
                  {recommendations.qualityMetrics.diversityScore}%
                </span>
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {[
              {
                key: 'relevant' as const,
                title: 'Relevant Picks',
                subtitle: 'Matches current category & price band',
                icon: Target,
                items: recommendations.relevant,
                accent: 'text-[#073F35]',
                border: 'border-[#073F35]/20',
              },
              {
                key: 'inspiring' as const,
                title: 'Inspiring Pairings',
                subtitle: 'Complementary & cross-category ideas',
                icon: Compass,
                items: recommendations.inspiring,
                accent: 'text-[#28B99B]',
                border: 'border-[#28B99B]/30',
              },
              {
                key: 'insightful' as const,
                title: 'Insightful Trends',
                subtitle: 'High-velocity movers in price tier',
                icon: Lightbulb,
                items: recommendations.insightful,
                accent: 'text-[#F18D78]',
                border: 'border-[#F18D78]/35',
              },
            ].map((bucket) => {
              const Icon = bucket.icon;
              return (
                <div key={bucket.key} className={`border ${bucket.border} bg-slate-50/40 p-3.5 flex flex-col gap-3`}>
                  <div className="flex items-center justify-between border-b border-slate-200/70 pb-2">
                    <div className="flex items-center gap-1.5">
                      <Icon className={`w-3.5 h-3.5 ${bucket.accent}`} />
                      <span className="text-xs font-bold text-slate-900">{bucket.title}</span>
                    </div>
                    <span className="text-[10px] font-mono text-slate-400">
                      {bucket.items.length} shown
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-500 -mt-1.5">{bucket.subtitle}</p>

                  {bucket.items.length === 0 ? (
                    <p className="text-[11px] text-slate-400 py-4 text-center">
                      No unique items available in this bucket.
                    </p>
                  ) : (
                    /* Vertical display orientation for easier product comparison (Grewal et al. 2017) */
                    <div className="flex flex-col gap-2.5">
                      {bucket.items.map((item) => (
                        <div
                          key={item.id}
                          className="bg-white border border-slate-200/80 p-3 space-y-1.5"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <span className="text-xs font-semibold text-slate-900 leading-snug">
                              {item.name}
                            </span>
                            <span className="text-[10px] font-mono font-semibold text-[#073F35] shrink-0">
                              {item.score}%
                            </span>
                          </div>
                          <div className="text-[11px] text-slate-500">{item.reason}</div>
                          {/* Visual merchandising cue: higher reference price LEFT, sale price RIGHT */}
                          <div className="flex items-center justify-between pt-1.5 border-t border-slate-100 text-xs tabular-nums">
                            <span className="text-[10px] font-mono text-slate-400">
                              {item.sku} · {item.salesVelocity.toFixed(1)}/d
                            </span>
                            <div className="flex items-center gap-1.5">
                              {item.basePrice && item.basePrice > item.price && (
                                <del className="text-[11px] font-mono text-slate-400">
                                  ₹{item.basePrice}
                                </del>
                              )}
                              <strong className="font-mono text-[#073F35]">₹{item.price}</strong>
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
          {recommendations.qualityMetrics.duplicatesRemoved > 0 && (
            <p className="text-[11px] text-slate-400">
              Information-quality guardrail removed {recommendations.qualityMetrics.duplicatesRemoved}{' '}
              duplicate suggestion{recommendations.qualityMetrics.duplicatesRemoved === 1 ? '' : 's'} to prevent repetitive loops.
            </p>
          )}
        </div>
      )}

      {/* Product List / Table Container */}
      <div className="bg-white rounded-xl border border-slate-200/90 shadow-[0_1px_2px_rgba(0,0,0,0.03)] overflow-hidden">
        <div className="p-4 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <h3 className="text-sm font-semibold text-slate-900">
              Product Portfolio Performance Matrix ({filtered.length})
            </h3>
            {selectedStage !== 'all' && (
              <span className="text-[11px] font-medium text-slate-500">
                · <strong className="capitalize text-slate-800">{selectedStage}</strong>
              </span>
            )}
          </div>

          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2.5" />
            <input
              type="text"
              placeholder="Search product or SKU..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="pl-8 pr-3 py-1.5 text-xs rounded-lg border border-slate-200 bg-slate-50/50 focus:bg-white focus:outline-none focus:border-[#073F35] text-slate-800 w-full sm:w-56"
            />
          </div>
        </div>

        {filtered.length === 0 ? (
          <div className="p-10 text-center space-y-3">
            <Package className="w-9 h-9 text-slate-300 mx-auto" />
            <div className="text-sm font-semibold text-slate-800">
              {products.length === 0
                ? 'No products in your catalog yet'
                : 'No products match the current filter'}
            </div>
            <p className="text-xs text-slate-500 max-w-md mx-auto">
              Add your first product SKU or upload a products CSV to unlock lifecycle classification and margin alerts.
            </p>
            <div className="flex items-center justify-center gap-2 pt-1">
              <button
                onClick={openCreateModal}
                type="button"
                className="px-3 py-1.5 rounded-lg bg-[#073F35] text-white text-xs font-semibold cursor-pointer"
              >
                Add Product
              </button>
              <button
                onClick={() => setCurrentTab('upload')}
                type="button"
                className="px-3 py-1.5 rounded-lg bg-slate-100 text-slate-700 text-xs font-semibold cursor-pointer"
              >
                Import CSV
              </button>
            </div>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200/80 bg-slate-50/70 text-slate-500 font-semibold uppercase text-[10px] tracking-wider">
                  <th className="py-2.5 px-4">Product & SKU</th>
                  <th className="py-2.5 px-4">Stage</th>
                  <th className="py-2.5 px-4 text-right">Price / Cost</th>
                  <th className="py-2.5 px-4 text-right">Monthly Sales</th>
                  <th className="py-2.5 px-4 text-right">Stock</th>
                  <th className="py-2.5 px-4 text-right">Net Margin</th>
                  <th className="py-2.5 px-4">Recommended Strategy</th>
                  <th className="py-2.5 px-4 text-right">Manage</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-slate-700">
                {filtered.map((prod) => {
                  const isGrowing = prod.lifecycleStage === 'growing';
                  const isStable = prod.lifecycleStage === 'stable';
                  const isDeclining = prod.lifecycleStage === 'declining';
                  const isDead = prod.lifecycleStage === 'dead';

                  return (
                    <tr key={prod.id} className="hover:bg-slate-50/60 transition-colors">
                      <td className="py-3 px-4 align-top">
                        <div className="font-medium text-slate-900">
                          {language === 'hi'
                            ? prod.nameHi
                            : language === 'kn'
                            ? prod.nameKn
                            : prod.name}
                        </div>
                        <div className="flex items-center gap-1.5 text-[11px] text-slate-500 mt-0.5">
                          <span className="font-mono text-slate-500">{prod.sku}</span>
                          <span>·</span>
                          <span>{prod.category}</span>
                        </div>
                      </td>

                      <td className="py-3 px-4 align-top">
                        <span
                          className={`inline-flex items-center px-2 py-0.5 rounded text-[11px] font-semibold ${
                            isGrowing
                              ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                              : isStable
                              ? 'bg-teal-50 text-teal-800 border border-teal-200'
                              : isDeclining
                              ? 'bg-amber-50 text-amber-800 border border-amber-200'
                              : 'bg-rose-50 text-rose-800 border border-rose-200'
                          }`}
                        >
                          {isGrowing && 'Growing'}
                          {isStable && 'Stable'}
                          {isDeclining && 'Declining'}
                          {isDead && 'Dead Stock'}
                        </span>
                      </td>

                      <td className="py-3 px-4 align-top text-right font-mono tabular-nums">
                        <div className="flex items-center justify-end gap-1.5">
                          {prod.basePrice > prod.sellingPrice && (
                            <del className="text-[11px] text-slate-400">
                              ₹{prod.basePrice.toLocaleString('en-IN')}
                            </del>
                          )}
                          <span className="text-slate-900 font-semibold">
                            ₹{prod.sellingPrice.toLocaleString('en-IN')}
                          </span>
                        </div>
                        <div className="text-[10px] text-slate-400">
                          Cost ₹{prod.costPrice.toLocaleString('en-IN')}
                        </div>
                      </td>

                      <td className="py-3 px-4 align-top text-right font-mono tabular-nums text-slate-900 font-medium">
                        {prod.monthlySales} pcs
                      </td>

                      <td className="py-3 px-4 align-top text-right font-mono tabular-nums">
                        <span
                          className={
                            prod.stockQuantity <= prod.reorderLevel
                              ? 'text-amber-700 font-bold'
                              : 'text-slate-800'
                          }
                        >
                          {prod.stockQuantity} pcs
                        </span>
                      </td>

                      <td className="py-3 px-4 align-top text-right font-mono tabular-nums font-semibold">
                        <span
                          className={prod.profitMargin > 0 ? 'text-emerald-700' : 'text-rose-700'}
                        >
                          {prod.profitMargin}%
                        </span>
                      </td>

                      <td className="py-3 px-4 align-top text-xs text-slate-600 max-w-xs leading-relaxed">
                        {isGrowing &&
                          'Maintain healthy stock and secure repeat vendor supply for peak demand.'}
                        {isStable && 'Keep current pricing steady and monitor customer fit reviews.'}
                        {isDeclining &&
                          'Review discount depth and check return feedback before ordering more.'}
                        {isDead &&
                          'Bundle with accessories or create a clearance sale to liquidate locked capital.'}
                      </td>

                      <td className="py-3 px-4 align-top text-right">
                        <div className="inline-flex items-center justify-end gap-1.5">
                          {(isDeclining || prod.profitMargin < 0) && (
                            <button
                              onClick={() => setCurrentTab('whatif')}
                              type="button"
                              title="Simulate price fix"
                              className="inline-flex items-center gap-1 text-xs font-semibold text-[#073F35] hover:text-[#0B5145] cursor-pointer mr-1"
                            >
                              <span>Simulate</span>
                              <ArrowRight className="w-3 h-3 text-[#28B99B]" />
                            </button>
                          )}
                          <button
                            onClick={() => openEditModal(prod)}
                            type="button"
                            title="Edit product"
                            className="p-1.5 rounded-md text-slate-500 hover:text-slate-900 hover:bg-slate-100 cursor-pointer"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          <button
                            onClick={() => handleDelete(prod)}
                            type="button"
                            title="Delete product"
                            className="p-1.5 rounded-md text-slate-400 hover:text-rose-600 hover:bg-rose-50 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Create / Edit Product Modal */}
      {modalMode && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-2xs">
          <form
            onSubmit={handleSubmit}
            className="bg-white rounded-xl p-5 max-w-md w-full shadow-xl border border-slate-200 text-slate-900 space-y-4"
          >
            <div className="flex items-center justify-between pb-2 border-b border-slate-100">
              <h3 className="font-bold text-sm">
                {modalMode === 'create' ? 'Add New Product SKU' : `Edit ${editingProduct?.sku}`}
              </h3>
              <button
                type="button"
                onClick={() => setModalMode(null)}
                className="text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3 text-xs">
              <div className="col-span-2">
                <label className="block font-semibold text-slate-700 mb-1">Product Name</label>
                <input
                  type="text"
                  required
                  value={form.name}
                  onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                  placeholder="e.g. Cotton Blockprint Kurti"
                  className="w-full px-3 py-1.5 rounded-lg border border-slate-200 focus:outline-none focus:border-[#073F35]"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">SKU Code</label>
                <input
                  type="text"
                  value={form.sku}
                  disabled={modalMode === 'edit'}
                  onChange={(e) => setForm((f) => ({ ...f, sku: e.target.value }))}
                  placeholder="KUR-NEW-01"
                  className="w-full px-3 py-1.5 rounded-lg border border-slate-200 font-mono focus:outline-none focus:border-[#073F35] disabled:bg-slate-50"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Category</label>
                <input
                  type="text"
                  value={form.category}
                  onChange={(e) => setForm((f) => ({ ...f, category: e.target.value }))}
                  placeholder="Kurtas"
                  className="w-full px-3 py-1.5 rounded-lg border border-slate-200 focus:outline-none focus:border-[#073F35]"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">MRP (₹)</label>
                <input
                  type="number"
                  min={1}
                  required
                  value={form.basePrice}
                  onChange={(e) => setForm((f) => ({ ...f, basePrice: e.target.value }))}
                  className="w-full px-3 py-1.5 rounded-lg border border-slate-200 font-mono focus:outline-none focus:border-[#073F35]"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Selling Price (₹)</label>
                <input
                  type="number"
                  min={1}
                  required
                  value={form.sellingPrice}
                  onChange={(e) => setForm((f) => ({ ...f, sellingPrice: e.target.value }))}
                  className="w-full px-3 py-1.5 rounded-lg border border-slate-200 font-mono focus:outline-none focus:border-[#073F35]"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Vendor Cost (₹)</label>
                <input
                  type="number"
                  min={1}
                  required
                  value={form.costPrice}
                  onChange={(e) => setForm((f) => ({ ...f, costPrice: e.target.value }))}
                  className="w-full px-3 py-1.5 rounded-lg border border-slate-200 font-mono focus:outline-none focus:border-[#073F35]"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Stock Quantity</label>
                <input
                  type="number"
                  min={0}
                  required
                  value={form.stockQuantity}
                  onChange={(e) => setForm((f) => ({ ...f, stockQuantity: e.target.value }))}
                  className="w-full px-3 py-1.5 rounded-lg border border-slate-200 font-mono focus:outline-none focus:border-[#073F35]"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Reorder Trigger</label>
                <input
                  type="number"
                  min={1}
                  required
                  value={form.reorderLevel}
                  onChange={(e) => setForm((f) => ({ ...f, reorderLevel: e.target.value }))}
                  className="w-full px-3 py-1.5 rounded-lg border border-slate-200 font-mono focus:outline-none focus:border-[#073F35]"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Daily Sales Speed</label>
                <input
                  type="number"
                  min={0}
                  step="0.1"
                  required
                  value={form.dailyVelocity}
                  onChange={(e) => setForm((f) => ({ ...f, dailyVelocity: e.target.value }))}
                  className="w-full px-3 py-1.5 rounded-lg border border-slate-200 font-mono focus:outline-none focus:border-[#073F35]"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setModalMode(null)}
                className="px-3 py-1.5 rounded-md text-xs font-medium text-slate-600 hover:bg-slate-100 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="px-4 py-1.5 bg-[#073F35] hover:bg-[#0B5145] disabled:opacity-60 text-white text-xs font-semibold rounded-md transition-colors cursor-pointer"
              >
                {submitting ? 'Saving...' : modalMode === 'create' ? 'Create Product' : 'Save Changes'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
