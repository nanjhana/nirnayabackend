import React, { useState, useMemo, useEffect } from 'react';
import { useApp } from '../context/AppContext';
import { apiFetch } from '../lib/api';
import { ExplanationItem } from '../types';
import { Sparkles, Database, ArrowRight, AlertTriangle, Loader2, HelpCircle, RotateCcw } from 'lucide-react';

export const ExplainView: React.FC = () => {
  const { products, orders, language, t, setCurrentTab, user } = useApp();

  const [aiExplanations, setAiExplanations] = useState<ExplanationItem[] | null>(null);
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);

  // Reset AI cache when active seller or language changes
  useEffect(() => {
    setAiExplanations(null);
    setAiError(null);
  }, [user.email, language]);

  // Dynamically derive explainable evidence cards from the seller's actual live records
  const liveExplanations = useMemo<ExplanationItem[]>(() => {
    if (products.length === 0) return [];

    const items: ExplanationItem[] = [];

    // 1. Lowest stock / stockout risk product
    const lowStock = [...products].sort((a, b) => a.daysOfStockLeft - b.daysOfStockLeft)[0];
    if (lowStock) {
      const estRiskRevenue = Math.round(
        lowStock.dailyVelocity * 7 * lowStock.sellingPrice
      );
      items.push({
        id: `exp-stock-${lowStock.id}`,
        title: `Restock ${lowStock.name} (${Math.max(20, lowStock.reorderLevel * 2)} pcs)`,
        sku: lowStock.sku,
        category: 'Inventory Management',
        whyDidItHappen: `Current sales velocity is ${lowStock.dailyVelocity} pcs/day while warehouse stock dropped to ${lowStock.stockQuantity} pcs (reorder point: ${lowStock.reorderLevel} pcs).`,
        whatWillHappenNext: `At this rate, ${lowStock.sku} stocks out in ${lowStock.daysOfStockLeft} days, risking ~₹${estRiskRevenue.toLocaleString('en-IN')} in weekly revenue and search rank erosion.`,
        whatShouldIDo: `Create a restock purchase order for ${Math.max(20, lowStock.reorderLevel * 2)} pcs in Stock Planner immediately.`,
        evidenceNumbers: [
          { label: 'Warehouse Stock', value: `${lowStock.stockQuantity} pcs` },
          { label: 'Daily Sales Speed', value: `${lowStock.dailyVelocity} pcs/day` },
          { label: 'Days to Stockout', value: `${lowStock.daysOfStockLeft} days` },
          { label: 'Weekly Revenue at Risk', value: `₹${estRiskRevenue.toLocaleString('en-IN')}` },
        ],
      });
    }

    // 2. Worst margin / loss-making product
    const worstMargin = [...products].sort((a, b) => a.profit - b.profit)[0];
    if (worstMargin && worstMargin.id !== lowStock?.id) {
      const fee = Math.round(worstMargin.sellingPrice * 0.12);
      const netUnit = worstMargin.sellingPrice - worstMargin.costPrice - 95 - fee;
      items.push({
        id: `exp-margin-${worstMargin.id}`,
        title:
          worstMargin.profit < 0
            ? `Fix negative margin on ${worstMargin.name}`
            : `Protect margin floor on ${worstMargin.name}`,
        sku: worstMargin.sku,
        category: 'Pricing & Margin Protection',
        whyDidItHappen: `Listed at ₹${worstMargin.sellingPrice} (${worstMargin.discountPercent}% off MRP ₹${worstMargin.basePrice}) against ₹${worstMargin.costPrice} cost and a ${worstMargin.returnRate}% return rate.`,
        whatWillHappenNext: `Continuing at this price yields ₹${netUnit}/unit net contribution (${worstMargin.profit >= 0 ? `+₹${worstMargin.profit.toLocaleString('en-IN')}` : `-₹${Math.abs(worstMargin.profit).toLocaleString('en-IN')}`} monthly).`,
        whatShouldIDo: `Open What-If Simulator to test lowering the discount below ${Math.max(5, worstMargin.discountPercent - 10)}% and verify break-even price.`,
        evidenceNumbers: [
          { label: 'Selling Price', value: `₹${worstMargin.sellingPrice}` },
          { label: 'Unit Cost', value: `₹${worstMargin.costPrice}` },
          { label: 'Net Margin', value: `${worstMargin.profitMargin}%` },
          { label: 'Return Rate', value: `${worstMargin.returnRate}%` },
        ],
      });
    }

    // 3. Highest return-rate SKU or highest-risk order SKU
    const highReturnSku = [...products].sort((a, b) => b.returnRate - a.returnRate)[0];
    if (highReturnSku && highReturnSku.returnRate > 0) {
      const skuOrders = orders.filter((o) => o.sku === highReturnSku.sku);
      const returnedOrders = skuOrders.filter(
        (o) => o.status === 'Returned' || o.status === 'RTO'
      );
      items.push({
        id: `exp-return-${highReturnSku.id}`,
        title: `Reduce ${highReturnSku.returnRate}% returns on ${highReturnSku.name}`,
        sku: highReturnSku.sku,
        category: 'Customer Returns Prevention',
        whyDidItHappen: `Primary return driver recorded on this SKU is "${highReturnSku.primaryReturnReason}". ${returnedOrders.length} flagged return/RTO orders logged in current ledger.`,
        whatWillHappenNext: `Reverse courier and restocking fees reduce net profitability and trigger marketplace SLA penalties if return rate crosses 20%.`,
        whatShouldIDo: `Verify high-risk COD orders in COD & Returns Guard and address "${highReturnSku.primaryReturnReason}" on the listing page.`,
        evidenceNumbers: [
          { label: 'SKU Return Rate', value: `${highReturnSku.returnRate}%` },
          { label: 'SKU RTO Rate', value: `${highReturnSku.rtoRate}%` },
          { label: 'Logged Orders', value: `${skuOrders.length}` },
          { label: 'Primary Driver', value: highReturnSku.primaryReturnReason },
        ],
      });
    }

    return items;
  }, [products, orders]);

  const displayedExplanations = aiExplanations || liveExplanations;

  const handleRunGeminiExplain = async () => {
    setAiLoading(true);
    setAiError(null);
    try {
      const res = await apiFetch<{ explanations: ExplanationItem[] }>('/api/ai/explain', {
        method: 'POST',
        body: JSON.stringify({ language }),
      });
      setAiExplanations(res.explanations);
    } catch (err) {
      setAiError(
        err instanceof Error ? err.message : 'Failed to generate AI diagnosis from Gemini.'
      );
    } finally {
      setAiLoading(false);
    }
  };

  return (
    <div className="space-y-6 pb-12">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-slate-900 tracking-tight">
            {t.explainView.title}
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">{t.explainView.subtitle}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
          {aiExplanations && (
            <button
              type="button"
              onClick={() => setAiExplanations(null)}
              className="inline-flex items-center gap-1.5 px-3 py-2 bg-white hover:bg-slate-50 border border-slate-200 text-slate-700 text-xs font-semibold transition-colors cursor-pointer"
            >
              <span>Reset to Live Engine</span>
            </button>
          )}
          <button
            type="button"
            onClick={handleRunGeminiExplain}
            disabled={aiLoading || (products.length === 0 && orders.length === 0)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#073F35] hover:bg-[#0B5145] disabled:opacity-60 text-white text-xs font-semibold transition-colors cursor-pointer"
          >
            {aiLoading ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin text-[#28B99B]" />
            ) : (
              <Sparkles className="w-3.5 h-3.5 text-[#28B99B]" />
            )}
            <span>{aiLoading ? 'Generating Diagnosis...' : 'Generate AI Diagnosis'}</span>
          </button>
        </div>
      </div>

      {aiError && (
        <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 text-rose-900 text-xs flex items-start justify-between gap-3">
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
            <div>
              <p className="font-semibold">AI Diagnosis Error</p>
              <p className="text-rose-700 mt-0.5">{aiError}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleRunGeminiExplain}
            disabled={aiLoading || (products.length === 0 && orders.length === 0)}
            className="px-2.5 py-1 bg-white border border-rose-200 text-rose-800 font-semibold hover:bg-rose-100/50 inline-flex items-center gap-1 shrink-0 cursor-pointer"
          >
            <RotateCcw className="w-3 h-3" />
            <span>Retry</span>
          </button>
        </div>
      )}

      {displayedExplanations.length === 0 ? (
        <div className="bg-white rounded-xl p-10 text-center border border-slate-200/90 space-y-2">
          <HelpCircle className="w-8 h-8 text-slate-300 mx-auto" />
          <div className="text-sm font-semibold text-slate-800">
            No catalog or order signals to explain yet
          </div>
          <p className="text-xs text-slate-500">
            Add products or upload orders CSV to generate root-cause explanations for your store.
          </p>
          <button
            type="button"
            onClick={() => setCurrentTab('products')}
            className="mt-2 px-3 py-1.5 rounded-lg bg-[#073F35] text-white text-xs font-semibold cursor-pointer"
          >
            Add First Product
          </button>
        </div>
      ) : (
        <div className="space-y-4">
          {displayedExplanations.map((item) => (
            <div
              key={item.id}
              className="bg-white rounded-xl p-5 border border-slate-200/90 shadow-[0_1px_2px_rgba(0,0,0,0.03)] space-y-4"
            >
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 pb-3 border-b border-slate-100">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-[10px] font-semibold uppercase tracking-wider px-2 py-0.5 rounded bg-slate-100 text-slate-700">
                      {item.category}
                    </span>
                    <span className="text-xs font-mono text-slate-400">SKU: {item.sku}</span>
                  </div>
                  <h3 className="text-sm font-bold text-slate-900 mt-1">{item.title}</h3>
                </div>

                <button
                  onClick={() => setCurrentTab('actions')}
                  type="button"
                  className="self-start sm:self-auto inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#073F35] hover:bg-[#0B5145] text-white text-xs font-medium transition-colors cursor-pointer shadow-xs"
                >
                  <span>Execute in Action Center</span>
                  <ArrowRight className="w-3.5 h-3.5 text-[#28B99B]" />
                </button>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200/70 space-y-1">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-slate-800">
                    <span className="w-4 h-4 rounded-full bg-slate-800 text-white flex items-center justify-center text-[10px] font-bold">
                      1
                    </span>
                    <span>{t.explainView.badgeWhy}</span>
                  </div>
                  <p className="text-xs text-slate-600 leading-relaxed pt-1">
                    {item.whyDidItHappen}
                  </p>
                </div>

                <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200/70 space-y-1">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-slate-800">
                    <span className="w-4 h-4 rounded-full bg-slate-700 text-white flex items-center justify-center text-[10px] font-bold">
                      2
                    </span>
                    <span>{t.explainView.badgeNext}</span>
                  </div>
                  <p className="text-xs text-slate-600 leading-relaxed pt-1">
                    {item.whatWillHappenNext}
                  </p>
                </div>

                <div className="p-3.5 rounded-lg bg-emerald-50/50 border border-emerald-200 space-y-1">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-[#073F35]">
                    <span className="w-4 h-4 rounded-full bg-[#073F35] text-white flex items-center justify-center text-[10px] font-bold">
                      3
                    </span>
                    <span>{t.explainView.badgeAction}</span>
                  </div>
                  <p className="text-xs text-slate-800 font-medium leading-relaxed pt-1">
                    {item.whatShouldIDo}
                  </p>
                </div>
              </div>

              <div className="bg-slate-50/80 p-3 rounded-lg border border-slate-100">
                <div className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-600 mb-2">
                  <Database className="w-3.5 h-3.5 text-slate-400" />
                  <span>{t.explainView.evidenceHeading}</span>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                  {item.evidenceNumbers.map((ev, evIdx) => (
                    <div key={`${item.id}-ev-${evIdx}`} className="bg-white p-2 rounded-md border border-slate-200/80">
                      <span className="text-[10px] text-slate-400 block truncate">{ev.label}</span>
                      <strong className="text-xs font-bold text-slate-900 tabular-nums">
                        {ev.value}
                      </strong>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
