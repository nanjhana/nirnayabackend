import React from 'react';
import { useApp } from '../context/AppContext';
import { Sparkles, ArrowRight, RotateCcw } from 'lucide-react';

export const ReturnReasonsView: React.FC = () => {
  const { analytics, products, orders, language, t, setCurrentTab } = useApp();

  const reasons = analytics.returnReasons || [];
  const totalReturnsCount = reasons.reduce((acc, curr) => acc + curr.count, 0);
  const totalFinancialLoss = reasons.reduce((acc, curr) => acc + curr.impactRupees, 0);
  const primaryReason = reasons[0];

  const topReturnSkus = [...products]
    .filter((p) => p.returnRate > 0)
    .sort((a, b) => b.returnRate - a.returnRate)
    .slice(0, 2);

  return (
    <div className="space-y-6 pb-12">
      {/* Page Header */}
      <div>
        <h2 className="text-xl font-bold text-slate-900 tracking-tight">
          {t.reasonsView.title}
        </h2>
        <p className="text-xs text-slate-500 mt-0.5">{t.reasonsView.subtitle}</p>
      </div>

      {/* Summary Stat Bar */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white p-4 rounded-xl border border-slate-200/90 shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
          <div className="text-xs text-slate-500 font-medium mb-1">Total Analyzed Returns</div>
          <div className="text-2xl font-bold text-slate-900 tabular-nums">
            {totalReturnsCount} orders
          </div>
          <p className="text-[11px] text-slate-500 mt-1">
            Logged returned &amp; RTO orders in active filter
          </p>
        </div>

        <div className="bg-white p-4 rounded-xl border border-slate-200/90 shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
          <div className="text-xs text-slate-500 font-medium mb-1">
            Reverse Transit Financial Loss
          </div>
          <div className="text-2xl font-bold text-rose-700 tabular-nums">
            ₹{totalFinancialLoss.toLocaleString('en-IN')}
          </div>
          <p className="text-[11px] text-slate-500 mt-1">
            Courier fees &amp; restock processing loss
          </p>
        </div>

        <div className="bg-white p-4 rounded-xl border border-slate-200/90 shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
          <div className="text-xs text-slate-500 font-medium mb-1">Primary Root Cause</div>
          <div className="text-xl font-bold text-[#073F35] truncate">
            {primaryReason
              ? `${
                  language === 'hi'
                    ? primaryReason.reasonHi
                    : language === 'kn'
                    ? primaryReason.reasonKn
                    : primaryReason.reason
                } (${primaryReason.percentage}%)`
              : 'No Returns Logged'}
          </div>
          <p className="text-[11px] text-slate-500 mt-1">
            {primaryReason
              ? primaryReason.action
              : 'Your active order log has zero returns or RTOs'}
          </p>
        </div>
      </div>

      {/* Top Root Cause Distribution Card */}
      <div className="bg-white rounded-xl border border-slate-200/90 shadow-[0_1px_2px_rgba(0,0,0,0.03)] overflow-hidden">
        <div className="p-4 border-b border-slate-100 flex items-center justify-between">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">
              {t.reasonsView.topReasonsTitle}
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Customer-reported return reasons mapped with estimated financial impact and fix
            </p>
          </div>
        </div>

        {reasons.length === 0 ? (
          <div className="p-10 text-center space-y-2">
            <RotateCcw className="w-8 h-8 text-slate-300 mx-auto" />
            <div className="text-sm font-semibold text-slate-800">
              No return reasons recorded yet
            </div>
            <p className="text-xs text-slate-500">
              Mark an order as Returned/RTO in COD &amp; Returns Guard or upload a Returns CSV to inspect root causes.
            </p>
            <button
              type="button"
              onClick={() => setCurrentTab('returns')}
              className="mt-2 px-3 py-1.5 rounded-lg bg-[#073F35] text-white text-xs font-semibold cursor-pointer"
            >
              Open COD &amp; Returns Guard
            </button>
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {reasons.map((item) => {
              const isTop = item.percentage >= 30;
              const title =
                language === 'hi'
                  ? item.reasonHi
                  : language === 'kn'
                  ? item.reasonKn
                  : item.reason;

              return (
                <div key={item.reason} className="p-4 hover:bg-slate-50/50 transition-colors">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-2">
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-xs text-slate-900">{title}</span>
                      <span
                        className={`text-[10px] font-bold px-2 py-0.5 rounded tabular-nums ${
                          isTop ? 'bg-rose-100 text-rose-800' : 'bg-slate-100 text-slate-700'
                        }`}
                      >
                        {item.percentage}% of all returns
                      </span>
                    </div>

                    <div className="flex items-center gap-3 text-xs text-slate-500">
                      <span>
                        <strong className="text-slate-800 font-semibold tabular-nums">
                          {item.count}
                        </strong>{' '}
                        returns
                      </span>
                      <span className="text-slate-300">·</span>
                      <span className="font-mono font-medium text-rose-700 tabular-nums">
                        -₹{item.impactRupees.toLocaleString('en-IN')}
                      </span>
                    </div>
                  </div>

                  <div className="w-full h-1.5 bg-slate-100 overflow-hidden mb-2.5">
                    <div
                      className="h-full transition-all duration-500"
                      style={{
                        width: `${item.percentage}%`,
                        backgroundColor: isTop
                          ? '#F18D78'
                          : item.percentage > 15
                          ? '#0B5145'
                          : '#28B99B',
                      }}
                    />
                  </div>

                  <div className="flex items-start gap-2 text-xs text-slate-600 bg-slate-50 p-2.5 rounded-lg border border-slate-100">
                    <Sparkles className="w-3.5 h-3.5 text-[#28B99B] shrink-0 mt-0.5" />
                    <p className="leading-relaxed">
                      <strong className="text-slate-800">{t.reasonsView.howToFix}:</strong>{' '}
                      {item.action}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Product-Specific Root Cause Diagnostic Panels (Live from Seller Catalog) */}
      {topReturnSkus.length > 0 && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {topReturnSkus.map((skuItem, idx) => {
            const skuReturns = orders.filter(
              (o) =>
                o.sku === skuItem.sku && (o.status === 'Returned' || o.status === 'RTO')
            );
            const skuLoss = skuReturns.reduce((s, o) => s + o.courierCost * 2, 0);

            return (
              <div
                key={skuItem.id}
                className="bg-white rounded-xl p-5 border border-slate-200/90 shadow-[0_1px_2px_rgba(0,0,0,0.03)] space-y-3"
              >
                <div className="flex items-center justify-between">
                  <span
                    className={`text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded border ${
                      idx === 0
                        ? 'bg-rose-50 text-rose-700 border-rose-200'
                        : 'bg-amber-50 text-amber-700 border-amber-200'
                    }`}
                  >
                    {idx === 0 ? 'Highest Return Rate SKU' : 'Secondary Return Alert'}
                  </span>
                  <span className="font-mono text-[11px] text-slate-400">{skuItem.sku}</span>
                </div>

                <div>
                  <h4 className="text-sm font-semibold text-slate-900">
                    {language === 'hi'
                      ? skuItem.nameHi
                      : language === 'kn'
                      ? skuItem.nameKn
                      : skuItem.name}
                  </h4>
                  <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
                    {skuItem.returnRate}% return rate · {skuItem.rtoRate}% RTO rate · ₹
                    {skuLoss.toLocaleString('en-IN')} logged reverse courier cost
                  </p>
                </div>

                <div className="p-3 rounded-lg bg-slate-50 border border-slate-100 text-xs space-y-2 text-slate-700">
                  <div>
                    <span className="font-semibold text-slate-900 block mb-0.5">
                      Primary Recorded Driver:
                    </span>
                    <p className="text-slate-600 leading-relaxed">
                      {skuItem.primaryReturnReason} across {skuItem.category} shipments. Net SKU margin is{' '}
                      <strong className={skuItem.profitMargin < 0 ? 'text-rose-700' : 'text-slate-900'}>
                        {skuItem.profitMargin}%
                      </strong>
                      .
                    </p>
                  </div>
                  <div className="pt-2 border-t border-slate-200">
                    <span className="font-semibold text-[#073F35] block mb-0.5">
                      Recommended Resolution:
                    </span>
                    <p className="text-slate-700 leading-relaxed">
                      {skuItem.profit < 0
                        ? 'Reduce discount depth in What-If Simulator so unit margin absorbs two-way courier costs.'
                        : 'Update product listing images/measurements and enable COD WhatsApp verification.'}
                    </p>
                  </div>
                </div>

                <button
                  onClick={() => setCurrentTab(skuItem.profit < 0 ? 'whatif' : 'actions')}
                  type="button"
                  className="w-full py-2 px-3 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-semibold transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <span>
                    {skuItem.profit < 0 ? 'Simulate Price Correction' : 'View in Action Center'}
                  </span>
                  <ArrowRight className="w-3.5 h-3.5 text-slate-500" />
                </button>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
