import React, { useState } from 'react';
import { useApp } from '../context/AppContext';
import { TrendingUp, Plus, Trash2, X } from 'lucide-react';
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
} from 'recharts';
import { ApiError } from '../lib/api';

export const SalesView: React.FC = () => {
  const {
    products,
    orders,
    analytics,
    createOrder,
    deleteOrder,
    language,
    t,
    addToast,
  } = useApp();

  const [showOrderModal, setShowOrderModal] = useState(false);
  const [customerName, setCustomerName] = useState('');
  const [city, setCity] = useState('');
  const [pincode, setPincode] = useState('411001');
  const [sku, setSku] = useState('');
  const [quantity, setQuantity] = useState('1');
  const [paymentMethod, setPaymentMethod] = useState<'PREPAID' | 'COD'>('PREPAID');
  const [channel, setChannel] = useState<'amazon' | 'flipkart' | 'meesho' | 'direct'>('amazon');
  const [saving, setSaving] = useState(false);

  const sortedBySales = [...products].sort((a, b) => b.monthlySales - a.monthlySales);
  const bestSellers = sortedBySales.slice(0, 4);
  const slowSellers = [...products].sort((a, b) => a.monthlySales - b.monthlySales).slice(0, 4);

  const dailyAvgOrders = analytics.totalOrders > 0 ? (analytics.totalOrders / 30).toFixed(1) : '0.0';
  const avgBasketUnits =
    analytics.totalOrders > 0 ? (analytics.totalUnits / analytics.totalOrders).toFixed(1) : '0.0';

  const handleCreateOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    const chosenSku = sku || products[0]?.sku;
    if (!customerName.trim() || !chosenSku) {
      addToast('Customer name and product SKU are required.', 'warning');
      return;
    }
    setSaving(true);
    try {
      const created = await createOrder({
        customerName: customerName.trim(),
        city: city.trim() || 'Pune',
        pincode: pincode.trim() || '411001',
        sku: chosenSku,
        quantity: Math.max(1, parseInt(quantity, 10) || 1),
        paymentMethod,
        channel,
      });
      addToast(`Order ${created.orderId} recorded (₹${created.amount})`, 'success');
      setShowOrderModal(false);
      setCustomerName('');
      setCity('');
      setQuantity('1');
    } catch (err) {
      addToast(err instanceof ApiError ? err.message : 'Failed to create order.', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6 pb-12 max-w-7xl mx-auto">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2 border-b border-slate-200/80">
        <div>
          <h2 className="text-xl font-bold text-slate-900 tracking-tight">{t.salesView.title}</h2>
          <p className="text-xs text-slate-500 mt-0.5">{t.salesView.subtitle}</p>
        </div>
        <button
          type="button"
          onClick={() => {
            if (!sku && products[0]) setSku(products[0].sku);
            setShowOrderModal(true);
          }}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#073F35] hover:bg-[#0B5145] text-white text-xs font-semibold cursor-pointer self-start sm:self-auto"
        >
          <Plus className="w-3.5 h-3.5 text-[#28B99B]" />
          <span>Add Order</span>
        </button>
      </div>

      {/* 3 Computed Summary Stats */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-white p-5 rounded-xl border border-slate-200/90">
          <span className="text-xs font-medium text-slate-500">{t.kpi.totalSales}</span>
          <div className="text-2xl font-bold text-slate-900 tabular-nums mt-1">
            ₹{analytics.totalSales.toLocaleString('en-IN')}
          </div>
          <span className="text-xs text-[#28B99B] font-semibold flex items-center gap-1 mt-1">
            <TrendingUp className="w-3.5 h-3.5" />
            <span>Computed from {products.length} SKUs & {orders.length} logged orders</span>
          </span>
        </div>

        <div className="bg-white p-5 rounded-xl border border-slate-200/90">
          <span className="text-xs font-medium text-slate-500">{t.kpi.totalOrders}</span>
          <div className="text-2xl font-bold text-slate-900 tabular-nums mt-1">
            {analytics.totalOrders.toLocaleString('en-IN')}
          </div>
          <span className="text-xs text-slate-400 mt-1 block">{dailyAvgOrders} orders / day average</span>
        </div>

        <div className="bg-white p-5 rounded-xl border border-slate-200/90">
          <span className="text-xs font-medium text-slate-500">{t.kpi.avgOrderValue}</span>
          <div className="text-2xl font-bold text-[#073F35] tabular-nums mt-1">
            ₹{analytics.avgOrderValue.toLocaleString('en-IN')}
          </div>
          <span className="text-xs text-slate-400 mt-1 block">Average basket {avgBasketUnits} units</span>
        </div>
      </div>

      {/* Live Sales Trend Chart */}
      <div className="bg-white p-5 rounded-xl border border-slate-200/90">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">{t.salesView.salesTrends}</h3>
            <p className="text-xs text-slate-500">Revenue aggregated from your seller records</p>
          </div>
        </div>

        <div className="h-64 w-full">
          {analytics.dailyTrend.length > 0 ? (
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart
                data={analytics.dailyTrend}
                margin={{ top: 5, right: 10, left: -10, bottom: 0 }}
              >
                <defs>
                  <linearGradient id="salesGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#073F35" stopOpacity={0.2} />
                    <stop offset="95%" stopColor="#073F35" stopOpacity={0.0} />
                  </linearGradient>
                </defs>
                <XAxis dataKey="date" tick={{ fontSize: 11, fill: '#64748B' }} stroke="#E2E8F0" />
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
                <Area
                  type="monotone"
                  dataKey="sales"
                  stroke="#073F35"
                  strokeWidth={2}
                  fillOpacity={1}
                  fill="url(#salesGrad)"
                />
              </AreaChart>
            </ResponsiveContainer>
          ) : (
            <div className="h-full flex items-center justify-center text-xs text-slate-400">
              No sales data recorded yet. Add products or import orders CSV to populate trends.
            </div>
          )}
        </div>
      </div>

      {/* Best Sellers vs Slow Moving Products */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        <div className="bg-white p-5 rounded-xl border border-slate-200/90 space-y-3">
          <div className="flex items-center justify-between pb-2 border-b border-slate-100">
            <h3 className="text-sm font-semibold text-slate-900">{t.salesView.bestSellers}</h3>
            <span className="text-xs text-slate-400">By monthly volume</span>
          </div>

          {bestSellers.length === 0 ? (
            <p className="text-xs text-slate-400 py-4 text-center">No products in catalog yet.</p>
          ) : (
            <div className="divide-y divide-slate-100">
              {bestSellers.map((item, idx) => (
                <div key={item.id} className="py-2.5 flex items-center justify-between">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="text-xs font-mono text-slate-400 w-4">{idx + 1}</span>
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-slate-900 truncate">
                        {language === 'hi' ? item.nameHi : language === 'kn' ? item.nameKn : item.name}
                      </p>
                      <span className="text-[10px] text-slate-400 font-mono">{item.sku}</span>
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <span className="text-xs font-bold text-slate-900 tabular-nums">
                      {item.monthlySales} units
                    </span>
                    <span className="text-[10px] text-[#073F35] font-semibold block tabular-nums">
                      ₹{item.revenue.toLocaleString('en-IN')}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="bg-white p-5 rounded-xl border border-slate-200/90 space-y-3">
          <div className="flex items-center justify-between pb-2 border-b border-slate-100">
            <h3 className="text-sm font-semibold text-slate-900">{t.salesView.slowSellers}</h3>
            <span className="text-xs text-slate-400">Low velocity items</span>
          </div>

          {slowSellers.length === 0 ? (
            <p className="text-xs text-slate-400 py-4 text-center">No products in catalog yet.</p>
          ) : (
            <div className="divide-y divide-slate-100">
              {slowSellers.map((item) => (
                <div key={item.id} className="py-2.5 flex items-center justify-between">
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-slate-900 truncate">
                      {language === 'hi' ? item.nameHi : language === 'kn' ? item.nameKn : item.name}
                    </p>
                    <span className="text-[10px] text-slate-400 font-mono">
                      {item.stockQuantity} in stock · {item.daysOfStockLeft}d left
                    </span>
                  </div>
                  <div className="text-right shrink-0">
                    <span className="text-xs font-medium text-[#F18D78] tabular-nums">
                      {item.monthlySales} sold
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Logged Orders Table */}
      <div className="bg-white rounded-xl border border-slate-200/90 overflow-hidden">
        <div className="p-4 border-b border-slate-100 flex items-center justify-between">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">Recent Order Ledger</h3>
            <p className="text-xs text-slate-500">Live orders stored for your seller account</p>
          </div>
          <span className="text-xs font-mono text-slate-500">{orders.length} orders</span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-slate-500 font-semibold text-[11px]">
                <th className="py-2.5 px-4">Order ID</th>
                <th className="py-2.5 px-3">Date</th>
                <th className="py-2.5 px-3">Customer</th>
                <th className="py-2.5 px-3">SKU</th>
                <th className="py-2.5 px-3">Channel</th>
                <th className="py-2.5 px-3 text-right">Amount</th>
                <th className="py-2.5 px-3">Status</th>
                <th className="py-2.5 px-4 text-right">Remove</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-slate-700">
              {orders.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-8 text-center text-slate-400">
                    No individual orders logged yet. Click "Add Order" to create one.
                  </td>
                </tr>
              ) : (
                orders.slice(0, 12).map((o) => (
                  <tr key={o.id} className="hover:bg-slate-50/70">
                    <td className="py-2.5 px-4 font-mono font-semibold text-slate-900">
                      {o.orderId}
                    </td>
                    <td className="py-2.5 px-3 font-mono text-slate-500">{o.date}</td>
                    <td className="py-2.5 px-3">{o.customerName}</td>
                    <td className="py-2.5 px-3 font-mono text-slate-600">{o.sku}</td>
                    <td className="py-2.5 px-3 capitalize">{o.channel}</td>
                    <td className="py-2.5 px-3 text-right font-mono font-semibold tabular-nums">
                      ₹{o.amount.toLocaleString('en-IN')}
                    </td>
                    <td className="py-2.5 px-3 text-slate-600">{o.status}</td>
                    <td className="py-2.5 px-4 text-right">
                      <button
                        type="button"
                        onClick={() =>
                          deleteOrder(o.orderId)
                            .then(() => addToast(`Deleted ${o.orderId}`, 'info'))
                            .catch((err) =>
                              addToast(err instanceof ApiError ? err.message : 'Delete failed', 'error')
                            )
                        }
                        className="p-1 text-slate-400 hover:text-rose-600 cursor-pointer"
                        aria-label={`Delete ${o.orderId}`}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add Order Modal */}
      {showOrderModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-xs">
          <div className="bg-white rounded-xl max-w-md w-full p-5 shadow-xl border border-slate-200 space-y-4 text-slate-900">
            <div className="flex items-center justify-between pb-2 border-b border-slate-100">
              <h3 className="text-sm font-bold">Record New Order</h3>
              <button
                type="button"
                onClick={() => setShowOrderModal(false)}
                className="p-1 text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleCreateOrder} className="space-y-3 text-xs">
              <div>
                <label className="block font-medium text-slate-700 mb-1">Product SKU</label>
                {products.length > 0 ? (
                  <select
                    value={sku || products[0].sku}
                    onChange={(e) => setSku(e.target.value)}
                    className="w-full px-3 py-1.5 rounded-lg border border-slate-200 bg-white"
                  >
                    {products.map((p) => (
                      <option key={p.id} value={p.sku}>
                        {p.sku} — {p.name} (₹{p.sellingPrice})
                      </option>
                    ))}
                  </select>
                ) : (
                  <input
                    type="text"
                    required
                    value={sku}
                    onChange={(e) => setSku(e.target.value)}
                    placeholder="SKU-001"
                    className="w-full px-3 py-1.5 rounded-lg border border-slate-200"
                  />
                )}
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Customer</label>
                  <input
                    type="text"
                    required
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                    placeholder="Asha Kulkarni"
                    className="w-full px-3 py-1.5 rounded-lg border border-slate-200"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Quantity</label>
                  <input
                    type="number"
                    min={1}
                    value={quantity}
                    onChange={(e) => setQuantity(e.target.value)}
                    className="w-full px-3 py-1.5 rounded-lg border border-slate-200 font-mono"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-slate-700 mb-1">City</label>
                  <input
                    type="text"
                    required
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    placeholder="Pune"
                    className="w-full px-3 py-1.5 rounded-lg border border-slate-200"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Pincode</label>
                  <input
                    type="text"
                    required
                    value={pincode}
                    onChange={(e) => setPincode(e.target.value)}
                    className="w-full px-3 py-1.5 rounded-lg border border-slate-200 font-mono"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Channel</label>
                  <select
                    value={channel}
                    onChange={(e) => setChannel(e.target.value as typeof channel)}
                    className="w-full px-3 py-1.5 rounded-lg border border-slate-200 bg-white"
                  >
                    <option value="amazon">Amazon</option>
                    <option value="flipkart">Flipkart</option>
                    <option value="meesho">Meesho</option>
                    <option value="direct">Direct</option>
                  </select>
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Payment</label>
                  <select
                    value={paymentMethod}
                    onChange={(e) => setPaymentMethod(e.target.value as 'COD' | 'PREPAID')}
                    className="w-full px-3 py-1.5 rounded-lg border border-slate-200 bg-white"
                  >
                    <option value="PREPAID">PREPAID</option>
                    <option value="COD">COD</option>
                  </select>
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setShowOrderModal(false)}
                  className="px-3 py-1.5 rounded-lg text-slate-600 hover:bg-slate-100 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-1.5 rounded-lg bg-[#073F35] text-white font-semibold cursor-pointer"
                >
                  {saving ? 'Saving...' : 'Save Order'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
