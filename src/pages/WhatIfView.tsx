import React, { useState, useEffect } from 'react';
import { useApp } from '../context/AppContext';
import { apiFetch } from '../lib/api';
import { RefreshCw, CheckCircle2, Sparkles, AlertTriangle, Loader2, Sliders, RotateCcw } from 'lucide-react';
import { AiTextRenderer } from '../components/AiTextRenderer';

export const WhatIfView: React.FC = () => {
  const { products, updateProduct, language, t, addToast, triggerConfetti, setCurrentTab, user } =
    useApp();

  const [selectedSku, setSelectedSku] = useState('');
  const [sellingPriceInput, setSellingPriceInput] = useState('0');
  const [discountPercentInput, setDiscountPercentInput] = useState('0');
  const [expectedOrdersInput, setExpectedOrdersInput] = useState('0');
  const [shippingCostInput, setShippingCostInput] = useState('100');
  const [applying, setApplying] = useState(false);

  const [aiVerdict, setAiVerdict] = useState<string | null>(null);
  const [aiError, setAiError] = useState<string | null>(null);
  const [aiLoading, setAiLoading] = useState(false);

  const selectedProduct = products.find((p) => p.sku === selectedSku) || products[0];

  // Reset selected SKU and AI state when switching sellers
  useEffect(() => {
    setSelectedSku('');
    setAiVerdict(null);
    setAiError(null);
  }, [user.email]);

  // Reset AI verdict/error when language changes
  useEffect(() => {
    setAiVerdict(null);
    setAiError(null);
  }, [language]);

  // Sync simulator inputs whenever products load or active seller switches
  useEffect(() => {
    if (products.length === 0) {
      setSelectedSku('');
      return;
    }
    const stillExists = products.find((p) => p.sku === selectedSku);
    const target = stillExists || products[0];
    if (!stillExists) {
      setSelectedSku(target.sku);
      setSellingPriceInput(String(target.sellingPrice));
      setDiscountPercentInput(String(target.discountPercent));
      setExpectedOrdersInput(String(target.monthlySales));
      setShippingCostInput('100');
      setAiVerdict(null);
      setAiError(null);
    }
  }, [products, selectedSku]);

  if (!selectedProduct) {
    return (
      <div className="bg-white rounded-xl p-10 text-center border border-slate-200/90 space-y-3">
        <Sliders className="w-8 h-8 text-slate-300 mx-auto" />
        <h2 className="text-base font-bold text-slate-900">What-If Simulator Requires a SKU</h2>
        <p className="text-xs text-slate-500 max-w-md mx-auto">
          Add a product SKU or import your catalog CSV first to simulate price, discount, and shipping scenarios.
        </p>
        <button
          type="button"
          onClick={() => setCurrentTab('products')}
          className="px-4 py-2 rounded-lg bg-[#073F35] text-white text-xs font-semibold cursor-pointer"
        >
          Add Product SKU
        </button>
      </div>
    );
  }

  const simPrice = Math.max(0, Number(sellingPriceInput) || 0);
  const simDiscount = Math.min(100, Math.max(0, Number(discountPercentInput) || 0));
  const simOrders = Math.max(0, Math.round(Number(expectedOrdersInput) || 0));
  const simShipping = Math.max(0, Number(shippingCostInput) || 0);

  const currentOrders = selectedProduct.monthlySales;
  const currentProfit = selectedProduct.profit;

  const estimatedMarketplaceFee = Math.round(simPrice * 0.12);
  const netPerPiece = simPrice - selectedProduct.costPrice - simShipping - estimatedMarketplaceFee;
  const simProfit = netPerPiece * simOrders;
  const profitDifference = simProfit - currentProfit;
  const breakEvenPrice = Math.ceil((selectedProduct.costPrice + simShipping) / 0.88);
  const ordersDeltaPct =
    currentOrders > 0 ? Math.round(((simOrders - currentOrders) / currentOrders) * 100) : 0;

  const handleSelectProduct = (sku: string) => {
    setSelectedSku(sku);
    const prod = products.find((p) => p.sku === sku);
    if (prod) {
      setSellingPriceInput(String(prod.sellingPrice));
      setDiscountPercentInput(String(prod.discountPercent));
      setExpectedOrdersInput(String(prod.monthlySales));
      setShippingCostInput('100');
      setAiVerdict(null);
      setAiError(null);
    }
  };

  const handleSellingPriceChange = (raw: string) => {
    if (raw === '') {
      setSellingPriceInput('');
      setDiscountPercentInput('100');
      return;
    }
    const sanitized = Math.max(0, parseInt(raw, 10) || 0);
    setSellingPriceInput(String(sanitized));
    if (selectedProduct.basePrice > 0) {
      const impliedDiscount = Math.max(
        0,
        Math.min(
          100,
          Math.round(((selectedProduct.basePrice - sanitized) / selectedProduct.basePrice) * 100)
        )
      );
      setDiscountPercentInput(String(impliedDiscount));
    }
  };

  const handleDiscountChange = (raw: string) => {
    if (raw === '') {
      setDiscountPercentInput('');
      return;
    }
    const clamped = Math.max(0, Math.min(100, parseInt(raw, 10) || 0));
    setDiscountPercentInput(String(clamped));
    const computedPrice = Math.round(selectedProduct.basePrice * (1 - clamped / 100));
    setSellingPriceInput(String(computedPrice));
  };

  const handleOrdersChange = (raw: string) => {
    if (raw === '') {
      setExpectedOrdersInput('');
      return;
    }
    setExpectedOrdersInput(String(Math.max(0, parseInt(raw, 10) || 0)));
  };

  const handleShippingChange = (raw: string) => {
    if (raw === '') {
      setShippingCostInput('');
      return;
    }
    setShippingCostInput(String(Math.max(0, parseInt(raw, 10) || 0)));
  };

  const handleApplyToStore = async () => {
    setApplying(true);
    try {
      await updateProduct(selectedProduct.id, {
        sellingPrice: Math.max(1, simPrice),
        discountPercent: simDiscount,
      });
      triggerConfetti();
      addToast(
        language === 'hi'
          ? `सिमुलेशन लागू हुआ! मूल्य ₹${simPrice} अपडेट किया गया।`
          : language === 'kn'
          ? `ಸಿಮ್ಯುಲೇಶನ್ ಅನ್ವಯಿಸಲಾಗಿದೆ! ಬೆಲೆ ₹${simPrice} ಗೆ ನವೀಕರಿಸಲಾಗಿದೆ.`
          : `Saved ₹${simPrice} (${simDiscount}% off) for ${selectedProduct.sku} to your store catalog.`,
        'success'
      );
    } catch (err) {
      addToast(err instanceof Error ? err.message : 'Failed to apply price change.', 'error');
    } finally {
      setApplying(false);
    }
  };

  const handleAiCheck = async () => {
    setAiLoading(true);
    setAiError(null);
    try {
      const res = await apiFetch<{ analysis: string }>('/api/ai/whatif', {
        method: 'POST',
        body: JSON.stringify({
          sku: selectedProduct.sku,
          sellingPrice: simPrice,
          discountPercent: simDiscount,
          expectedOrders: simOrders,
          shippingCost: simShipping,
          language,
        }),
      });
      setAiVerdict(res.analysis);
    } catch (err) {
      setAiError(err instanceof Error ? err.message : 'AI guardrail check failed.');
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
            {t.whatifView.title}
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">{t.whatifView.subtitle}</p>
        </div>

        <button
          type="button"
          onClick={handleAiCheck}
          disabled={aiLoading}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-white hover:bg-slate-50 border border-slate-200 text-xs font-semibold text-slate-800 cursor-pointer self-start sm:self-auto disabled:opacity-60"
        >
          {aiLoading ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin text-[#28B99B]" />
          ) : (
            <Sparkles className="w-3.5 h-3.5 text-[#28B99B]" />
          )}
          <span>{aiLoading ? 'Checking Guardrails...' : 'AI Guardrail Check'}</span>
        </button>
      </div>

      {aiError && (
        <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 text-rose-900 text-xs flex items-start justify-between gap-3">
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
            <div>
              <p className="font-semibold">AI Guardrail Check Unavailable</p>
              <p className="text-rose-700 mt-0.5">{aiError}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleAiCheck}
            disabled={aiLoading}
            className="px-2.5 py-1 bg-white border border-rose-200 text-rose-800 font-semibold hover:bg-rose-100/50 inline-flex items-center gap-1 shrink-0 cursor-pointer"
          >
            <RotateCcw className="w-3 h-3" />
            <span>Retry</span>
          </button>
        </div>
      )}

      {aiVerdict && (
        <div className="p-4 rounded-xl bg-emerald-50/60 border border-emerald-200 text-slate-800 text-xs space-y-2">
          <div className="flex items-center gap-1.5 font-bold text-[#073F35]">
            <Sparkles className="w-3.5 h-3.5 text-[#28B99B]" />
            <span>Nirnaya Scenario Verdict ({selectedProduct.sku})</span>
          </div>
          <AiTextRenderer text={aiVerdict} />
        </div>
      )}

      {/* Product Selector Filter Bar */}
      <div className="bg-white p-4 rounded-xl border border-slate-200/90 shadow-[0_1px_2px_rgba(0,0,0,0.03)] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-semibold text-slate-700">Select Product:</span>
          <select
            value={selectedProduct.sku}
            onChange={(e) => handleSelectProduct(e.target.value)}
            className="text-xs font-medium text-slate-900 bg-slate-50 border border-slate-200 rounded-lg px-3 py-1.5 focus:bg-white focus:outline-none focus:border-[#073F35]"
          >
            {products.map((p) => (
              <option key={p.sku} value={p.sku}>
                {p.sku} — {p.name} (MRP: ₹{p.basePrice})
              </option>
            ))}
          </select>
        </div>

        <button
          onClick={() => handleSelectProduct(selectedProduct.sku)}
          type="button"
          className="text-xs text-slate-500 hover:text-slate-900 flex items-center gap-1.5 self-start sm:self-auto cursor-pointer"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          <span>{t.whatifView.resetBtn}</span>
        </button>
      </div>

      {/* Main Simulation Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-7 bg-white p-5 sm:p-6 rounded-xl border border-slate-200/90 shadow-[0_1px_2px_rgba(0,0,0,0.03)] space-y-5">
          <div className="border-b border-slate-100 pb-3">
            <h3 className="text-sm font-semibold text-slate-900">
              Scenario Levers &amp; Price Inputs
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Enter custom prices and quantities for{' '}
              <strong className="text-slate-800">
                {language === 'hi'
                  ? selectedProduct.nameHi
                  : language === 'kn'
                  ? selectedProduct.nameKn
                  : selectedProduct.name}
              </strong>
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label
                htmlFor="whatif-selling-price"
                className="flex items-center justify-between text-xs font-medium text-slate-700"
              >
                <span>{t.whatifView.sliderPrice}</span>
                <span className="text-[11px] font-mono text-slate-400">
                  Current: ₹{selectedProduct.sellingPrice}
                </span>
              </label>
              <div className="flex items-center rounded-lg border border-slate-200 bg-white focus-within:border-[#073F35] focus-within:ring-1 focus-within:ring-[#073F35]/20 transition-all overflow-hidden">
                <span className="px-3 py-2 bg-slate-50 border-r border-slate-200 text-xs font-mono font-semibold text-slate-500 select-none">
                  ₹
                </span>
                <input
                  id="whatif-selling-price"
                  type="number"
                  min={0}
                  step={1}
                  value={sellingPriceInput}
                  onChange={(e) => handleSellingPriceChange(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono font-semibold text-slate-900 tabular-nums focus:outline-none bg-transparent"
                />
                <span className="pr-3 text-[11px] font-mono text-slate-400 whitespace-nowrap select-none">
                  / unit
                </span>
              </div>
              <p className="text-[11px] text-slate-400 font-mono">
                Cost: ₹{selectedProduct.costPrice} · MRP: ₹{selectedProduct.basePrice} · Break-even: ₹
                {breakEvenPrice}
              </p>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="whatif-discount"
                className="flex items-center justify-between text-xs font-medium text-slate-700"
              >
                <span>{t.whatifView.sliderDiscount}</span>
                <span className="text-[11px] font-mono text-slate-400">
                  Current: {selectedProduct.discountPercent}%
                </span>
              </label>
              <div className="flex items-center rounded-lg border border-slate-200 bg-white focus-within:border-[#073F35] focus-within:ring-1 focus-within:ring-[#073F35]/20 transition-all overflow-hidden">
                <input
                  id="whatif-discount"
                  type="number"
                  min={0}
                  max={100}
                  step={1}
                  value={discountPercentInput}
                  onChange={(e) => handleDiscountChange(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono font-semibold text-slate-900 tabular-nums focus:outline-none bg-transparent"
                />
                <span className="px-3 py-2 bg-slate-50 border-l border-slate-200 text-xs font-mono font-semibold text-slate-500 select-none">
                  % OFF
                </span>
              </div>
              <p className="text-[11px] text-slate-400 font-mono">
                {simDiscount === 0
                  ? 'Full MRP pricing (no discount)'
                  : `Auto-synced with ₹${simPrice} selling price`}
              </p>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="whatif-orders"
                className="flex items-center justify-between text-xs font-medium text-slate-700"
              >
                <span>Expected Monthly Orders</span>
                <span className="text-[11px] font-mono text-slate-400">
                  Baseline: {currentOrders}
                </span>
              </label>
              <div className="flex items-center rounded-lg border border-slate-200 bg-white focus-within:border-[#073F35] focus-within:ring-1 focus-within:ring-[#073F35]/20 transition-all overflow-hidden">
                <input
                  id="whatif-orders"
                  type="number"
                  min={0}
                  step={1}
                  value={expectedOrdersInput}
                  onChange={(e) => handleOrdersChange(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono font-semibold text-slate-900 tabular-nums focus:outline-none bg-transparent"
                />
                <span className="px-3 py-2 bg-slate-50 border-l border-slate-200 text-xs font-mono font-medium text-slate-500 select-none">
                  orders
                </span>
              </div>
              <p className="text-[11px] text-slate-400 font-mono">
                {ordersDeltaPct === 0
                  ? 'Matches current 30-day order volume'
                  : `${ordersDeltaPct > 0 ? '+' : ''}${ordersDeltaPct}% vs baseline (${currentOrders} orders)`}
              </p>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="whatif-shipping"
                className="flex items-center justify-between text-xs font-medium text-slate-700"
              >
                <span>{t.whatifView.sliderShipping}</span>
                <span className="text-[11px] font-mono text-slate-400">Avg: ₹100</span>
              </label>
              <div className="flex items-center rounded-lg border border-slate-200 bg-white focus-within:border-[#073F35] focus-within:ring-1 focus-within:ring-[#073F35]/20 transition-all overflow-hidden">
                <span className="px-3 py-2 bg-slate-50 border-r border-slate-200 text-xs font-mono font-semibold text-slate-500 select-none">
                  ₹
                </span>
                <input
                  id="whatif-shipping"
                  type="number"
                  min={0}
                  step={1}
                  value={shippingCostInput}
                  onChange={(e) => handleShippingChange(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono font-semibold text-slate-900 tabular-nums focus:outline-none bg-transparent"
                />
                <span className="pr-3 text-[11px] font-mono text-slate-400 whitespace-nowrap select-none">
                  / parcel
                </span>
              </div>
              <p className="text-[11px] text-slate-400 font-mono">
                Standard range: ₹60 (Local) – ₹180 (Air / Remote)
              </p>
            </div>
          </div>

          <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200/70 flex flex-wrap items-center justify-between gap-3 text-xs">
            <div className="flex items-center gap-4">
              <div>
                <span className="text-slate-400 block text-[10px] uppercase font-semibold">
                  Vendor Cost
                </span>
                <span className="font-mono font-semibold text-slate-800">
                  ₹{selectedProduct.costPrice}
                </span>
              </div>
              <div className="h-6 w-px bg-slate-200" />
              <div>
                <span className="text-slate-400 block text-[10px] uppercase font-semibold">
                  Projected Revenue
                </span>
                <span className="font-mono font-semibold text-slate-800 tabular-nums">
                  ₹{(simOrders * simPrice).toLocaleString('en-IN')}
                </span>
              </div>
              <div className="h-6 w-px bg-slate-200" />
              <div>
                <span className="text-slate-400 block text-[10px] uppercase font-semibold">
                  Net Margin %
                </span>
                <span
                  className={`font-mono font-semibold tabular-nums ${
                    simPrice > 0 && netPerPiece >= 0 ? 'text-emerald-700' : 'text-rose-700'
                  }`}
                >
                  {simPrice > 0 ? `${Math.round((netPerPiece / simPrice) * 100)}%` : '0%'}
                </span>
              </div>
            </div>
            <span className="text-[11px] text-slate-500">Updates live as you type</span>
          </div>
        </div>

        {/* Right 5 cols: Operational Outcome Card */}
        <div className="lg:col-span-5 bg-white rounded-xl border border-slate-200/90 shadow-[0_1px_2px_rgba(0,0,0,0.03)] p-5 sm:p-6 space-y-5">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <div>
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
                Simulation Outcome
              </span>
              <h4 className="text-sm font-semibold text-slate-900 mt-0.5">
                Financial Impact Comparison
              </h4>
            </div>
            <span className="text-[11px] font-mono text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded">
              Live Projection
            </span>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="p-3 rounded-lg bg-slate-50 border border-slate-200/70">
              <span className="text-[10px] text-slate-500 uppercase font-semibold block">
                {t.whatifView.currentResult}
              </span>
              <p
                className={`text-lg font-bold mt-1 tabular-nums ${
                  currentProfit >= 0 ? 'text-slate-900' : 'text-rose-700'
                }`}
              >
                {currentProfit >= 0
                  ? `₹${currentProfit.toLocaleString('en-IN')}`
                  : `-₹${Math.abs(currentProfit).toLocaleString('en-IN')}`}
              </p>
              <span className="text-[11px] text-slate-500 block mt-0.5">
                {currentOrders} orders @ ₹{selectedProduct.sellingPrice}
              </span>
            </div>

            <div className="p-3 rounded-lg bg-[#073F35]/5 border border-[#073F35]/20">
              <span className="text-[10px] text-[#073F35] uppercase font-bold block">
                {t.whatifView.expectedResult}
              </span>
              <p
                className={`text-lg font-bold mt-1 tabular-nums ${
                  simProfit >= 0 ? 'text-[#073F35]' : 'text-rose-700'
                }`}
              >
                {simProfit >= 0
                  ? `₹${simProfit.toLocaleString('en-IN')}`
                  : `-₹${Math.abs(simProfit).toLocaleString('en-IN')}`}
              </p>
              <span className="text-[11px] text-slate-600 block mt-0.5">
                {simOrders} orders @ ₹{simPrice}
              </span>
            </div>
          </div>

          <div
            className={`p-4 rounded-lg border ${
              profitDifference >= 0
                ? 'bg-emerald-50/60 border-emerald-200 text-emerald-950'
                : 'bg-rose-50/60 border-rose-200 text-rose-950'
            }`}
          >
            <div className="text-xs font-medium text-slate-600">
              {t.whatifView.profitDifference}
            </div>
            <div
              className={`text-2xl font-bold mt-1 tabular-nums ${
                profitDifference >= 0 ? 'text-emerald-700' : 'text-rose-700'
              }`}
            >
              {profitDifference >= 0
                ? `+₹${profitDifference.toLocaleString('en-IN')}`
                : `-₹${Math.abs(profitDifference).toLocaleString('en-IN')}`}
            </div>
            <p className="text-[11px] text-slate-600 mt-1 leading-relaxed">
              {profitDifference >= 0
                ? 'Projected to improve monthly profit contribution for this SKU.'
                : 'This pricing configuration will reduce your net monthly earnings.'}
            </p>
          </div>

          <div className="space-y-1.5 text-xs text-slate-600 bg-slate-50 p-3 rounded-lg border border-slate-100">
            <div className="flex justify-between">
              <span>Unit Selling Price:</span>
              <span className="font-mono font-medium text-slate-900">₹{simPrice}</span>
            </div>
            <div className="flex justify-between">
              <span>Vendor Cost:</span>
              <span className="font-mono text-slate-500">-₹{selectedProduct.costPrice}</span>
            </div>
            <div className="flex justify-between">
              <span>Est. Courier Freight:</span>
              <span className="font-mono text-slate-500">-₹{simShipping}</span>
            </div>
            <div className="flex justify-between">
              <span>Marketplace Commission (~12%):</span>
              <span className="font-mono text-slate-500">-₹{estimatedMarketplaceFee}</span>
            </div>
            <div className="flex justify-between border-t border-slate-200 pt-1 font-semibold text-slate-900">
              <span>Net Margin Per Piece:</span>
              <span
                className={`font-mono tabular-nums ${
                  netPerPiece >= 0 ? 'text-emerald-700' : 'text-rose-700'
                }`}
              >
                {netPerPiece >= 0 ? `₹${netPerPiece}` : `-₹${Math.abs(netPerPiece)}`}
              </span>
            </div>
          </div>

          <button
            onClick={handleApplyToStore}
            disabled={applying}
            type="button"
            className="w-full py-2.5 px-4 rounded-lg bg-[#073F35] hover:bg-[#0B5145] disabled:opacity-60 text-white font-semibold text-xs transition-colors flex items-center justify-center gap-2 cursor-pointer shadow-xs"
          >
            <CheckCircle2 className="w-4 h-4 text-[#28B99B]" />
            <span>{applying ? 'Saving to Store...' : 'Apply Scenario to Store Plan'}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
