import React, { useState } from 'react';
import { useApp } from '../context/AppContext';
import { Tag } from 'lucide-react';

export const DiscountView: React.FC = () => {
  const { products, updateProduct, language, t, addToast, triggerConfetti, setCurrentTab } =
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

  const handleApplyDiscountChange = async (
    productId: string,
    basePrice: number,
    newDiscount: number
  ) => {
    const clampedDiscount = Math.max(0, Math.min(80, newDiscount));
    const newSellingPrice = Math.max(1, Math.round(basePrice * (1 - clampedDiscount / 100)));
    setUpdatingId(productId);
    try {
      await updateProduct(productId, {
        sellingPrice: newSellingPrice,
        discountPercent: clampedDiscount,
      });
      triggerConfetti();
      addToast(
        language === 'hi'
          ? `छूट बदलकर ${clampedDiscount}% कर दी गई!`
          : language === 'kn'
          ? `ರಿಯಾಯಿತಿಯನ್ನು ${clampedDiscount}% ಗೆ ಬದಲಾಯಿಸಲಾಗಿದೆ!`
          : `Discount adjusted to ${clampedDiscount}% (₹${newSellingPrice}). Margins updated.`,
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
          <p className="text-xs text-slate-500 mt-0.5">{t.discountView.subtitle}</p>
        </div>
      </div>

      {/* 3 Summary Stats */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-white p-5 rounded-xl border border-slate-200/90">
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

        <div className="bg-white p-5 rounded-xl border border-slate-200/90">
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

        <div className="bg-white p-5 rounded-xl border border-slate-200/90">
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

      {/* Structured Discount Table & Action Recommendations */}
      <div className="bg-white rounded-xl border border-slate-200/90 overflow-hidden">
        <div className="p-4 border-b border-slate-200">
          <h3 className="text-sm font-semibold text-slate-900">
            Active Discount Performance & Recommendations
          </h3>
          <p className="text-xs text-slate-500">
            Evaluating volume elasticity versus gross margin compression
          </p>
        </div>

        {discountedProducts.length === 0 ? (
          <div className="p-10 text-center space-y-2">
            <Tag className="w-8 h-8 text-slate-300 mx-auto" />
            <div className="text-sm font-semibold text-slate-800">
              No active discounted SKUs
            </div>
            <p className="text-xs text-slate-500">
              Your catalog items are currently listed at full MRP. Use What-If Simulator to test promotional pricing.
            </p>
            <button
              onClick={() => setCurrentTab('whatif')}
              type="button"
              className="mt-2 px-3 py-1.5 rounded-lg bg-[#073F35] text-white text-xs font-semibold cursor-pointer"
            >
              Open What-If Simulator
            </button>
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {discountedProducts.map((prod) => {
              const isLoss = prod.profit < 0;
              const isHighMargin = prod.profitMargin > 40;
              const isUpdating = updatingId === prod.id;

              return (
                <div
                  key={prod.id}
                  className="p-4 flex flex-col md:flex-row md:items-center justify-between gap-4 hover:bg-slate-50/50 transition-colors"
                >
                  <div className="space-y-1 min-w-0 md:w-1/3">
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
                    <div className="flex items-center gap-3 text-xs text-slate-500 tabular-nums">
                      <span>
                        MRP: <del className="text-slate-400">₹{prod.basePrice}</del>
                      </span>
                      <span>
                        Selling: <strong className="text-slate-900">₹{prod.sellingPrice}</strong>
                      </span>
                      <span>Cost: ₹{prod.costPrice}</span>
                    </div>
                  </div>

                  <div className="flex items-center gap-6 text-xs shrink-0">
                    <div>
                      <span className="text-[10px] text-slate-400 block font-medium">Discount</span>
                      <span className="font-bold text-slate-900 tabular-nums">
                        {prod.discountPercent}% OFF
                      </span>
                    </div>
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
                      <span className="text-[10px] text-slate-400 block font-medium">
                        Monthly Gain
                      </span>
                      <span
                        className={`font-bold tabular-nums ${
                          isLoss ? 'text-[#F18D78]' : 'text-slate-900'
                        }`}
                      >
                        {prod.profit >= 0
                          ? `+₹${prod.profit.toLocaleString('en-IN')}`
                          : `-₹${Math.abs(prod.profit).toLocaleString('en-IN')}`}
                      </span>
                    </div>
                  </div>

                  <div className="md:w-1/3 flex items-center justify-between md:justify-end gap-3 text-xs">
                    {isLoss ? (
                      <div className="flex items-center gap-2 w-full md:w-auto justify-end">
                        <span className="text-[11px] text-[#F18D78] font-medium hidden sm:inline">
                          Losing money per sale
                        </span>
                        <button
                          type="button"
                          disabled={isUpdating}
                          onClick={() =>
                            handleApplyDiscountChange(
                              prod.id,
                              prod.basePrice,
                              Math.max(10, Math.min(25, prod.discountPercent - 12))
                            )
                          }
                          className="px-3 py-1.5 bg-[#073F35] hover:bg-[#0B5145] disabled:opacity-60 text-white text-xs font-semibold rounded-md shadow-2xs transition-colors cursor-pointer"
                        >
                          {isUpdating ? 'Updating...' : 'Cut Discount to 25%'}
                        </button>
                      </div>
                    ) : isHighMargin ? (
                      <div className="flex items-center gap-2 w-full md:w-auto justify-end">
                        <span className="text-[11px] text-slate-500 hidden sm:inline">
                          Margin supports promo
                        </span>
                        <button
                          type="button"
                          disabled={isUpdating}
                          onClick={() =>
                            handleApplyDiscountChange(
                              prod.id,
                              prod.basePrice,
                              prod.discountPercent + 3
                            )
                          }
                          className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 disabled:opacity-60 text-slate-800 text-xs font-semibold rounded-md transition-colors cursor-pointer"
                        >
                          {isUpdating ? 'Updating...' : '+3% Volume Promo'}
                        </button>
                      </div>
                    ) : (
                      <span className="text-xs text-slate-500 font-medium">
                        Healthy &amp; stable balance
                      </span>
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
