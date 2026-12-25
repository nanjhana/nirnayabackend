import React, { useState } from 'react';
import { useApp } from '../context/AppContext';
import { getOptimalRLPrice } from '../services/dynamicPricing';
import { Tag, ArrowRight, Zap } from 'lucide-react';

export const DiscountView: React.FC = () => {
  const { products, updateProduct, user, language, t, addToast, triggerConfetti, setCurrentTab } =
    useApp();
  const [updatingId, setUpdatingId] = useState<string | null>(null);

  const discountedProducts = products.filter((p) => p.discountPercent > 0);
  const avgDiscount =
    discountedProducts.length > 0
      ? (
          discountedProducts.reduce((sum, p) => sum + p.discountPercent, 0) /
          discountedProducts.length
        ).toFixed(1)
      : '0.0';
  const healthyCount = discountedProducts.filter((p) => p.profit > 0).length;
  const lossMakers = discountedProducts.filter((p) => p.profit < 0);

  const handleApplyOptimalPrice = async (productId: string, basePrice: number, optimalPrice: number) => {
    const newDiscount = Math.max(0, Math.min(80, Math.round(((basePrice - optimalPrice) / Math.max(1, basePrice)) * 100)));
    setUpdatingId(productId);
    try {
      await updateProduct(productId, {
        sellingPrice: Math.max(1, optimalPrice),
        discountPercent: newDiscount,
      });
      triggerConfetti();
      addToast(
        language === 'hi'
          ? `RL अनुकूलित मूल्य ₹${optimalPrice} (${newDiscount}% छूट) लागू किया गया!`
          : language === 'kn'
          ? `RL ಅತ್ಯುತ್ತಮ ಬೆಲೆ ₹${optimalPrice} (${newDiscount}% ರಿಯಾಯಿತಿ) ಅನ್ವಯಿಸಲಾಗಿದೆ!`
          : `Applied RL optimal price ₹${optimalPrice} (${newDiscount}% off). Margins updated.`,
        'success'
      );
    } catch (err) {
      addToast(err instanceof Error ? err.message : 'Failed to update discount.', 'error');
    } finally {
      setUpdatingId(null);
    }
  };

  return (
    <div className="space-y-6 pb-12 max-w-7xl mx-auto">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2 border-b border-slate-200/80">
        <div>
          <h2 className="text-xl font-bold text-slate-900 tracking-tight">
            {t.discountView.title}
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Adaptive RL pricing recommendations with reference MRP left and discounted sale price right
          </p>
        </div>
        <button
          type="button"
          onClick={() => setCurrentTab('whatif')}
          className="text-xs font-semibold text-[#073F35] hover:underline inline-flex items-center gap-1 cursor-pointer self-start sm:self-auto"
        >
          <Zap className="w-3.5 h-3.5 text-[#28B99B]" />
          <span>Open Full RL Simulator →</span>
        </button>
      </div>

      {/* 3 Compact Summary Stats */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-white p-5 border border-slate-200/90">
          <span className="text-xs font-medium text-slate-500">
            {t.discountView.activeDiscounts}
          </span>
          <div className="text-2xl font-bold text-slate-900 tabular-nums mt-1">
            {discountedProducts.length} {discountedProducts.length === 1 ? 'Product' : 'Products'}
          </div>
          <span className="text-xs text-slate-400 mt-1 block tabular-nums">
            Catalog discount average: {avgDiscount}%
          </span>
        </div>

        <div className="bg-white p-5 border border-slate-200/90">
          <span className="text-xs font-medium text-slate-500">
            {t.discountView.profitableDiscounts}
          </span>
          <div className="text-2xl font-bold text-[#073F35] tabular-nums mt-1">
            {healthyCount} Healthy
          </div>
          <span className="text-xs text-[#28B99B] font-semibold mt-1 block">
            Positive margins preserved
          </span>
        </div>

        <div className="bg-white p-5 border border-slate-200/90">
          <span className="text-xs font-medium text-[#F18D78]">
            {t.discountView.lossWarning}
          </span>
          <div className="text-2xl font-bold text-[#F18D78] tabular-nums mt-1">
            {lossMakers.length} {lossMakers.length === 1 ? 'Loss-Maker' : 'Loss-Makers'}
          </div>
          <span className="text-xs text-slate-500 mt-1 block">
            {lossMakers.length > 0
              ? `${lossMakers[0].name} (-₹${Math.abs(lossMakers[0].profit).toLocaleString('en-IN')})`
              : 'All discounted SKUs are currently profitable'}
          </span>
        </div>
      </div>

      {/* Discount Optimization List */}
      <div className="bg-white border border-slate-200/90 overflow-hidden">
        <div className="p-4 border-b border-slate-200">
          <h3 className="text-sm font-semibold text-slate-900">
            RL Dynamic Discount Recommendations
          </h3>
          <p className="text-xs text-slate-500">
            Elasticity-adjusted sale prices compared vertically against MRP and profit guardrails
          </p>
        </div>

        {discountedProducts.length === 0 ? (
          <div className="p-10 text-center space-y-2">
            <Tag className="w-8 h-8 text-slate-300 mx-auto" />
            <div className="text-sm font-semibold text-slate-800">
              No active discounted SKUs
            </div>
            <p className="text-xs text-slate-500">
              Your catalog items are currently listed at full MRP. Use the RL Simulator to test promotional pricing.
            </p>
            <button
              onClick={() => setCurrentTab('whatif')}
              type="button"
              className="mt-2 px-3 py-1.5 bg-[#073F35] text-white text-xs font-semibold cursor-pointer"
            >
              Open RL Simulator
            </button>
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {discountedProducts.map((prod) => {
              const isLoss = prod.profit < 0;
              const isUpdating = updatingId === prod.id;
              const rlRec = getOptimalRLPrice({
                id: prod.id,
                costPrice: prod.costPrice,
                shippingCost: 95,
                currentPrice: prod.sellingPrice,
                basePrice: prod.basePrice,
                competitorPrice: Math.round(prod.sellingPrice * 1.03),
                demandElasticity: prod.category.toLowerCase().includes('access') ? -1.7 : -1.4,
                currentOrders: Math.max(1, prod.monthlySales),
                returnRatePct: prod.returnRate,
                maxDiscountPct: user.guardrails.maxDiscount,
                minMarginFloorPct: user.guardrails.minMarginFloor,
              });
              const hasAction = Math.abs(rlRec.recommendedPrice - prod.sellingPrice) >= 10 || isLoss;

              return (
                <div
                  key={prod.id}
                  className="p-4 flex flex-col md:flex-row md:items-center justify-between gap-4 hover:bg-slate-50/50 transition-colors"
                >
                  <div className="space-y-1 min-w-0 md:w-2/5">
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-xs text-slate-900 truncate">
                        {language === 'hi'
                          ? prod.nameHi
                          : language === 'kn'
                          ? prod.nameKn
                          : prod.name}
                      </span>
                      <span className="text-[10px] font-mono text-slate-400 shrink-0">
                        {prod.sku}
                      </span>
                    </div>
                    {/* Visual merchandising cue: higher reference MRP on LEFT, discounted sale price on RIGHT */}
                    <div className="flex items-center gap-2 text-xs tabular-nums">
                      <del className="text-slate-400 font-mono">₹{prod.basePrice}</del>
                      <ArrowRight className="w-3 h-3 text-slate-400" />
                      <strong className="text-slate-900 font-mono">₹{prod.sellingPrice}</strong>
                      <span className="text-[11px] font-semibold text-[#28B99B]">
                        {prod.discountPercent}% OFF
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-6 text-xs shrink-0">
                    <div>
                      <span className="text-[10px] text-slate-400 block font-medium">Net Margin</span>
                      <span
                        className={`font-bold tabular-nums ${
                          isLoss ? 'text-[#F18D78]' : 'text-[#073F35]'
                        }`}
                      >
                        {prod.profitMargin > 0 ? `+${prod.profitMargin}%` : `${prod.profitMargin}%`}
                      </span>
                    </div>
                    <div>
                      <span className="text-[10px] text-slate-400 block font-medium">RL Target</span>
                      <span className="font-mono font-bold text-[#073F35] tabular-nums">
                        ₹{rlRec.recommendedPrice} ({rlRec.netMarginPct}%)
                      </span>
                    </div>
                  </div>

                  <div className="md:w-1/4 flex items-center justify-end gap-2 text-xs">
                    {hasAction ? (
                      <button
                        type="button"
                        disabled={isUpdating}
                        onClick={() =>
                          handleApplyOptimalPrice(prod.id, prod.basePrice, rlRec.recommendedPrice)
                        }
                        className={`px-3 py-1.5 disabled:opacity-60 text-white text-xs font-semibold transition-colors cursor-pointer ${
                          isLoss ? 'bg-[#F18D78] hover:bg-rose-500' : 'bg-[#073F35] hover:bg-[#0B5145]'
                        }`}
                      >
                        {isUpdating ? 'Applying...' : `Apply RL ₹${rlRec.recommendedPrice}`}
                      </button>
                    ) : (
                      <span className="text-xs text-slate-500 font-medium">At RL optimum</span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
