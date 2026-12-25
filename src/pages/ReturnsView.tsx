import React, { useState, useMemo } from 'react';
import { useApp } from '../context/AppContext';
import { OrderStatus } from '../types';
import {
  ShieldAlert,
  CheckCircle2,
  Mail,
  Search,
  MapPin,
  Plus,
  Trash2,
  X,
  Lock,
  Send,
} from 'lucide-react';
import { ApiError, sendOrderConfirmationEmail } from '../lib/api';
import type { OrderRecord } from '../types';

const ORDER_STATUSES: OrderStatus[] = [
  'Pending Verification',
  'Verified via Email',
  'Ready to Pack',
  'Dispatched',
  'Delivered',
  'Returned',
  'RTO',
];

export const ReturnsView: React.FC = () => {
  const {
    isAuthenticated,
    setShowAuthModal,
    setAuthModalMode,
    orders,
    products,
    analytics,
    createOrder,
    updateOrderStatus,
    deleteOrder,
    refreshSellerData,
    user,
    language,
    t,
    addToast,
    triggerConfetti,
  } = useApp();

  const [filterRisk, setFilterRisk] = useState<'all' | 'high' | 'medium' | 'low'>('all');
  const [filterPayment, setFilterPayment] = useState<'all' | 'COD' | 'PREPAID'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [showCreateModal, setShowCreateModal] = useState(false);

  // Create order form state
  const [customerName, setCustomerName] = useState('');
  const [city, setCity] = useState('');
  const [pincode, setPincode] = useState('');
  const [selectedSku, setSelectedSku] = useState(products[0]?.sku || '');
  const [quantity, setQuantity] = useState('1');
  const [paymentMethod, setPaymentMethod] = useState<'COD' | 'PREPAID'>('COD');
  const [channel, setChannel] = useState<'amazon' | 'flipkart' | 'meesho' | 'direct'>('amazon');
  const [creating, setCreating] = useState(false);

  // Email confirmation modal state
  const [emailModalOrder, setEmailModalOrder] = useState<OrderRecord | null>(null);
  const [recipientEmail, setRecipientEmail] = useState('');
  const [sendingEmail, setSendingEmail] = useState(false);

  if (!isAuthenticated) {
    return (
      <div className="bg-white rounded-xl border border-slate-200 p-8 text-center max-w-md mx-auto my-12 space-y-3">
        <Lock className="w-8 h-8 text-slate-400 mx-auto" />
        <h3 className="text-sm font-bold text-slate-900">Sign in required</h3>
        <p className="text-xs text-slate-500">
          Please authenticate to view and manage your seller orders, COD risk queue, and returns.
        </p>
        <button
          type="button"
          onClick={() => {
            setAuthModalMode('signin');
            setShowAuthModal(true);
          }}
          className="px-4 py-2 rounded-lg bg-[#073F35] text-white text-xs font-semibold cursor-pointer"
        >
          Sign In
        </button>
      </div>
    );
  }

  const openEmailConfirmationModal = (order: OrderRecord) => {
    setEmailModalOrder(order);
    setRecipientEmail(user.email || '');
  };

  const handleSendOrderConfirmationEmail = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!emailModalOrder) return;
    const trimmedEmail = recipientEmail.trim();
    if (!trimmedEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(trimmedEmail)) {
      addToast('Please enter a valid recipient email address.', 'warning');
      return;
    }

    setSendingEmail(true);
    setBusyId(emailModalOrder.orderId);
    try {
      await sendOrderConfirmationEmail({
        to: trimmedEmail,
        customerName: emailModalOrder.customerName,
        orderId: emailModalOrder.orderId,
        totalAmount: emailModalOrder.amount,
        items: [
          {
            name: emailModalOrder.productName,
            sku: emailModalOrder.sku,
            quantity: emailModalOrder.quantity,
            price:
              emailModalOrder.quantity > 0
                ? emailModalOrder.amount / emailModalOrder.quantity
                : emailModalOrder.amount,
          },
        ],
      });
      await refreshSellerData();
      triggerConfetti();
      addToast(
        language === 'hi'
          ? `आर्डर ${emailModalOrder.orderId} की पुष्टि ईमेल ${trimmedEmail} पर भेजी गई!`
          : language === 'kn'
          ? `ಆರ್ಡರ್ ${emailModalOrder.orderId} ದೃಢೀಕರಣ ಇಮೇಲ್ ${trimmedEmail} ಗೆ ಕಳುಹಿಸಲಾಗಿದೆ!`
          : `Order confirmation email sent for ${emailModalOrder.orderId} to ${trimmedEmail}!`,
        'success'
      );
      setEmailModalOrder(null);
      setRecipientEmail('');
    } catch (err) {
      addToast(
        err instanceof ApiError
          ? err.message
          : 'Failed to send order confirmation email.',
        'error'
      );
    } finally {
      setSendingEmail(false);
      setBusyId(null);
    }
  };

  const handleStatusChange = async (orderId: string, nextStatus: OrderStatus) => {
    setBusyId(orderId);
    try {
      await updateOrderStatus(orderId, nextStatus);
      addToast(`Order ${orderId} updated to ${nextStatus}`, 'success');
    } catch (err) {
      addToast(err instanceof ApiError ? err.message : 'Failed to update order status.', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const handleDeleteOrder = async (orderId: string) => {
    setBusyId(orderId);
    try {
      await deleteOrder(orderId);
      addToast(`Deleted order ${orderId}`, 'info');
    } catch (err) {
      addToast(err instanceof ApiError ? err.message : 'Failed to delete order.', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const handleCreateOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    const skuToUse = selectedSku || products[0]?.sku;
    if (!customerName.trim() || !skuToUse) {
      addToast('Customer name and product SKU are required.', 'warning');
      return;
    }
    setCreating(true);
    try {
      const created = await createOrder({
        customerName: customerName.trim(),
        city: city.trim() || 'Mumbai',
        pincode: pincode.trim() || '400001',
        sku: skuToUse,
        quantity: Math.max(1, parseInt(quantity, 10) || 1),
        channel,
        paymentMethod,
      });
      addToast(
        `Created order ${created.orderId} (Risk: ${created.riskLevel.toUpperCase()} ${created.riskScore}/100)`,
        'success'
      );
      setShowCreateModal(false);
      setCustomerName('');
      setCity('');
      setPincode('');
      setQuantity('1');
    } catch (err) {
      addToast(err instanceof ApiError ? err.message : 'Failed to create order.', 'error');
    } finally {
      setCreating(false);
    }
  };

  const filteredOrders = useMemo(() => {
    return orders.filter((o) => {
      if (filterRisk !== 'all' && o.riskLevel !== filterRisk) return false;
      if (filterPayment !== 'all' && o.paymentMethod !== filterPayment) return false;
      if (searchQuery.trim()) {
        const query = searchQuery.toLowerCase();
        const matchesId = o.orderId.toLowerCase().includes(query);
        const matchesCustomer = o.customerName.toLowerCase().includes(query);
        const matchesProduct = o.productName.toLowerCase().includes(query);
        const matchesCity = o.city.toLowerCase().includes(query);
        if (!matchesId && !matchesCustomer && !matchesProduct && !matchesCity) return false;
      }
      return true;
    });
  }, [orders, filterRisk, filterPayment, searchQuery]);

  const highRiskCount = orders.filter(
    (o) => o.riskLevel === 'high' && o.status === 'Pending Verification'
  ).length;

  return (
    <div className="space-y-6 pb-12">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-slate-900 tracking-tight">{t.returnsView.title}</h2>
          <p className="text-xs text-slate-500 mt-0.5">{t.returnsView.subtitle}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {highRiskCount > 0 && (
            <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-rose-50 border border-rose-200 text-xs font-semibold text-rose-700">
              <ShieldAlert className="w-4 h-4 text-rose-600" />
              <span>{highRiskCount} high-risk pending verification</span>
            </div>
          )}
          <button
            type="button"
            onClick={() => {
              if (!selectedSku && products[0]) setSelectedSku(products[0].sku);
              setShowCreateModal(true);
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#073F35] hover:bg-[#0B5145] text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5 text-[#28B99B]" />
            <span>New Order</span>
          </button>
        </div>
      </div>

      {/* 3 Live Computed Metric Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white p-4 rounded-xl border border-slate-200/90">
          <div className="flex items-center justify-between text-xs text-slate-500 font-medium mb-1">
            <span>{t.kpi.returnRate}</span>
            <span className="text-[10px] font-mono text-slate-400">Live Store Data</span>
          </div>
          <div className="text-2xl font-bold text-slate-900 tabular-nums">{analytics.returnRate}%</div>
          <p className="text-[11px] text-slate-500 mt-1">
            {analytics.returnedCount} customer returns across {analytics.totalOrders} orders
          </p>
        </div>

        <div className="bg-white p-4 rounded-xl border border-slate-200/90">
          <div className="flex items-center justify-between text-xs text-slate-500 font-medium mb-1">
            <span>{t.kpi.rtoRate}</span>
            <span className="text-[10px] font-semibold text-rose-600">COD Screening</span>
          </div>
          <div className="text-2xl font-bold text-rose-700 tabular-nums">{analytics.rtoRate}%</div>
          <p className="text-[11px] text-slate-500 mt-1">
            {analytics.rtoCount} parcels undelivered & returned to origin
          </p>
        </div>

        <div className="bg-white p-4 rounded-xl border border-slate-200/90">
          <div className="flex items-center justify-between text-xs text-slate-500 font-medium mb-1">
            <span>Courier Reverse Cost Impact</span>
            <span className="text-[10px] font-mono text-slate-400">Two-Way Freight</span>
          </div>
          <div className="text-2xl font-bold text-slate-900 tabular-nums">
            ₹{analytics.reverseCourierLoss.toLocaleString('en-IN')}
          </div>
          <p className="text-[11px] text-slate-500 mt-1">
            Estimated reverse logistics & restock loss
          </p>
        </div>
      </div>

      {/* Orders & RTO Verification Queue */}
      <div className="bg-white rounded-xl border border-slate-200/90 overflow-hidden">
        <div className="p-4 border-b border-slate-100 flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">{t.returnsView.ordersAtRisk}</h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Verify COD orders, update shipment status, or remove cancelled records
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2.5" />
              <input
                type="text"
                placeholder="Search order, customer, city..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="pl-8 pr-3 py-1.5 text-xs rounded-lg border border-slate-200 bg-slate-50/50 focus:bg-white focus:outline-none focus:border-[#073F35] text-slate-800 w-48 sm:w-56"
              />
            </div>

            <div className="flex items-center bg-slate-100 p-0.5 rounded-lg text-xs font-medium text-slate-600">
              {(['all', 'high', 'medium', 'low'] as const).map((r) => (
                <button
                  key={r}
                  onClick={() => setFilterRisk(r)}
                  className={`px-2.5 py-1 rounded capitalize transition-colors cursor-pointer ${
                    filterRisk === r
                      ? 'bg-white text-slate-900 shadow-xs font-semibold'
                      : 'hover:text-slate-900'
                  }`}
                >
                  {r === 'all' ? 'All' : r}
                </button>
              ))}
            </div>

            <div className="flex items-center bg-slate-100 p-0.5 rounded-lg text-xs font-medium text-slate-600">
              {(['all', 'COD', 'PREPAID'] as const).map((p) => (
                <button
                  key={p}
                  onClick={() => setFilterPayment(p)}
                  className={`px-2.5 py-1 rounded transition-colors cursor-pointer ${
                    filterPayment === p
                      ? 'bg-white text-slate-900 shadow-xs font-semibold'
                      : 'hover:text-slate-900'
                  }`}
                >
                  {p}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200/80 bg-slate-50/70 text-slate-500 font-semibold text-[11px]">
                <th className="py-2.5 px-4">Order & Channel</th>
                <th className="py-2.5 px-4">Customer & City</th>
                <th className="py-2.5 px-4">Product & Value</th>
                <th className="py-2.5 px-4">Payment</th>
                <th className="py-2.5 px-4">AI Risk Assessment</th>
                <th className="py-2.5 px-4 text-right">Status & Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-slate-700">
              {filteredOrders.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-10 text-center text-slate-400">
                    {orders.length === 0
                      ? 'No orders logged for this seller yet. Click "New Order" or import a CSV to get started.'
                      : 'No orders matching the selected filters.'}
                  </td>
                </tr>
              ) : (
                filteredOrders.map((ord) => {
                  const isHigh = ord.riskLevel === 'high';
                  const isMedium = ord.riskLevel === 'medium';
                  const isVerified = ord.status === 'Verified via Email';
                  const isBusy = busyId === ord.orderId;

                  return (
                    <tr
                      key={ord.id}
                      className={`hover:bg-slate-50/60 transition-colors ${
                        isHigh && ord.status === 'Pending Verification' ? 'bg-rose-50/20' : ''
                      }`}
                    >
                      <td className="py-3 px-4 align-top">
                        <span className="font-mono font-bold text-slate-900 block">
                          {ord.orderId}
                        </span>
                        <span className="text-[11px] text-slate-400 capitalize">
                          {ord.channel} · {ord.date}
                        </span>
                      </td>

                      <td className="py-3 px-4 align-top">
                        <div className="font-medium text-slate-900">{ord.customerName}</div>
                        <div className="flex items-center gap-1 text-[11px] text-slate-500 mt-0.5">
                          <MapPin className="w-3 h-3 text-slate-400" />
                          <span>
                            {ord.city} ({ord.pincode})
                          </span>
                        </div>
                      </td>

                      <td className="py-3 px-4 align-top">
                        <div className="font-medium text-slate-900 line-clamp-1">{ord.productName}</div>
                        <div className="text-[11px] font-mono text-slate-600 mt-0.5 tabular-nums">
                          ₹{ord.amount.toLocaleString('en-IN')} · {ord.quantity} pcs
                        </div>
                      </td>

                      <td className="py-3 px-4 align-top">
                        <span
                          className={`text-[11px] font-semibold ${
                            ord.paymentMethod === 'COD' ? 'text-amber-700' : 'text-emerald-700'
                          }`}
                        >
                          {ord.paymentMethod}
                        </span>
                      </td>

                      <td className="py-3 px-4 align-top">
                        <span
                          className={`inline-block text-[11px] font-bold uppercase ${
                            isHigh
                              ? 'text-rose-700'
                              : isMedium
                              ? 'text-amber-700'
                              : 'text-emerald-700'
                          }`}
                        >
                          {ord.riskLevel} ({ord.riskScore}/100)
                        </span>
                        <p className="text-[11px] text-slate-600 mt-0.5 max-w-xs leading-relaxed">
                          {ord.reason}
                        </p>
                      </td>

                      <td className="py-3 px-4 align-top text-right">
                        <div className="flex flex-col items-end gap-1.5">
                          <div className="flex items-center gap-1.5">
                            <select
                              aria-label={`Status for ${ord.orderId}`}
                              disabled={isBusy}
                              value={ord.status}
                              onChange={(e) =>
                                handleStatusChange(ord.orderId, e.target.value as OrderStatus)
                              }
                              className="text-[11px] font-medium border border-slate-200 rounded-md px-2 py-1 bg-white text-slate-800 focus:outline-none focus:border-[#073F35]"
                            >
                              {ORDER_STATUSES.map((st) => (
                                <option key={st} value={st}>
                                  {st}
                                </option>
                              ))}
                            </select>

                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => handleDeleteOrder(ord.orderId)}
                              title="Delete order"
                              aria-label={`Delete order ${ord.orderId}`}
                              className="p-1.5 rounded-md text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>

                          {ord.status === 'Pending Verification' && (
                            <button
                              onClick={() => openEmailConfirmationModal(ord)}
                              disabled={isBusy}
                              type="button"
                              className="inline-flex items-center gap-1.5 py-1 px-2.5 rounded-md bg-[#073F35] hover:bg-[#0B5145] text-white text-[11px] font-semibold transition-colors cursor-pointer"
                            >
                              <Mail className="w-3 h-3 text-[#28B99B]" />
                              <span>{t.returnsView.verifyOrderBtn}</span>
                            </button>
                          )}

                          {ord.status !== 'Pending Verification' && (
                            <button
                              onClick={() => openEmailConfirmationModal(ord)}
                              disabled={isBusy}
                              type="button"
                              className="inline-flex items-center gap-1 text-[11px] font-medium text-[#073F35] hover:underline cursor-pointer"
                            >
                              <Mail className="w-3 h-3 text-[#28B99B]" />
                              <span>Email Confirmation</span>
                            </button>
                          )}

                          {isVerified && (
                            <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700">
                              <CheckCircle2 className="w-3 h-3" />
                              <span>Email Confirmed</span>
                            </span>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Create Order Modal */}
      {showCreateModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-xs">
          <div className="bg-white rounded-xl max-w-md w-full p-5 shadow-xl border border-slate-200 space-y-4 text-slate-900">
            <div className="flex items-center justify-between pb-2 border-b border-slate-100">
              <h3 className="text-sm font-bold">Log New Seller Order</h3>
              <button
                type="button"
                onClick={() => setShowCreateModal(false)}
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
                    value={selectedSku || products[0].sku}
                    onChange={(e) => setSelectedSku(e.target.value)}
                    className="w-full px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-slate-900"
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
                    value={selectedSku}
                    onChange={(e) => setSelectedSku(e.target.value)}
                    placeholder="Enter SKU (e.g. KUR-BLU-01)"
                    className="w-full px-3 py-1.5 rounded-lg border border-slate-200"
                  />
                )}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Customer Name</label>
                  <input
                    type="text"
                    required
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                    placeholder="Riya Verma"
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
                    placeholder="Patna, Bihar"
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
                    placeholder="800001"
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
                  <label className="block font-medium text-slate-700 mb-1">Payment Method</label>
                  <select
                    value={paymentMethod}
                    onChange={(e) => setPaymentMethod(e.target.value as 'COD' | 'PREPAID')}
                    className="w-full px-3 py-1.5 rounded-lg border border-slate-200 bg-white"
                  >
                    <option value="COD">COD</option>
                    <option value="PREPAID">PREPAID</option>
                  </select>
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setShowCreateModal(false)}
                  className="px-3 py-1.5 rounded-lg text-slate-600 hover:bg-slate-100 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={creating}
                  className="px-4 py-1.5 rounded-lg bg-[#073F35] hover:bg-[#0B5145] text-white font-semibold cursor-pointer"
                >
                  {creating ? 'Creating...' : 'Create Order'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      {/* Send Email Confirmation Modal */}
      {emailModalOrder && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-xs">
          <div className="bg-white rounded-xl max-w-md w-full p-5 shadow-xl border border-slate-200 space-y-4 text-slate-900">
            <div className="flex items-center justify-between pb-2 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <Mail className="w-4 h-4 text-[#073F35]" />
                <h3 className="text-sm font-bold">Send Email Confirmation</h3>
              </div>
              <button
                type="button"
                onClick={() => {
                  if (!sendingEmail) setEmailModalOrder(null);
                }}
                className="p-1 text-slate-400 hover:text-slate-600 cursor-pointer"
                aria-label="Close modal"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-3 bg-[#F8F7F2] border border-slate-200 text-xs space-y-1">
              <div className="flex items-center justify-between">
                <span className="text-slate-500">Order ID</span>
                <span className="font-mono font-bold text-slate-900">{emailModalOrder.orderId}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-500">Customer</span>
                <span className="font-medium text-slate-900">{emailModalOrder.customerName}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-500">Item</span>
                <span className="text-slate-800 truncate max-w-[200px]">
                  {emailModalOrder.productName} (x{emailModalOrder.quantity})
                </span>
              </div>
              <div className="flex items-center justify-between pt-1 border-t border-slate-200">
                <span className="text-slate-500 font-medium">Total Amount</span>
                <span className="font-mono font-bold text-[#073F35]">
                  ₹{emailModalOrder.amount.toLocaleString('en-IN')}
                </span>
              </div>
            </div>

            <form onSubmit={handleSendOrderConfirmationEmail} className="space-y-3 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Recipient Email Address
                </label>
                <input
                  type="email"
                  required
                  value={recipientEmail}
                  onChange={(e) => setRecipientEmail(e.target.value)}
                  placeholder="customer@example.com"
                  className="w-full px-3 py-2 border border-slate-200 bg-white text-slate-900 focus:outline-none focus:border-[#073F35]"
                />
                <p className="text-[11px] text-slate-500 mt-1">
                  Sends a formatted ₹ order confirmation via Resend and marks pending orders as Email Confirmed.
                </p>
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  disabled={sendingEmail}
                  onClick={() => setEmailModalOrder(null)}
                  className="px-3 py-1.5 text-slate-600 hover:bg-slate-100 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={sendingEmail}
                  className="inline-flex items-center gap-1.5 px-4 py-1.5 bg-[#073F35] hover:bg-[#0B5145] disabled:opacity-60 text-white font-semibold cursor-pointer"
                >
                  <Send className="w-3.5 h-3.5 text-[#28B99B]" />
                  <span>{sendingEmail ? 'Sending...' : 'Send Email Confirmation'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
