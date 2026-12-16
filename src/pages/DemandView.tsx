import React, { useState, useMemo, useEffect } from 'react';
import { useApp } from '../context/AppContext';
import { apiFetch } from '../lib/api';
import { TrendingUp, Sparkles, AlertTriangle, Loader2, RotateCcw } from 'lucide-react';
import { AiTextRenderer } from '../components/AiTextRenderer';
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
} from 'recharts';

export const DemandView: React.FC = () => {
  const { products, analytics, language, t, setCurrentTab, user } = useApp();

  const [aiBrief, setAiBrief] = useState<string | null>(null);
  const [aiError, setAiError] = useState<string | null>(null);
  const [aiLoading, setAiLoading] = useState(false);

  useEffect(() => {
    setAiBrief(null);
    setAiError(null);
  }, [user.email, language]);

  const surgeProducts = products.filter((p) => p.demandTrend === 'up');

  const demandForecastTimeline = useMemo(() => {
    const baseDailyVelocity = products.reduce((sum, p) => sum + (p.dailyVelocity || 0), 0);
    const fiveDayBaseline = Math.max(
      Math.round(baseDailyVelocity * 5),
      Math.round((analytics.totalOrders || 0) / 6)
    );

    if (fiveDayBaseline === 0) return [];

    const surgeFactor =
      products.length > 0 ? 1 + (surgeProducts.length / products.length) * 0.35 : 1.15;
    const multipliers = [1.0, 1.08, 1.18, 1.32, 1.42, 1.24];
    const histMultipliers = [0.92, 0.96, 1.0, 1.06, 1.1, 1.02];

    return [
      'Day 1-5',
      'Day 6-10',
      'Day 11-15',
      'Day 16-20',
      'Day 21-25',
      'Day 26-30',
    ].map((day, idx) => ({
      day,
      predicted: Math.round(fiveDayBaseline * multipliers[idx] * (surgeFactor / 1.15)),
      historical: Math.round(fiveDayBaseline * histMultipliers[idx]),
    }));
  }, [products, analytics.totalOrders, surgeProducts.length]);

  const projectedGrowthPct = useMemo(() => {
    if (demandForecastTimeline.length === 0) return 0;
    const totalPred = demandForecastTimeline.reduce((s, d) => s + d.predicted, 0);
    const totalHist = demandForecastTimeline.reduce((s, d) => s + d.historical, 0);
    return totalHist > 0 ? Math.round(((totalPred - totalHist) / totalHist) * 100) : 0;
  }, [demandForecastTimeline]);

  const handleGenerateBrief = async () => {
    setAiLoading(true);
    setAiError(null);
    try {
      const res = await apiFetch<{ brief: string }>('/api/ai/forecast', {
        method: 'POST',
        body: JSON.stringify({ language }),
      });
      setAiBrief(res.brief);
    } catch (err) {
      setAiError(err instanceof Error ? err.message : 'Failed to generate AI demand brief.');
    } finally {
      setAiLoading(false);
    }
  };

  return (
    <div className="space-y-6 pb-12 max-w-7xl mx-auto">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-2 border-b border-slate-200/80">
        <div>
          <h2 className="text-xl font-bold text-slate-900 tracking-tight">
            {t.demandView.title}
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">{t.demandView.subtitle}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs text-slate-600 font-medium tabular-nums">
            {surgeProducts.length} surging SKUs ·{' '}
            {projectedGrowthPct >= 0 ? `+${projectedGrowthPct}%` : `${projectedGrowthPct}%`} 30d
            outlook
          </span>
          <button
            type="button"
            onClick={handleGenerateBrief}
            disabled={aiLoading || products.length === 0}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#073F35] hover:bg-[#0B5145] disabled:opacity-60 text-white text-xs font-semibold transition-colors cursor-pointer"
          >
            {aiLoading ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin text-[#28B99B]" />
            ) : (
              <Sparkles className="w-3.5 h-3.5 text-[#28B99B]" />
            )}
            <span>{aiLoading ? 'Analyzing...' : 'AI Demand Brief'}</span>
          </button>
        </div>
      </div>

      {/* Live AI Forecast Error or Brief */}
      {aiError && (
        <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 text-rose-900 text-xs flex items-start justify-between gap-3">
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
            <div>
              <p className="font-semibold">AI Demand Brief Unavailable</p>
              <p className="text-rose-700 mt-0.5">{aiError}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleGenerateBrief}
            disabled={aiLoading || products.length === 0}
            className="px-2.5 py-1 bg-white border border-rose-200 text-rose-800 font-semibold hover:bg-rose-100/50 inline-flex items-center gap-1 shrink-0 cursor-pointer"
          >
            <RotateCcw className="w-3 h-3" />
            <span>Retry</span>
          </button>
        </div>
      )}

      {aiBrief && (
        <div className="p-4 rounded-xl bg-emerald-50/60 border border-emerald-200 text-slate-800 text-xs space-y-2">
          <div className="flex items-center gap-1.5 font-bold text-[#073F35]">
            <Sparkles className="w-3.5 h-3.5 text-[#28B99B]" />
            <span>Nirnaya 30-Day Demand &amp; Reorder Brief</span>
          </div>
          <AiTextRenderer text={aiBrief} />
        </div>
      )}

      {/* 30-Day Demand Forecast Chart */}
      <div className="bg-white p-5 rounded-xl border border-slate-200/90">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-4">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">
              {t.demandView.forecastNext30}
            </h3>
            <p className="text-xs text-slate-500">
              Projected orders computed from your live SKU sales velocities
            </p>
          </div>
          <div className="flex items-center gap-3 text-xs">
            <span className="flex items-center gap-1.5 font-medium text-slate-800">
              <span className="w-3 h-0.5 bg-[#073F35]" />
              Predicted Demand
            </span>
            <span className="flex items-center gap-1.5 text-slate-400">
              <span className="w-3 h-0.5 bg-slate-300" />
              Past Baseline
            </span>
          </div>
        </div>

        {demandForecastTimeline.length === 0 ? (
          <div className="h-52 flex flex-col items-center justify-center text-center text-xs text-slate-500 space-y-2">
            <TrendingUp className="w-7 h-7 text-slate-300" />
            <p>Add products or import sales orders to compute your 30-day demand curve.</p>
          </div>
        ) : (
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart
                data={demandForecastTimeline}
                margin={{ top: 5, right: 10, left: -10, bottom: 0 }}
              >
                <XAxis dataKey="day" tick={{ fontSize: 11, fill: '#64748B' }} stroke="#E2E8F0" />
                <YAxis tick={{ fontSize: 11, fill: '#64748B' }} stroke="#E2E8F0" />
                <Tooltip
                  formatter={(val: unknown) => [`${val} orders`, 'Demand Volume']}
                  contentStyle={{
                    backgroundColor: '#0F172A',
                    color: '#fff',
                    borderRadius: '0px',
                    fontSize: '12px',
                    border: 'none',
                  }}
                />
                <Line
                  type="monotone"
                  dataKey="predicted"
                  stroke="#073F35"
                  strokeWidth={2}
                  dot={{ r: 3, fill: '#073F35' }}
                />
                <Line
                  type="monotone"
                  dataKey="historical"
                  stroke="#94A3B8"
                  strokeWidth={1.5}
                  strokeDasharray="4 4"
                  dot={{ r: 2.5, fill: '#94A3B8' }}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        )}
      </div>

      {/* Product-Wise Demand Projections Table */}
      <div className="bg-white rounded-xl border border-slate-200/90 overflow-hidden">
        <div className="p-4 border-b border-slate-200 flex items-center justify-between">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">
              Product-Wise Forecast &amp; Reorder Priority
            </h3>
            <p className="text-xs text-slate-500">
              Anticipate stock requirements prior to demand spikes
            </p>
          </div>
          <button
            onClick={() => setCurrentTab('stock')}
            type="button"
            className="text-xs font-semibold text-[#073F35] hover:underline cursor-pointer"
          >
            Manage Warehouse Stock →
          </button>
        </div>

        {products.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-500">
            No SKUs found for this seller account yet.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-slate-500 font-semibold uppercase text-[10px] tracking-wider">
                  <th className="py-2.5 px-4">Product Name</th>
                  <th className="py-2.5 px-3">Current Stock</th>
                  <th className="py-2.5 px-3">Current Velocity</th>
                  <th className="py-2.5 px-3">30-Day Forecast</th>
                  <th className="py-2.5 px-3">Trend Status</th>
                  <th className="py-2.5 px-4 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-slate-700">
                {products.map((p) => {
                  const isSurge = p.demandTrend === 'up';
                  const isDown = p.demandTrend === 'down';
                  const baselineMonth = Math.max(p.monthlySales, Math.round(p.dailyVelocity * 30));
                  const projectedSales = Math.round(
                    baselineMonth * (isSurge ? 1.35 : isDown ? 0.85 : 1.0)
                  );
                  const stockDeficit = projectedSales - p.stockQuantity;

                  return (
                    <tr key={p.id} className="hover:bg-slate-50/70 transition-colors">
                      <td className="py-2.5 px-4">
                        <div className="font-semibold text-slate-900">
                          {language === 'hi'
                            ? p.nameHi
                            : language === 'kn'
                            ? p.nameKn
                            : p.name}
                        </div>
                        <span className="text-[10px] text-slate-400 font-mono">{p.sku}</span>
                      </td>
                      <td className="py-2.5 px-3 font-mono font-medium tabular-nums">
                        {p.stockQuantity} pcs ({p.daysOfStockLeft}d left)
                      </td>
                      <td className="py-2.5 px-3 text-slate-600 tabular-nums">
                        {p.dailyVelocity} pcs / day
                      </td>
                      <td className="py-2.5 px-3 font-mono font-bold text-slate-900 tabular-nums">
                        {projectedSales} pcs
                      </td>
                      <td className="py-2.5 px-3">
                        {isSurge ? (
                          <span className="font-semibold text-[#073F35]">+35% Demand Surge</span>
                        ) : isDown ? (
                          <span className="font-semibold text-amber-700">Slowing (-15%)</span>
                        ) : (
                          <span className="text-slate-500">Steady Demand</span>
                        )}
                      </td>
                      <td className="py-2.5 px-4 text-right">
                        {stockDeficit > 0 ? (
                          <button
                            onClick={() => setCurrentTab('stock')}
                            type="button"
                            className="px-2.5 py-1 bg-[#073F35] hover:bg-[#0B5145] text-white text-xs font-semibold rounded-md transition-colors cursor-pointer"
                          >
                            Reorder {stockDeficit} pcs
                          </button>
                        ) : (
                          <span className="text-xs text-slate-400">Stock Adequate</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
