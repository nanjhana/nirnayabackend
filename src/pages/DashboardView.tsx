import React, { useState } from 'react';
import { useApp } from '../context/AppContext';
import { DateRange, SalesChannel } from '../types';
import {
  TrendingUp,
  ArrowRight,
  Check,
  CheckSquare,
  Sparkles,
  Zap,
  Calendar,
  Filter,
  Globe,
  Shield,
} from 'lucide-react';
import {
  AreaChart,
  Area,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
} from 'recharts';
import { ApiError } from '../lib/api';

type OmnichannelTab = 'channel' | 'location' | 'customer' | 'product' | 'time';

export const DashboardView: React.FC = () => {
  const {
    products,
    orders,
    analytics,
    actionItems,
    toggleActionCompleted,
    updateProduct,
    setCurrentTab,
    dateRange,
    setDateRange,
    channel,
    setChannel,
    language,
    user,
    t,
    addToast,
    triggerConfetti,
  } = useApp();

  const [chartMetric, setChartMetric] = useState<'both' | 'sales' | 'profit'>('both');
  const [activeVector, setActiveVector] = useState<'stock' | 'discount' | 'rto'>('stock');
  const [omniTab, setOmniTab] = useState<OmnichannelTab>('channel');
  const [approvingPo, setApprovingPo] = useState(false);

  const lowStockProducts = products.filter((p) => p.stockQuantity <= p.reorderLevel);
  const topLowStock = [...lowStockProducts].sort((a, b) => a.daysOfStockLeft - b.daysOfStockLeft)[0];
  const lossMaker = [...products].sort((a, b) => a.profit - b.profit).find((p) => p.profit < 0);
  const pendingHighRiskOrders = orders.filter(
    (o) => o.riskLevel === 'high' && o.status === 'Pending Verification'
  );

  const urgentActions = actionItems.filter((i) => !i.completed && i.priority === 'urgent');

  const dailyAverage =
    analytics.dailyTrend.length > 0
      ? Math.round(
          analytics.dailyTrend.reduce((s, d) => s + d.sales, 0) / analytics.dailyTrend.length
        )
      : 0;
  const peakPoint =
    analytics.dailyTrend.length > 0
      ? [...analytics.dailyTrend].sort((a, b) => b.sales - a.sales)[0]
      : null;

  const activeOmniData = analytics.omnichannelDimensions?.[omniTab] || [];
  const privacySafeMode =
    user.privacySettings &&
    !user.privacySettings.behavioralTracking &&
    !user.privacySettings.locationPersonalization;

  const getGreeting = () => {
    if (language === 'hi') return `नमस्ते, ${user.name}`;
    if (language === 'kn') return `ನಮಸ್ಕಾರ, ${user.name}`;
    return `Hello, ${user.name}`;
  };

  const handleApproveQuickPO = async () => {
    if (!topLowStock) {
      setCurrentTab('stock');
      return;
    }
    setApprovingPo(true);
    const poQty = Math.max(25, topLowStock.reorderLevel * 2);
    try {
      await updateProduct(topLowStock.id, {
        stockQuantity: topLowStock.stockQuantity + poQty,
      });
      triggerConfetti();
      addToast(
        `Approved ₹${(poQty * topLowStock.costPrice).toLocaleString('en-IN')} Restock PO for ${topLowStock.name} (${poQty} pcs)`,
        'success'
      );
    } catch (err) {
      addToast(err instanceof ApiError ? err.message : 'Failed to approve PO.', 'error');
    } finally {
      setApprovingPo(false);
    }
  };

  return (
    <div className="space-y-6 pb-12 max-w-7xl mx-auto">
      {/* 1. Compact Header & Filter Row */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 pb-2 border-b border-slate-200/80">
        <div>
          <h2 className="text-xl font-bold text-slate-900 tracking-tight">{getGreeting()}</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            {user.businessName} · {t.greeting.todaySummary}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex bg-white p-0.5 border border-slate-200 text-xs">
            <span className="flex items-center px-2 text-slate-400">
              <Calendar className="w-3.5 h-3.5" />
            </span>
            {(
              [
                { id: 'today', label: 'Today' },
                { id: '7d', label: '7D' },
                { id: '30d', label: '30D' },
                { id: '90d', label: '3M' },
              ] as { id: DateRange; label: string }[]
            ).map((r) => (
              <button
                key={r.id}
                onClick={() => setDateRange(r.id)}
                className={`px-2.5 py-1 font-medium transition-colors cursor-pointer ${
                  dateRange === r.id
                    ? 'bg-[#073F35] text-white'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {r.label}
              </button>
            ))}
          </div>

          <div className="inline-flex bg-white p-0.5 border border-slate-200 text-xs">
            <span className="flex items-center px-2 text-slate-400">
              <Filter className="w-3.5 h-3.5" />
            </span>
            {(
              [
                { id: 'all', label: 'All' },
                { id: 'amazon', label: 'Amazon' },
                { id: 'flipkart', label: 'Flipkart' },
                { id: 'meesho', label: 'Meesho' },
              ] as { id: SalesChannel; label: string }[]
            ).map((c) => (
              <button
                key={c.id}
                onClick={() => setChannel(c.id)}
                className={`px-2.5 py-1 font-medium transition-colors cursor-pointer ${
                  channel === c.id
                    ? 'bg-[#073F35] text-white'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {c.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* 2. Clutter-Reduced High-Priority KPI Strip (4 focused cards per Grewal et al., 2017) */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div
          onClick={() => setCurrentTab('sales')}
          className="bg-white p-4 border border-slate-200/90 hover:border-slate-300 transition-colors cursor-pointer"
        >
          <span className="text-[11px] font-medium text-slate-500 block">{t.kpi.totalSales}</span>
          <div className="text-2xl font-bold text-slate-900 tracking-tight tabular-nums mt-1">
            ₹{analytics.totalSales.toLocaleString('en-IN')}
          </div>
          <div className="text-[11px] text-[#28B99B] font-semibold mt-1 flex items-center gap-1 tabular-nums">
            <TrendingUp className="w-3 h-3" />
            <span>
              {analytics.totalOrders.toLocaleString('en-IN')} orders · AOV ₹{analytics.avgOrderValue.toLocaleString('en-IN')}
            </span>
          </div>
        </div>

        <div
          onClick={() => setCurrentTab('profit')}
          className="bg-white p-4 border border-slate-200/90 hover:border-[#28B99B]/50 transition-colors cursor-pointer"
        >
          <span className="text-[11px] font-medium text-slate-500 block">{t.kpi.actualProfit}</span>
          <div
            className={`text-2xl font-bold tracking-tight tabular-nums mt-1 ${
              analytics.actualProfit >= 0 ? 'text-[#073F35]' : 'text-rose-700'
            }`}
          >
            {analytics.actualProfit >= 0
              ? `₹${analytics.actualProfit.toLocaleString('en-IN')}`
              : `-₹${Math.abs(analytics.actualProfit).toLocaleString('en-IN')}`}
          </div>
          <span className="text-[11px] text-[#073F35] font-semibold block mt-1 tabular-nums">
            {analytics.profitMargin}% net margin
          </span>
        </div>

        <div
          onClick={() => setCurrentTab('stock')}
          className="bg-white p-4 border border-slate-200/90 hover:border-[#F18D78]/50 transition-colors cursor-pointer"
        >
          <span className="text-[11px] font-medium text-slate-500 block">{t.kpi.lowStockItems}</span>
          <div className="text-2xl font-bold text-[#F18D78] tracking-tight tabular-nums mt-1">
            {lowStockProducts.length} SKUs
          </div>
          <span className="text-[11px] text-slate-500 font-medium block mt-1">
            {topLowStock ? `${topLowStock.daysOfStockLeft}d lowest cover` : 'Inventory healthy'}
          </span>
        </div>

        <div
          onClick={() => setCurrentTab('returns')}
          className="bg-white p-4 border border-slate-200/90 hover:border-slate-300 transition-colors cursor-pointer"
        >
          <span className="text-[11px] font-medium text-slate-500 block">Returns &amp; RTO Risk</span>
          <div className="text-2xl font-bold text-slate-900 tracking-tight tabular-nums mt-1">
            {analytics.returnRate}% / {analytics.rtoRate}%
          </div>
          <span className="text-[11px] text-[#F18D78] font-medium block mt-1 tabular-nums">
            {pendingHighRiskOrders.length} COD orders pending check
          </span>
        </div>
      </div>

      {/* 3. Trend Chart & Priority Alerts */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-8 bg-white p-5 border border-slate-200/90 flex flex-col justify-between">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">Revenue &amp; Profit Trend</h3>
              <p className="text-xs text-slate-500">Live performance computed from seller records</p>
            </div>

            <div className="flex items-center gap-1 bg-slate-100 p-0.5 text-xs">
              {(['both', 'sales', 'profit'] as const).map((m) => (
                <button
                  key={m}
                  onClick={() => setChartMetric(m)}
                  className={`px-2.5 py-1 font-medium capitalize transition-colors cursor-pointer ${
                    chartMetric === m ? 'bg-white text-slate-900 font-semibold' : 'text-slate-600'
                  }`}
                >
                  {m === 'sales' ? 'Revenue' : m}
                </button>
              ))}
            </div>
          </div>

          <div className="h-60 w-full">
            {analytics.dailyTrend.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart
                  data={analytics.dailyTrend}
                  margin={{ top: 5, right: 10, left: -10, bottom: 0 }}
                >
                  <defs>
                    <linearGradient id="chartRev" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#28B99B" stopOpacity={0.25} />
                      <stop offset="95%" stopColor="#28B99B" stopOpacity={0.0} />
                    </linearGradient>
                    <linearGradient id="chartProf" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#073F35" stopOpacity={0.25} />
                      <stop offset="95%" stopColor="#073F35" stopOpacity={0.0} />
                    </linearGradient>
                  </defs>
                  <XAxis dataKey="date" tick={{ fontSize: 11, fill: '#64748B' }} stroke="#E2E8F0" />
                  <YAxis tick={{ fontSize: 11, fill: '#64748B' }} stroke="#E2E8F0" />
                  <Tooltip
                    formatter={(val: unknown, name: unknown) => [
                      `₹${Number(val).toLocaleString('en-IN')}`,
                      name === 'sales' ? 'Revenue' : 'Net Profit',
                    ]}
                    contentStyle={{
                      backgroundColor: '#0F172A',
                      color: '#fff',
                      borderRadius: '0px',
                      fontSize: '12px',
                      border: 'none',
                    }}
                  />
                  {(chartMetric === 'both' || chartMetric === 'sales') && (
                    <Area
                      type="monotone"
                      dataKey="sales"
                      stroke="#28B99B"
                      strokeWidth={2}
                      fillOpacity={1}
                      fill="url(#chartRev)"
                    />
                  )}
                  {(chartMetric === 'both' || chartMetric === 'profit') && (
                    <Area
                      type="monotone"
                      dataKey="profit"
                      stroke="#073F35"
                      strokeWidth={2}
                      fillOpacity={1}
                      fill="url(#chartProf)"
                    />
                  )}
                </AreaChart>
              </ResponsiveContainer>
            ) : (
              <div className="h-full flex items-center justify-center text-xs text-slate-400">
                Add products or import orders CSV to view daily revenue and profit trends.
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-slate-100 text-xs text-slate-500">
            <span>
              Average:{' '}
              <strong className="text-slate-800 tabular-nums">
                ₹{dailyAverage.toLocaleString('en-IN')}
              </strong>
            </span>
            <span>
              Peak:{' '}
              <strong className="text-slate-800 tabular-nums">
                {peakPoint ? `₹${peakPoint.sales.toLocaleString('en-IN')} (${peakPoint.date})` : '—'}
              </strong>
            </span>
            <button
              type="button"
              onClick={() => setCurrentTab('settings')}
              className="inline-flex items-center gap-1 text-[11px] font-medium text-[#073F35] hover:underline cursor-pointer"
            >
              <Shield className="w-3 h-3 text-[#28B99B]" />
              <span>{privacySafeMode ? 'Privacy-Safe Mode' : 'Privacy Controls'}</span>
            </button>
          </div>
        </div>

        {/* Right: Priority AI Insights */}
        <div className="lg:col-span-4 bg-white p-5 border border-slate-200/90 flex flex-col justify-between space-y-4">
          <div>
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-900">
                <Sparkles className="w-4 h-4 text-[#28B99B]" />
                <span>Priority Signals</span>
              </div>
              <span className="text-[11px] font-medium text-[#F18D78]">
                {urgentActions.length} urgent
              </span>
            </div>

            <div className="space-y-3 pt-3">
              {lossMaker ? (
                <div className="p-3 bg-slate-50/80 border border-slate-100 space-y-1">
                  <div className="flex items-center justify-between text-xs gap-2">
                    <span className="font-semibold text-slate-900 truncate">{lossMaker.name}</span>
                    <span className="font-semibold text-[#F18D78] shrink-0 tabular-nums">
                      {lossMaker.profitMargin}% margin
                    </span>
                  </div>
                  <p className="text-xs text-slate-600 tabular-nums">
                    <del className="text-slate-400">₹{lossMaker.basePrice}</del> →{' '}
                    <strong className="text-slate-900">₹{lossMaker.sellingPrice}</strong> (
                    {lossMaker.discountPercent}% off)
                  </p>
                  <button
                    onClick={() => setCurrentTab('discounts')}
                    className="text-xs font-semibold text-[#073F35] hover:underline pt-1 inline-flex items-center gap-1 cursor-pointer"
                  >
                    Fix with RL pricing →
                  </button>
                </div>
              ) : (
                <div className="p-3 bg-slate-50/80 border border-slate-100 text-xs text-slate-600">
                  All active SKUs are currently margin-positive.
                </div>
              )}

              {topLowStock ? (
                <div className="p-3 bg-slate-50/80 border border-slate-100 space-y-1">
                  <div className="flex items-center justify-between text-xs gap-2">
                    <span className="font-semibold text-slate-900 truncate">{topLowStock.name}</span>
                    <span className="font-semibold text-[#073F35] shrink-0 tabular-nums">
                      {topLowStock.stockQuantity} left
                    </span>
                  </div>
                  <p className="text-xs text-slate-600">
                    {topLowStock.daysOfStockLeft} days cover at {topLowStock.dailyVelocity}/day
                  </p>
                  <button
                    onClick={() => setCurrentTab('demand')}
                    className="text-xs font-semibold text-[#073F35] hover:underline pt-1 inline-flex items-center gap-1 cursor-pointer"
                  >
                    View Hybrid Forecast →
                  </button>
                </div>
              ) : (
                <div className="p-3 bg-slate-50/80 border border-slate-100 text-xs text-slate-600">
                  No immediate stockout alerts in your warehouse.
                </div>
              )}
            </div>
          </div>

          <button
            onClick={() => setCurrentTab('products')}
            className="w-full py-2 px-3 text-xs font-semibold text-[#073F35] bg-[#F8F7F2] hover:bg-slate-100 border border-slate-200 transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <span>Open Product Recommendations</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* 4. 5-Dimension Omnichannel Analytics Explorer (Grewal et al., 2017 / Bradlow et al., 2017) */}
      <div className="bg-white p-5 border border-slate-200/90 space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 border-b border-slate-100 pb-3">
          <div>
            <div className="flex items-center gap-1.5 text-sm font-semibold text-slate-900">
              <Globe className="w-4 h-4 text-[#073F35]" />
              <span>Omnichannel Dimensions (5-Axis Breakdown)</span>
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              Track customer, product, location, time, and channel performance beyond a single store
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-1 bg-slate-100 p-0.5 text-xs">
            {(
              [
                { id: 'channel', label: 'Channel' },
                { id: 'location', label: 'Location' },
                { id: 'customer', label: 'Customer' },
                { id: 'product', label: 'Product' },
                { id: 'time', label: 'Time' },
              ] as { id: OmnichannelTab; label: string }[]
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setOmniTab(tab.id)}
                className={`px-2.5 py-1 font-medium transition-colors cursor-pointer ${
                  omniTab === tab.id ? 'bg-[#073F35] text-white font-semibold' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {activeOmniData.length === 0 ? (
          <p className="text-xs text-slate-400 py-8 text-center">
            No records available yet for this dimension.
          </p>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-center">
            <div className="lg:col-span-7 h-52 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={activeOmniData} margin={{ top: 5, right: 12, left: -10, bottom: 0 }}>
                  <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#64748B' }} stroke="#E2E8F0" />
                  <YAxis tick={{ fontSize: 11, fill: '#64748B' }} stroke="#E2E8F0" />
                  <Tooltip
                    formatter={(val: unknown) => [`₹${Number(val).toLocaleString('en-IN')}`, 'Revenue']}
                    contentStyle={{
                      backgroundColor: '#0F172A',
                      color: '#fff',
                      borderRadius: '0px',
                      fontSize: '12px',
                      border: 'none',
                    }}
                  />
                  <Bar dataKey="revenue" fill="#073F35" />
                </BarChart>
              </ResponsiveContainer>
            </div>

            <div className="lg:col-span-5 divide-y divide-slate-100 border border-slate-100 text-xs">
              {activeOmniData.map((row) => (
                <div key={row.label} className="px-3 py-2 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <span className="font-semibold text-slate-900 block truncate">{row.label}</span>
                    <span className="text-[10px] text-slate-400 tabular-nums">
                      {row.orders} orders · {row.returnRate}% ret
                    </span>
                  </div>
                  <div className="text-right tabular-nums shrink-0">
                    <span className="font-mono font-bold text-slate-900 block">
                      ₹{row.revenue.toLocaleString('en-IN')}
                    </span>
                    <span
                      className={`text-[10px] font-semibold ${
                        row.profitMargin >= 0 ? 'text-[#28B99B]' : 'text-[#F18D78]'
                      }`}
                    >
                      {row.profitMargin}% margin
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* 5. Active Threat Monitor & Action Center */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-7 bg-white p-5 border border-slate-200/90 space-y-4">
          <div className="flex items-center justify-between pb-2 border-b border-slate-100">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">Active Store Threat Monitor</h3>
              <p className="text-xs text-slate-500">Live operational vectors for {user.businessName}</p>
            </div>
            <button
              onClick={() => setCurrentTab('whatif')}
              className="text-xs font-semibold text-[#073F35] hover:text-[#0B5145] inline-flex items-center gap-1 cursor-pointer"
            >
              <Zap className="w-3 h-3 text-[#28B99B]" />
              <span>RL Simulator</span>
            </button>
          </div>

          <div className="grid grid-cols-3 gap-2">
            {[
              {
                id: 'stock' as const,
                title: 'Stock Risk',
                sub: topLowStock ? `${topLowStock.daysOfStockLeft}d Cover` : 'Healthy',
                alert: Boolean(topLowStock),
              },
              {
                id: 'discount' as const,
                title: 'Margin Risk',
                sub: lossMaker ? `${lossMaker.profitMargin}% Net` : 'None',
                alert: Boolean(lossMaker),
              },
              {
                id: 'rto' as const,
                title: 'COD Queue',
                sub: `${pendingHighRiskOrders.length} Pending`,
                alert: pendingHighRiskOrders.length > 0,
              },
            ].map((v) => (
              <button
                key={v.id}
                onClick={() => setActiveVector(v.id)}
                className={`p-2.5 border text-left transition-colors cursor-pointer ${
                  activeVector === v.id
                    ? 'border-[#073F35] bg-[#073F35]/5'
                    : 'border-slate-200 hover:border-slate-300 bg-white'
                }`}
              >
                <div className="flex items-center justify-between text-xs font-medium text-slate-700">
                  <span>{v.title}</span>
                  {v.alert && <span className="w-1.5 h-1.5 rounded-full bg-[#F18D78]" />}
                </div>
                <div className="text-xs font-bold text-slate-900 mt-0.5 tabular-nums">{v.sub}</div>
              </button>
            ))}
          </div>

          <div className="p-3.5 bg-slate-50 border border-slate-200/80 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            {activeVector === 'stock' && (
              <>
                <div>
                  <h4 className="text-xs font-semibold text-slate-900">
                    {topLowStock
                      ? `Stock Depletion: ${topLowStock.name}`
                      : 'All SKUs above reorder thresholds'}
                  </h4>
                  <p className="text-xs text-slate-600 mt-0.5">
                    {topLowStock
                      ? `${topLowStock.stockQuantity} pcs left in ${user.hubLocation}`
                      : 'Inventory cover is healthy across your product catalog.'}
                  </p>
                </div>
                <button
                  onClick={handleApproveQuickPO}
                  disabled={approvingPo}
                  className="px-3 py-1.5 bg-[#073F35] hover:bg-[#0B5145] text-white text-xs font-semibold transition-colors shrink-0 flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Check className="w-3.5 h-3.5" />
                  <span>
                    {topLowStock
                      ? approvingPo
                        ? 'Approving...'
                        : `Approve ${Math.max(25, topLowStock.reorderLevel * 2)} pcs PO`
                      : 'Open Stock View'}
                  </span>
                </button>
              </>
            )}

            {activeVector === 'discount' && (
              <>
                <div>
                  <h4 className="text-xs font-semibold text-slate-900">
                    {lossMaker
                      ? `Negative Margin: ${lossMaker.name}`
                      : 'No loss-making discounts detected'}
                  </h4>
                  <p className="text-xs text-slate-600 mt-0.5 tabular-nums">
                    {lossMaker
                      ? `MRP ₹${lossMaker.basePrice} → ₹${lossMaker.sellingPrice} yields -₹${Math.abs(lossMaker.profit).toLocaleString('en-IN')}/mo`
                      : 'All discounted SKUs maintain positive contribution margins.'}
                  </p>
                </div>
                <button
                  onClick={() => setCurrentTab('discounts')}
                  className="px-3 py-1.5 bg-[#073F35] hover:bg-[#0B5145] text-white text-xs font-semibold transition-colors shrink-0 cursor-pointer"
                >
                  Optimize Prices
                </button>
              </>
            )}

            {activeVector === 'rto' && (
              <>
                <div>
                  <h4 className="text-xs font-semibold text-slate-900">
                    COD Verification Queue ({pendingHighRiskOrders.length} orders)
                  </h4>
                  <p className="text-xs text-slate-600 mt-0.5">
                    {pendingHighRiskOrders.length > 0
                      ? 'High-risk COD shipments awaiting email confirmation.'
                      : 'No unverified high-risk COD orders in queue.'}
                  </p>
                </div>
                <button
                  onClick={() => setCurrentTab('returns')}
                  className="px-3 py-1.5 bg-[#073F35] hover:bg-[#0B5145] text-white text-xs font-semibold transition-colors shrink-0 cursor-pointer"
                >
                  Open Returns &amp; RTO
                </button>
              </>
            )}
          </div>
        </div>

        {/* Prioritized Action Center */}
        <div className="lg:col-span-5 bg-white p-5 border border-slate-200/90 flex flex-col justify-between space-y-3">
          <div>
            <div className="flex items-center justify-between pb-2 border-b border-slate-100">
              <h3 className="text-sm font-semibold text-slate-900">{t.actionCenter.title}</h3>
              <button
                onClick={() => setCurrentTab('actions')}
                className="text-xs font-semibold text-[#073F35] hover:underline cursor-pointer"
              >
                View all ({actionItems.length}) →
              </button>
            </div>

            <div className="space-y-2 pt-2">
              {actionItems.length === 0 ? (
                <p className="text-xs text-slate-400 py-6 text-center">
                  No pending actions. Add products or import CSV data to generate recommendations.
                </p>
              ) : (
                actionItems.slice(0, 3).map((item) => (
                  <div
                    key={item.id}
                    className={`p-2.5 border transition-colors flex items-start gap-2.5 ${
                      item.completed
                        ? 'bg-slate-50 border-slate-200 opacity-60'
                        : item.priority === 'urgent'
                        ? 'bg-white border-[#F18D78]/40'
                        : 'bg-white border-slate-200'
                    }`}
                  >
                    <button
                      onClick={() => toggleActionCompleted(item.id)}
                      className={`w-4 h-4 border mt-0.5 flex items-center justify-center transition-colors shrink-0 cursor-pointer ${
                        item.completed
                          ? 'bg-[#073F35] border-[#073F35] text-white'
                          : 'border-slate-300 hover:border-slate-500'
                      }`}
                    >
                      {item.completed && <CheckSquare className="w-3.5 h-3.5" />}
                    </button>

                    <div className="min-w-0 flex-1">
                      <p
                        className={`text-xs font-medium text-slate-900 line-clamp-1 ${
                          item.completed ? 'line-through text-slate-400' : ''
                        }`}
                      >
                        {language === 'hi' ? item.titleHi : language === 'kn' ? item.titleKn : item.title}
                      </p>
                      <div className="flex items-center justify-between text-[11px] text-slate-500 mt-0.5">
                        <span className="font-mono text-[10px]">{item.relatedSku}</span>
                        <span className="font-semibold text-[#073F35]">
                          {language === 'hi'
                            ? item.expectedBenefitHi
                            : language === 'kn'
                            ? item.expectedBenefitKn
                            : item.expectedBenefit}
                        </span>
                      </div>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>

          <button
            onClick={() => setCurrentTab('actions')}
            className="w-full py-2 text-xs font-semibold text-slate-700 bg-slate-50 hover:bg-slate-100 border border-slate-200 transition-colors cursor-pointer"
          >
            Open Full Action Center
          </button>
        </div>
      </div>
    </div>
  );
};
