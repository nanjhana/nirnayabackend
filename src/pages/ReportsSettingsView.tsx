import React, { useState, useEffect } from 'react';
import { useApp } from '../context/AppContext';
import { FileText, Download, Check, Building, ShieldAlert, ShieldCheck, Info, Mail, Send } from 'lucide-react';
import { ApiError, sendEmailNotification } from '../lib/api';

function csvEscape(val: string | number): string {
  const s = String(val ?? '');
  if (/[",\n]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

export const ReportsSettingsView: React.FC = () => {
  const {
    user,
    analytics,
    products,
    orders,
    updateUserProfile,
    simulateExpiredSession,
    language,
    t,
    addToast,
    triggerConfetti,
  } = useApp();

  const [businessName, setBusinessName] = useState(user.businessName);
  const [ownerName, setOwnerName] = useState(user.name);
  const [email, setEmail] = useState(user.email);
  const [phone, setPhone] = useState(user.phone);
  const [gstin, setGstin] = useState(user.gstin);
  const [hubLocation, setHubLocation] = useState(user.hubLocation);
  const [behavioralTracking, setBehavioralTracking] = useState(
    user.privacySettings?.behavioralTracking ?? true
  );
  const [locationPersonalization, setLocationPersonalization] = useState(
    user.privacySettings?.locationPersonalization ?? true
  );
  const [crossChannelAnalytics, setCrossChannelAnalytics] = useState(
    user.privacySettings?.crossChannelAnalytics ?? true
  );
  const [deduplicateRecommendations, setDeduplicateRecommendations] = useState(
    user.privacySettings?.deduplicateRecommendations ?? true
  );
  const [maxRecommendationsPerBucket, setMaxRecommendationsPerBucket] = useState(
    user.privacySettings?.maxRecommendationsPerBucket ?? 3
  );
  const [orderConfirmations, setOrderConfirmations] = useState(
    user.emailPreferences?.orderConfirmations ?? true
  );
  const [stockAndDemandAlerts, setStockAndDemandAlerts] = useState(
    user.emailPreferences?.stockAndDemandAlerts ?? true
  );
  const [pricingAlerts, setPricingAlerts] = useState(
    user.emailPreferences?.pricingAlerts ?? true
  );
  const [testEmailAddress, setTestEmailAddress] = useState(user.email || '');
  const [sendingTestEmail, setSendingTestEmail] = useState(false);
  const [saving, setSaving] = useState(false);

  // Sync local form fields whenever active seller changes
  useEffect(() => {
    setBusinessName(user.businessName);
    setOwnerName(user.name);
    setEmail(user.email);
    setPhone(user.phone);
    setGstin(user.gstin);
    setHubLocation(user.hubLocation);
    setBehavioralTracking(user.privacySettings?.behavioralTracking ?? true);
    setLocationPersonalization(user.privacySettings?.locationPersonalization ?? true);
    setCrossChannelAnalytics(user.privacySettings?.crossChannelAnalytics ?? true);
    setDeduplicateRecommendations(user.privacySettings?.deduplicateRecommendations ?? true);
    setMaxRecommendationsPerBucket(user.privacySettings?.maxRecommendationsPerBucket ?? 3);
    setOrderConfirmations(user.emailPreferences?.orderConfirmations ?? true);
    setStockAndDemandAlerts(user.emailPreferences?.stockAndDemandAlerts ?? true);
    setPricingAlerts(user.emailPreferences?.pricingAlerts ?? true);
    setTestEmailAddress(user.email || '');
  }, [user]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await updateUserProfile({
        name: ownerName,
        businessName,
        email,
        phone,
        gstin,
        hubLocation,
        privacySettings: {
          behavioralTracking,
          locationPersonalization,
          crossChannelAnalytics,
          deduplicateRecommendations,
          maxRecommendationsPerBucket,
        },
        emailPreferences: {
          orderConfirmations,
          stockAndDemandAlerts,
          pricingAlerts,
        },
      });
      triggerConfetti();
      addToast(t.reportsSettings.saveSuccess, 'success');
    } catch (err) {
      addToast(err instanceof Error ? err.message : 'Failed to save profile.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleSendTestNotification = async () => {
    const trimmed = testEmailAddress.trim();
    if (!trimmed || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(trimmed)) {
      addToast('Please enter a valid recipient email address.', 'warning');
      return;
    }
    setSendingTestEmail(true);
    try {
      await sendEmailNotification({
        to: trimmed,
        subject: `NirnayaAI Email Alert Test — ${user.businessName}`,
        heading: 'Email Notifications Are Active',
        message: `Hello ${user.name},\n\nThis is a test notification from NirnayaAI for ${user.businessName}.\n\nActive preferences:\n• Order Confirmations: ${orderConfirmations ? 'Enabled' : 'Disabled'}\n• Stock & Demand Alerts: ${stockAndDemandAlerts ? 'Enabled' : 'Disabled'}\n• Pricing Alerts: ${pricingAlerts ? 'Enabled' : 'Disabled'}`,
      });
      addToast(`Test email notification sent to ${trimmed}!`, 'success');
    } catch (err) {
      addToast(
        err instanceof ApiError ? err.message : 'Failed to send test email notification.',
        'error'
      );
    } finally {
      setSendingTestEmail(false);
    }
  };

  const triggerDownload = (content: string, filename: string, mimeType: string) => {
    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const handleDownloadPnl = () => {
    const content = `Nirnaya - Monthly Executive P&L Statement
Date: ${new Date().toISOString().slice(0, 10)}
Business Name: ${user.businessName}
Owner: ${user.name}
GSTIN: ${user.gstin}
Hub: ${user.hubLocation}

Live Store Financial Summary:
- Total Orders: ${analytics.totalOrders}
- Total Units Sold: ${analytics.totalUnits}
- Gross Sales Revenue: ₹${analytics.totalSales.toLocaleString('en-IN')}
- Total Operating Expenses: ₹${analytics.totalExpenses.toLocaleString('en-IN')}
  * COGS: ₹${analytics.expenseBreakdown.cogs.toLocaleString('en-IN')}
  * Shipping & Courier: ₹${analytics.expenseBreakdown.shipping.toLocaleString('en-IN')}
  * Marketplace Fees: ₹${analytics.expenseBreakdown.platformFee.toLocaleString('en-IN')}
  * Reverse Return / RTO Losses: ₹${analytics.expenseBreakdown.returnsLoss.toLocaleString('en-IN')}
- Net Profit: ₹${analytics.actualProfit.toLocaleString('en-IN')} (${analytics.profitMargin}% Margin)
- Customer Return Rate: ${analytics.returnRate}% (${analytics.returnedCount} orders)
- Courier RTO Rate: ${analytics.rtoRate}% (${analytics.rtoCount} orders)

Generated dynamically from live seller records.`;

    triggerDownload(
      content,
      `Nirnaya_PnL_${new Date().toISOString().split('T')[0]}.txt`,
      'text/plain;charset=utf-8'
    );
    addToast(
      language === 'hi'
        ? 'रिपोर्ट सफलतापूर्वक डाउनलोड की गई!'
        : language === 'kn'
        ? 'ವರದಿ ಯಶಸ್ವಿಯಾಗಿ ಡೌನ್‌ಲೋಡ್ ಆಗಿದೆ!'
        : 'Monthly P&L report downloaded!',
      'success'
    );
  };

  const handleDownloadSkuCsv = () => {
    const header =
      'SKU,Name,Category,MRP,SellingPrice,CostPrice,DiscountPct,Stock,MonthlySales,Revenue,NetProfit,MarginPct,ReturnRatePct,Stage\n';
    const rows = products
      .map((p) =>
        [
          p.sku,
          p.name,
          p.category,
          p.basePrice,
          p.sellingPrice,
          p.costPrice,
          p.discountPercent,
          p.stockQuantity,
          p.monthlySales,
          p.revenue,
          p.profit,
          p.profitMargin,
          p.returnRate,
          p.lifecycleStage,
        ]
          .map(csvEscape)
          .join(',')
      )
      .join('\n');

    triggerDownload(
      header + rows,
      `Nirnaya_SKU_Margin_Audit_${new Date().toISOString().split('T')[0]}.csv`,
      'text/csv;charset=utf-8;'
    );
    addToast('SKU Margin Audit CSV downloaded!', 'success');
  };

  const handleDownloadRtoCsv = () => {
    const header =
      'OrderID,Date,SKU,Customer,City,Pincode,Channel,Payment,Amount,CourierCost,RiskScore,RiskLevel,Status,Reason\n';
    const rows = orders
      .map((o) =>
        [
          o.orderId,
          o.date,
          o.sku,
          o.customerName,
          o.city,
          o.pincode,
          o.channel,
          o.paymentMethod,
          o.amount,
          o.courierCost,
          o.riskScore,
          o.riskLevel,
          o.status,
          o.returnReason || o.reason,
        ]
          .map(csvEscape)
          .join(',')
      )
      .join('\n');

    triggerDownload(
      header + rows,
      `Nirnaya_Orders_RTO_Log_${new Date().toISOString().split('T')[0]}.csv`,
      'text/csv;charset=utf-8;'
    );
    addToast('Orders & RTO Risk Log CSV downloaded!', 'success');
  };

  return (
    <div className="space-y-6 pb-12 max-w-5xl">
      {/* Page Header */}
      <div>
        <h2 className="text-xl font-bold text-slate-900 tracking-tight">
          {t.reportsSettings.title}
        </h2>
        <p className="text-xs text-slate-500 mt-0.5">{t.reportsSettings.subtitle}</p>
      </div>

      {/* Downloadable Reports Section */}
      <div className="bg-white rounded-xl p-5 border border-slate-200/90 shadow-[0_1px_2px_rgba(0,0,0,0.03)] space-y-3">
        <div className="flex items-center gap-2">
          <FileText className="w-4 h-4 text-[#073F35]" />
          <h3 className="text-sm font-semibold text-slate-900">
            Export Live Store Performance Reports
          </h3>
        </div>
        <p className="text-xs text-slate-500">
          Generated from your active seller metrics ({products.length} SKUs · {orders.length} logged orders)
        </p>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
          <button
            onClick={handleDownloadPnl}
            type="button"
            className="p-3 rounded-lg bg-slate-50 hover:bg-slate-100 border border-slate-200 transition-colors text-left flex items-center justify-between cursor-pointer"
          >
            <div>
              <p className="text-xs font-semibold text-slate-900">Monthly P&amp;L Summary</p>
              <span className="text-[11px] text-slate-400">Live Statement (.TXT)</span>
            </div>
            <Download className="w-4 h-4 text-slate-500" />
          </button>

          <button
            onClick={handleDownloadSkuCsv}
            type="button"
            className="p-3 rounded-lg bg-slate-50 hover:bg-slate-100 border border-slate-200 transition-colors text-left flex items-center justify-between cursor-pointer"
          >
            <div>
              <p className="text-xs font-semibold text-slate-900">Product Margin Audit</p>
              <span className="text-[11px] text-slate-400">{products.length} SKUs (.CSV)</span>
            </div>
            <Download className="w-4 h-4 text-slate-500" />
          </button>

          <button
            onClick={handleDownloadRtoCsv}
            type="button"
            className="p-3 rounded-lg bg-slate-50 hover:bg-slate-100 border border-slate-200 transition-colors text-left flex items-center justify-between cursor-pointer"
          >
            <div>
              <p className="text-xs font-semibold text-slate-900">RTO &amp; Orders Risk Log</p>
              <span className="text-[11px] text-slate-400">{orders.length} Orders (.CSV)</span>
            </div>
            <Download className="w-4 h-4 text-slate-500" />
          </button>
        </div>
      </div>

      <form onSubmit={handleSave} className="space-y-6">
        {/* Business Profile Master */}
        <div className="bg-white rounded-xl p-5 border border-slate-200/90 shadow-[0_1px_2px_rgba(0,0,0,0.03)] space-y-4">
          <div className="flex items-center gap-2 pb-3 border-b border-slate-100">
            <Building className="w-4 h-4 text-[#073F35]" />
            <h3 className="text-sm font-semibold text-slate-900">
              {t.reportsSettings.profileTitle}
            </h3>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                {t.reportsSettings.storeName}
              </label>
              <input
                type="text"
                value={businessName}
                onChange={(e) => setBusinessName(e.target.value)}
                className="w-full px-3 py-1.5 text-xs rounded-lg border border-slate-200 focus:outline-none focus:border-[#073F35] text-slate-900 bg-white"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                {t.reportsSettings.ownerName}
              </label>
              <input
                type="text"
                value={ownerName}
                onChange={(e) => setOwnerName(e.target.value)}
                className="w-full px-3 py-1.5 text-xs rounded-lg border border-slate-200 focus:outline-none focus:border-[#073F35] text-slate-900 bg-white"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                {t.reportsSettings.email}
              </label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full px-3 py-1.5 text-xs rounded-lg border border-slate-200 focus:outline-none focus:border-[#073F35] text-slate-900 bg-white"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                {t.reportsSettings.phone}
              </label>
              <input
                type="text"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className="w-full px-3 py-1.5 text-xs rounded-lg border border-slate-200 focus:outline-none focus:border-[#073F35] text-slate-900 bg-white"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                {t.reportsSettings.gstin}
              </label>
              <input
                type="text"
                value={gstin}
                onChange={(e) => setGstin(e.target.value)}
                className="w-full px-3 py-1.5 text-xs rounded-lg border border-slate-200 focus:outline-none focus:border-[#073F35] text-slate-900 bg-white font-mono"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                {t.reportsSettings.hubLocation}
              </label>
              <input
                type="text"
                value={hubLocation}
                onChange={(e) => setHubLocation(e.target.value)}
                className="w-full px-3 py-1.5 text-xs rounded-lg border border-slate-200 focus:outline-none focus:border-[#073F35] text-slate-900 bg-white"
              />
            </div>
          </div>
        </div>

        {/* Privacy Consent & Information-Quality Guardrails (Grewal et al., 2017 & Yin et al., 2025) */}
        <div className="bg-white p-5 border border-slate-200/90 space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-slate-100">
            <div className="flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-[#28B99B]" />
              <h3 className="text-sm font-semibold text-slate-900">
                Privacy Consent &amp; Information-Quality Guardrails
              </h3>
            </div>
            <span className="text-[11px] font-mono text-[#073F35] font-semibold">
              {behavioralTracking || locationPersonalization ? 'Personalized' : 'Privacy-Safe'}
            </span>
          </div>

          <div className="p-3 bg-[#F8F7F2] border border-slate-200/80 flex items-start gap-2.5 text-xs text-slate-600">
            <Info className="w-4 h-4 text-[#073F35] shrink-0 mt-0.5" />
            <p className="leading-relaxed">
              <strong className="text-slate-900">Transparent Data Notice:</strong> Nirnaya only uses your
              store&apos;s own order SKUs, channel, pricing, and pincode prefixes to compute forecasts, RL pricing,
              and recommendations. We never access private chats, cross-site browsing history, or share data across sellers.
            </p>
          </div>

          <div className="divide-y divide-slate-100 text-xs">
            {[
              {
                label: 'Behavioral Pattern Personalization',
                desc: 'Match recommendation buckets using your store purchase & price-tier history.',
                checked: behavioralTracking,
                toggle: () => setBehavioralTracking((v) => !v),
              },
              {
                label: 'Location & Hub Personalization',
                desc: 'Use fulfillment hub and pincode cluster context for regional trend insights.',
                checked: locationPersonalization,
                toggle: () => setLocationPersonalization((v) => !v),
              },
              {
                label: 'Omnichannel Cross-Channel Analytics',
                desc: 'Aggregate Amazon, Flipkart, Meesho, and Direct performance across 5 dimensions.',
                checked: crossChannelAnalytics,
                toggle: () => setCrossChannelAnalytics((v) => !v),
              },
              {
                label: 'Deduplicate Repetitive Recommendations',
                desc: 'Information-quality guardrail to prevent repetitive items and information cocoons.',
                checked: deduplicateRecommendations,
                toggle: () => setDeduplicateRecommendations((v) => !v),
              },
            ].map((item) => (
              <div key={item.label} className="py-3 flex items-center justify-between gap-4">
                <div>
                  <p className="font-semibold text-slate-900">{item.label}</p>
                  <p className="text-slate-500 text-[11px] mt-0.5">{item.desc}</p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={item.checked}
                  onClick={item.toggle}
                  className={`w-10 h-5 p-0.5 transition-colors shrink-0 cursor-pointer border ${
                    item.checked
                      ? 'bg-[#073F35] border-[#073F35]'
                      : 'bg-slate-200 border-slate-300'
                  }`}
                >
                  <span
                    className={`block w-3.5 h-3.5 bg-white transition-transform ${
                      item.checked ? 'translate-x-5' : 'translate-x-0'
                    }`}
                  />
                </button>
              </div>
            ))}

            <div className="py-3 flex items-center justify-between gap-4">
              <div>
                <p className="font-semibold text-slate-900">Max Recommendations Per Bucket</p>
                <p className="text-slate-500 text-[11px] mt-0.5">
                  Cap visible suggestions in Relevant, Inspiring &amp; Insightful sections to reduce overload.
                </p>
              </div>
              <select
                value={maxRecommendationsPerBucket}
                onChange={(e) => setMaxRecommendationsPerBucket(Number(e.target.value))}
                className="bg-slate-50 border border-slate-200 px-3 py-1.5 text-xs font-mono font-semibold text-slate-900 focus:outline-none focus:border-[#073F35]"
              >
                <option value={2}>2 items max</option>
                <option value={3}>3 items max</option>
                <option value={4}>4 items max</option>
              </select>
            </div>
          </div>
        </div>

        {/* Email Notification Preferences (Resend) */}
        <div className="bg-white p-5 border border-slate-200/90 space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-slate-100">
            <div className="flex items-center gap-2">
              <Mail className="w-4 h-4 text-[#073F35]" />
              <h3 className="text-sm font-semibold text-slate-900">
                Email Notification Preferences
              </h3>
            </div>
            <span className="text-[11px] font-mono text-[#28B99B] font-semibold">
              Powered by Resend
            </span>
          </div>

          <div className="divide-y divide-slate-100 text-xs">
            {[
              {
                label: 'Order Confirmations',
                desc: 'Send clean INR order confirmation emails to verify pending COD and high-risk orders before dispatch.',
                checked: orderConfirmations,
                toggle: () => setOrderConfirmations((v) => !v),
              },
              {
                label: 'Stock & Demand Alerts',
                desc: 'Receive email notifications for low stockouts, reorder triggers, and sudden demand spikes.',
                checked: stockAndDemandAlerts,
                toggle: () => setStockAndDemandAlerts((v) => !v),
              },
              {
                label: 'Pricing Alerts',
                desc: 'Get notified when RL dynamic pricing detects negative margins or profitable price adjustments.',
                checked: pricingAlerts,
                toggle: () => setPricingAlerts((v) => !v),
              },
            ].map((item) => (
              <div key={item.label} className="py-3 flex items-center justify-between gap-4">
                <div>
                  <p className="font-semibold text-slate-900">{item.label}</p>
                  <p className="text-slate-500 text-[11px] mt-0.5">{item.desc}</p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={item.checked}
                  onClick={item.toggle}
                  className={`w-10 h-5 p-0.5 transition-colors shrink-0 cursor-pointer border ${
                    item.checked
                      ? 'bg-[#073F35] border-[#073F35]'
                      : 'bg-slate-200 border-slate-300'
                  }`}
                >
                  <span
                    className={`block w-3.5 h-3.5 bg-white transition-transform ${
                      item.checked ? 'translate-x-5' : 'translate-x-0'
                    }`}
                  />
                </button>
              </div>
            ))}
          </div>

          <div className="pt-3 border-t border-slate-100 flex flex-col sm:flex-row sm:items-center gap-2.5">
            <input
              type="email"
              value={testEmailAddress}
              onChange={(e) => setTestEmailAddress(e.target.value)}
              placeholder="Enter recipient email for test notification"
              className="flex-1 px-3 py-1.5 text-xs border border-slate-200 bg-white text-slate-900 focus:outline-none focus:border-[#073F35]"
            />
            <button
              type="button"
              disabled={sendingTestEmail}
              onClick={handleSendTestNotification}
              className="inline-flex items-center justify-center gap-1.5 px-3.5 py-1.5 bg-slate-100 hover:bg-slate-200 disabled:opacity-60 border border-slate-200 text-xs font-semibold text-slate-800 cursor-pointer whitespace-nowrap"
            >
              <Send className="w-3.5 h-3.5 text-[#073F35]" />
              <span>{sendingTestEmail ? 'Sending...' : 'Send Test Email'}</span>
            </button>
          </div>
        </div>

        {/* Save Button */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={simulateExpiredSession}
            className="py-2 px-3.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold text-xs transition-colors flex items-center gap-1.5 cursor-pointer"
          >
            <ShieldAlert className="w-3.5 h-3.5 text-amber-600" />
            <span>Test Expired Session Recovery</span>
          </button>

          <button
            type="submit"
            disabled={saving}
            className="py-2.5 px-5 rounded-lg bg-[#073F35] hover:bg-[#0B5145] disabled:opacity-60 text-white font-semibold text-xs sm:text-sm shadow-xs transition-colors flex items-center gap-2 cursor-pointer"
          >
            <Check className="w-4 h-4 text-[#28B99B]" />
            <span>{saving ? 'Saving...' : t.reportsSettings.saveChangesBtn}</span>
          </button>
        </div>
      </form>
    </div>
  );
};
