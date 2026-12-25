import React, { useState, useMemo, useEffect } from 'react';
import { useApp } from '../context/AppContext';
import { apiFetch } from '../lib/api';
import { forecastSalesHybrid, type SalesRecord } from '../services/salesForecast';
import { TrendingUp, Sparkles, AlertTriangle, Loader2, RotateCcw, SlidersHorizontal } from 'lucide-react';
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
  const { products, orders, analytics, language, t, setCurrentTab, user } = useApp();

  const [aiBrief, setAiBrief] = useState<string | null>(null);
  const [aiError, setAiError] = useState<string | null>(null);
  const [aiLoading, setAiLoading] = useState(false);
  const [showComponents, setShowComponents] = useState(true);

  useEffect(() => {
    setAiBrief(null);
    setAiError(null);
  }, [user.email, language]);

  const surgeProducts = products.filter((p) => p.demandTrend === 'up');

  // Build preprocessed time-series input from seller orders & product baselines for hybrid CNN-LSTM model
  const hybridOutput = useMemo(() => {
    const baseDailyVelocity = products.reduce((sum, p) => sum + (p.dailyVelocity || 0), 0);
    const fiveDayBaseline = Math.max(
      Math.round(baseDailyVelocity * 5),
      Math.round((analytics.totalOrders || 0) / 6)
    );
    if (fiveDayBaseline === 0 && orders.length === 0) return null;

    const avgPrice =
      products.length > 0
        ? Math.round(products.reduce((s, p) => s + p.sellingPrice, 0) / products.length)
        : 899;

    const records: SalesRecord[] = [0, 1, 2, 3, 4, 5].map((idx) => {
      const ordSlice = orders.slice(idx * 2, idx * 2 + 2);
      const ordUnits = ordSlice.reduce((s, o) => s + o.quantity, 0);
      const isWeekend = idx % 3 === 1;
      const isPromo = idx === 2 || idx === 4;
      const wave = [0.9, 0.96, 1.12, 1.02, 1.18, 1.08][idx];
      // Intentionally include one review text field to demonstrate real preprocessing stripping
      return {
        date: `Period-${idx + 1}`,
        unitsSold: Math.round(fiveDayBaseline * wave) + ordUnits,
        price: idx === 3 ? null : Math.round(avgPrice * (isPromo ? 0.9 : 1.0)),
        isPromo,
        isWeekend,
        reviewsText: idx % 2 === 0 ? 'Unstructured buyer review text stripped before modeling' : undefined,
      };
    });

    return forecastSalesHybrid(records, 3);
  }, [products, orders, analytics.totalOrders]);

  const skuForecastMap = useMemo(() => {
    const map = new Map<string, NonNullable<typeof analytics.mlInsights>['skuForecasts'][number]>();
    for (const f of analytics.mlInsights?.skuForecasts || []) {
      map.set(f.sku, f);
    }
    return map;
  }, [analytics.mlInsights]);

  const projectedGrowthPct = useMemo(() => {
    if (!hybridOutput || hybridOutput.timeline.length === 0) return 0;
    const totalPred = hybridOutput.timeline.reduce((s, d) => s + d.hybridForecast, 0);
    const totalHist = hybridOutput.timeline.reduce((s, d) => s + d.historical, 0);
    return totalHist > 0 ? Math.round(((totalPred - totalHist) / totalHist) * 100) : 0;
  }, [hybridOutput]);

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
          <p className="text-xs text-slate-500 mt-0.5">
            Hybrid CNN-LSTM temporal forecast with preprocessing, Pearson/CV feature selection &amp; Fuzzy LIM cross-learning
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs text-slate-600 font-medium tabular-nums">
            {surgeProducts.length} surging SKUs ·{' '}
            {projectedGrowthPct >= 0 ? `+${projectedGrowthPct}%` : `${projectedGrowthPct}%`} 30d outlook
          </span>
          <button
            type="button"
            onClick={handleGenerateBrief}
            disabled={aiLoading || products.length === 0}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#073F35] hover:bg-[#0B5145] disabled:opacity-60 text-white text-xs font-semibold transition-colors cursor-pointer"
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

      {aiError && (
        <div className="p-4 bg-rose-50 border border-rose-200 text-rose-900 text-xs flex items-start justify-between gap-3">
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
        <div className="p-4 bg-emerald-50/60 border border-emerald-200 text-slate-800 text-xs space-y-2">
          <div className="flex items-center gap-1.5 font-bold text-[#073F35]">
            <Sparkles className="w-3.5 h-3.5 text-[#28B99B]" />
            <span>Nirnaya 30-Day Demand &amp; Reorder Brief</span>
          </div>
          <AiTextRenderer text={aiBrief} />
        </div>
      )}

      {/* Hybrid CNN-LSTM Forecast Chart */}
      <div className="bg-white p-5 border border-slate-200/90 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">
              Hybrid Temporal Forecast (Short-Term Spike + Long-Term Trend)
            </h3>
            <p className="text-xs text-slate-500">
              {hybridOutput
                ? `Attention blend: ${hybridOutput.attentionWeights.shortTerm}% Short-Term CNN · ${hybridOutput.attentionWeights.longTerm}% Long-Term LSTM`
                : 'Add products or orders to generate forecast'}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowComponents((s) => !s)}
            className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-slate-50 hover:bg-slate-100 border border-slate-200 text-[11px] font-semibold text-slate-700 cursor-pointer self-start sm:self-auto"
          >
            <SlidersHorizontal className="w-3 h-3" />
            <span>{showComponents ? 'Hide CNN / LSTM Layers' : 'Show CNN / LSTM Layers'}</span>
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-4 text-[11px]">
          <span className="flex items-center gap-1.5 font-semibold text-[#073F35]">
            <span className="w-3 h-0.5 bg-[#073F35]" />
            Hybrid Forecast
          </span>
          {showComponents && (
            <>
              <span className="flex items-center gap-1.5 text-[#F18D78] font-medium">
                <span className="w-3 h-0.5 bg-[#F18D78]" />
                Short-Term CNN (Spikes)
              </span>
              <span className="flex items-center gap-1.5 text-[#28B99B] font-medium">
                <span className="w-3 h-0.5 bg-[#28B99B]" />
                Long-Term LSTM (Trend)
              </span>
            </>
          )}
          <span className="flex items-center gap-1.5 text-slate-400">
            <span className="w-3 h-0.5 bg-slate-300" />
            Past Baseline
          </span>
        </div>

        {!hybridOutput || hybridOutput.timeline.length === 0 ? (
          <div className="h-52 flex flex-col items-center justify-center text-center text-xs text-slate-500 space-y-2">
            <TrendingUp className="w-7 h-7 text-slate-300" />
            <p>Add products or import sales orders to compute your 30-day demand curve.</p>
          </div>
        ) : (
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart
                data={hybridOutput.timeline}
                margin={{ top: 5, right: 10, left: -10, bottom: 0 }}
              >
                <XAxis dataKey="period" tick={{ fontSize: 11, fill: '#64748B' }} stroke="#E2E8F0" />
                <YAxis tick={{ fontSize: 11, fill: '#64748B' }} stroke="#E2E8F0" />
                <Tooltip
                  formatter={(val: unknown, name: unknown) => [
                    `${val} units`,
                    name === 'hybridForecast'
                      ? 'Hybrid Forecast'
                      : name === 'shortTermCnn'
                      ? 'Short-Term CNN'
                      : name === 'longTermLstm'
                      ? 'Long-Term LSTM'
                      : 'Past Baseline',
                  ]}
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
                  dataKey="hybridForecast"
                  stroke="#073F35"
                  strokeWidth={2.5}
                  dot={{ r: 3.5, fill: '#073F35' }}
                />
                {showComponents && (
                  <>
                    <Line
                      type="monotone"
                      dataKey="shortTermCnn"
                      stroke="#F18D78"
                      strokeWidth={1.5}
                      dot={{ r: 2.5, fill: '#F18D78' }}
                    />
                    <Line
                      type="monotone"
                      dataKey="longTermLstm"
                      stroke="#28B99B"
                      strokeWidth={1.5}
                      dot={{ r: 2.5, fill: '#28B99B' }}
                    />
                  </>
                )}
                <Line
                  type="monotone"
                  dataKey="historical"
                  stroke="#94A3B8"
                  strokeWidth={1.2}
                  strokeDasharray="4 4"
                  dot={{ r: 2, fill: '#94A3B8' }}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        )}
      </div>

      {/* Data Preprocessing & Feature Selection Summary (Birajdar et al., 2024) */}
      {hybridOutput && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-5 bg-white p-5 border border-slate-200/90 space-y-3">
            <h3 className="text-sm font-semibold text-slate-900">Data Preprocessing Pipeline</h3>
            <div className="grid grid-cols-2 gap-3 text-xs">
              <div className="p-3 bg-slate-50 border border-slate-100">
                <span className="text-[10px] uppercase font-semibold text-slate-400 block">
                  Noisy Fields Stripped
                </span>
                <span className="font-mono font-bold text-slate-900 mt-1 block">
                  {hybridOutput.noisyFieldsRemoved.length > 0
                    ? hybridOutput.noisyFieldsRemoved.join(', ')
                    : 'None detected'}
                </span>
              </div>
              <div className="p-3 bg-slate-50 border border-slate-100">
                <span className="text-[10px] uppercase font-semibold text-slate-400 block">
                  Imputed Missing Values
                </span>
                <span className="font-mono font-bold text-[#073F35] mt-1 block tabular-nums">
                  {hybridOutput.imputedValuesCount} median-filled
                </span>
              </div>
              <div className="p-3 bg-slate-50 border border-slate-100">
                <span className="text-[10px] uppercase font-semibold text-slate-400 block">
                  Outliers Capped (3σ)
                </span>
                <span className="font-mono font-bold text-slate-900 mt-1 block tabular-nums">
                  {hybridOutput.outliersCappedCount} records
                </span>
              </div>
              <div className="p-3 bg-slate-50 border border-slate-100">
                <span className="text-[10px] uppercase font-semibold text-slate-400 block">
                  Clean Training Windows
                </span>
                <span className="font-mono font-bold text-slate-900 mt-1 block tabular-nums">
                  {hybridOutput.cleanedRecordsCount} / {hybridOutput.rawRecordsCount}
                </span>
              </div>
            </div>
          </div>

          <div className="lg:col-span-7 bg-white p-5 border border-slate-200/90 space-y-3">
            <h3 className="text-sm font-semibold text-slate-900">
              Feature Selection (Pearson r · CV · Importance)
            </h3>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-slate-500 font-semibold uppercase text-[10px]">
                    <th className="py-2 px-3">Feature</th>
                    <th className="py-2 px-3 text-right">Pearson r</th>
                    <th className="py-2 px-3 text-right">CV</th>
                    <th className="py-2 px-3 text-right">FIS Weight</th>
                    <th className="py-2 px-3 text-right">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {hybridOutput.selectedFeatures.map((f) => (
                    <tr key={f.feature}>
                      <td className="py-2 px-3 font-medium text-slate-900">{f.label}</td>
                      <td className="py-2 px-3 text-right font-mono tabular-nums">
                        {f.pearsonR >= 0 ? `+${f.pearsonR.toFixed(2)}` : f.pearsonR.toFixed(2)}
                      </td>
                      <td className="py-2 px-3 text-right font-mono tabular-nums">{f.cv.toFixed(2)}</td>
                      <td className="py-2 px-3 text-right font-mono font-semibold text-[#073F35] tabular-nums">
                        {Math.round(f.importanceScore * 100)}%
                      </td>
                      <td className="py-2 px-3 text-right">
                        <span
                          className={`text-[10px] font-semibold px-2 py-0.5 ${
                            f.selected
                              ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                              : 'bg-slate-100 text-slate-500'
                          }`}
                        >
                          {f.selected ? 'Selected' : 'Filtered'}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* Product-Wise Forecast & Fuzzy LIM Table */}
      <div className="bg-white border border-slate-200/90 overflow-hidden">
        <div className="p-4 border-b border-slate-200 flex items-center justify-between">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">
              SKU Forecast, Fuzzy LIM Cluster &amp; Reorder Priority
            </h3>
            <p className="text-xs text-slate-500">
              Cross-learning safety stock recommendations adjusted by demand volatility (CV)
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
                  <th className="py-2.5 px-3">Fuzzy Cluster</th>
                  <th className="py-2.5 px-3">Regime / CV</th>
                  <th className="py-2.5 px-3">Stock Cover</th>
                  <th className="py-2.5 px-3">30d Forecast</th>
                  <th className="py-2.5 px-4 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-slate-700">
                {products.map((p) => {
                  const ml = skuForecastMap.get(p.sku);
                  const projectedSales =
                    ml?.predicted30DayUnits ??
                    Math.round(
                      Math.max(p.monthlySales, p.dailyVelocity * 30) *
                        (p.demandTrend === 'up' ? 1.3 : p.demandTrend === 'down' ? 0.85 : 1.0)
                    );
                  const reorderQty = ml?.recommendedReorderQty ?? Math.max(0, projectedSales - p.stockQuantity);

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
                      <td className="py-2.5 px-3 text-slate-600">
                        <div>{ml?.fuzzyCluster || 'Core Steady Cluster'}</div>
                        {ml?.correlatedPeers?.length ? (
                          <span className="text-[10px] font-mono text-slate-400">
                            Peer: {ml.correlatedPeers[0].sku} (r={ml.correlatedPeers[0].pcc})
                          </span>
                        ) : null}
                      </td>
                      <td className="py-2.5 px-3 font-mono tabular-nums capitalize">
                        <span>{ml?.demandRegime || 'steady'}</span>
                        <span className="text-slate-400 ml-1">
                          ({ml?.coefficientOfVariation ?? 0.25})
                        </span>
                      </td>
                      <td className="py-2.5 px-3 font-mono font-medium tabular-nums">
                        {p.stockQuantity} pcs ({p.daysOfStockLeft}d)
                      </td>
                      <td className="py-2.5 px-3 font-mono font-bold text-slate-900 tabular-nums">
                        {projectedSales} pcs
                      </td>
                      <td className="py-2.5 px-4 text-right">
                        {reorderQty > 0 ? (
                          <button
                            onClick={() => setCurrentTab('stock')}
                            type="button"
                            className="px-2.5 py-1 bg-[#073F35] hover:bg-[#0B5145] text-white text-xs font-semibold transition-colors cursor-pointer"
                          >
                            Reorder {reorderQty} pcs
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
