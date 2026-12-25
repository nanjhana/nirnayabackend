import React, { useState, useEffect, useMemo } from 'react';
import { useApp } from '../context/AppContext';
import { apiFetch } from '../lib/api';
import {
  CHANNEL_FEE_RATES,
  runAdaptiveRLPricing,
  simulateDynamicPrice,
} from '../services/dynamicPricing';
import {
  RefreshCw,
  CheckCircle2,
  Sparkles,
  AlertTriangle,
  Loader2,
  Sliders,
  RotateCcw,
  Zap,
  ArrowRight,
} from 'lucide-react';
import { AiTextRenderer } from '../components/AiTextRenderer';
import {
  ComposedChart,
  Bar,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  ReferenceLine,
} from 'recharts';

type PricingChannel = 'amazon' | 'flipkart' | 'meesho' | 'direct';

export const WhatIfView: React.FC = () => {
  const { products, updateProduct, language, t, addToast, triggerConfetti, setCurrentTab, user } =
    useApp();

  const [selectedSku, setSelectedSku] = useState('');
  const [sellingPriceInput, setSellingPriceInput] = useState('0');
  const [discountPercentInput, setDiscountPercentInput] = useState('0');
  const [expectedOrdersInput, setExpectedOrdersInput] = useState('0');
  const [shippingCostInput, setShippingCostInput] = useState('100');
  const [competitorPriceInput, setCompetitorPriceInput] = useState('0');
  const [elasticityInput, setElasticityInput] = useState('-1.4');
  const [pricingChannel, setPricingChannel] = useState<PricingChannel>('amazon');
  const [applying, setApplying] = useState(false);

  const [aiVerdict, setAiVerdict] = useState<string | null>(null);
  const [aiError, setAiError] = useState<string | null>(null);
  const [aiLoading, setAiLoading] = useState(false);

  const selectedProduct = products.find((p) => p.sku === selectedSku) || products[0];

  useEffect(() => {
    setSelectedSku('');
    setAiVerdict(null);
    setAiError(null);
  }, [user.email]);

  useEffect(() => {
    setAiVerdict(null);
    setAiError(null);
  }, [language]);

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
      setCompetitorPriceInput(String(Math.round(target.sellingPrice * 1.03)));
      setElasticityInput(target.category.toLowerCase().includes('access') ? '-1.7' : '-1.4');
      setShippingCostInput('100');
      setAiVerdict(null);
      setAiError(null);
    }
  }, [products, selectedSku]);

  const feeRate = CHANNEL_FEE_RATES[pricingChannel];

  const rlResult = useMemo(() => {
    if (!selectedProduct) return null;
    const compPrice = Math.max(0, Number(competitorPriceInput) || selectedProduct.sellingPrice);
    const elast = Math.min(-0.3, Math.max(-3.0, Number(elasticityInput) || -1.4));
    const ship = Math.max(0, Number(shippingCostInput) || 100);
    return runAdaptiveRLPricing({
      id: selectedProduct.id,
      costPrice: selectedProduct.costPrice,
      shippingCost: ship,
      currentPrice: selectedProduct.sellingPrice,
      basePrice: selectedProduct.basePrice,
      marketplaceFeeRate: feeRate,
      demandElasticity: elast,
      competitorPrice: compPrice > 0 ? compPrice : undefined,
      currentOrders: Math.max(1, selectedProduct.monthlySales),
      returnRatePct: selectedProduct.returnRate,
      maxDiscountPct: user.guardrails.maxDiscount,
      minMarginFloorPct: user.guardrails.minMarginFloor,
    });
  }, [selectedProduct, competitorPriceInput, elasticityInput, shippingCostInput, feeRate, user.guardrails]);

  if (!selectedProduct || !rlResult) {
    return (
      <div className="bg-white rounded-xl p-10 text-center border border-slate-200/90 space-y-3">
        <Sliders className="w-8 h-8 text-slate-300 mx-auto" />
        <h2 className="text-base font-bold text-slate-900">Adaptive RL Pricing Requires a SKU</h2>
        <p className="text-xs text-slate-500 max-w-md mx-auto">
          Add a product SKU or import your catalog CSV first to run reinforcement-learning dynamic pricing simulations.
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
  const compPrice = Math.max(0, Number(competitorPriceInput) || selectedProduct.sellingPrice);
  const elast = Math.min(-0.3, Math.max(-3.0, Number(elasticityInput) || -1.4));

  const currentOrders = selectedProduct.monthlySales;
  const currentProfit = selectedProduct.profit;

  const simEval = simulateDynamicPrice(
    {
      id: selectedProduct.id,
      costPrice: selectedProduct.costPrice,
      shippingCost: simShipping,
      currentPrice: selectedProduct.sellingPrice,
      basePrice: selectedProduct.basePrice,
      marketplaceFeeRate: feeRate,
      demandElasticity: elast,
      competitorPrice: compPrice > 0 ? compPrice : undefined,
      currentOrders: Math.max(1, currentOrders),
      returnRatePct: selectedProduct.returnRate,
      maxDiscountPct: user.guardrails.maxDiscount,
      minMarginFloorPct: user.guardrails.minMarginFloor,
    },
    selectedProduct.sellingPrice > 0
      ? (simPrice - selectedProduct.sellingPrice) / selectedProduct.sellingPrice
      : 0
  );

  const estimatedMarketplaceFee = Math.round(simPrice * feeRate);
  const netPerPiece = Math.round(simPrice - selectedProduct.costPrice - simShipping - estimatedMarketplaceFee);
  const simProfit = netPerPiece * simOrders;
  const profitDifference = simProfit - currentProfit;
  const breakEvenPrice = simEval.breakEvenPrice;
  const ordersDeltaPct =
    currentOrders > 0 ? Math.round(((simOrders - currentOrders) / currentOrders) * 100) : 0;

  const handleSelectProduct = (sku: string) => {
    setSelectedSku(sku);
    const prod = products.find((p) => p.sku === sku);
    if (prod) {
      setSellingPriceInput(String(prod.sellingPrice));
      setDiscountPercentInput(String(prod.discountPercent));
      setExpectedOrdersInput(String(prod.monthlySales));
      setCompetitorPriceInput(String(Math.round(prod.sellingPrice * 1.03)));
      setElasticityInput(prod.category.toLowerCase().includes('access') ? '-1.7' : '-1.4');
      setShippingCostInput('100');
      setAiVerdict(null);
      setAiError(null);
    }
  };

  const handleRunRLOptimize = () => {
    const opt = rlResult.optimal;
    setSellingPriceInput(String(opt.recommendedPrice));
    setExpectedOrdersInput(String(opt.expectedOrders));
    if (selectedProduct.basePrice > 0) {
      const impliedDisc = Math.max(
        0,
        Math.min(
          100,
          Math.round(((selectedProduct.basePrice - opt.recommendedPrice) / selectedProduct.basePrice) * 100)
        )
      );
      setDiscountPercentInput(String(impliedDisc));
    }
    addToast(
      `RL Policy selected ₹${opt.recommendedPrice} (${opt.actionTaken}) — expected ${opt.expectedOrders} orders at ${opt.netMarginPct}% margin.`,
      'success'
    );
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
    const priceChangePct =
      selectedProduct.sellingPrice > 0
        ? (sanitized - selectedProduct.sellingPrice) / selectedProduct.sellingPrice
        : 0;
    const compEffect =
      compPrice > 0 ? -0.35 * ((sanitized - compPrice) / compPrice) : 0;
    const projectedOrders = Math.max(
      1,
      Math.round(currentOrders * Math.max(0.2, Math.min(2.1, 1 + elast * priceChangePct + compEffect)))
    );
    setExpectedOrdersInput(String(projectedOrders));
  };

  const handleDiscountChange = (raw: string) => {
    if (raw === '') {
      setDiscountPercentInput('');
      return;
    }
    const clamped = Math.max(0, Math.min(100, parseInt(raw, 10) || 0));
    setDiscountPercentInput(String(clamped));
    const computedPrice = Math.round(selectedProduct.basePrice * (1 - clamped / 100));
    handleSellingPriceChange(String(computedPrice));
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
          <p className="text-xs text-slate-500 mt-0.5">
            Adaptive Q-learning pricing simulator using demand elasticity, competitor pricing &amp; channel-dynamic fees
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
          <button
            type="button"
            onClick={handleRunRLOptimize}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-[#073F35] hover:bg-[#0B5145] text-white text-xs font-semibold cursor-pointer"
          >
            <Zap className="w-3.5 h-3.5 text-[#28B99B]" />
            <span>Optimize with RL</span>
          </button>

          <button
            type="button"
            onClick={handleAiCheck}
            disabled={aiLoading}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-white hover:bg-slate-50 border border-slate-200 text-xs font-semibold text-slate-800 cursor-pointer disabled:opacity-60"
          >
            {aiLoading ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin text-[#28B99B]" />
            ) : (
              <Sparkles className="w-3.5 h-3.5 text-[#28B99B]" />
            )}
            <span>{aiLoading ? 'Checking...' : 'AI Guardrail Check'}</span>
          </button>
        </div>
      </div>

      {aiError && (
        <div className="p-4 bg-rose-50 border border-rose-200 text-rose-900 text-xs flex items-start justify-between gap-3">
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
        <div className="p-4 bg-emerald-50/60 border border-emerald-200 text-slate-800 text-xs space-y-2">
          <div className="flex items-center gap-1.5 font-bold text-[#073F35]">
            <Sparkles className="w-3.5 h-3.5 text-[#28B99B]" />
            <span>Nirnaya Scenario Verdict ({selectedProduct.sku})</span>
          </div>
          <AiTextRenderer text={aiVerdict} />
        </div>
      )}

      {/* Product & Channel Selector Bar */}
      <div className="bg-white p-4 border border-slate-200/90 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2">
            <span className="text-xs font-semibold text-slate-700">Product:</span>
            <select
              value={selectedProduct.sku}
              onChange={(e) => handleSelectProduct(e.target.value)}
              className="text-xs font-medium text-slate-900 bg-slate-50 border border-slate-200 px-3 py-1.5 focus:bg-white focus:outline-none focus:border-[#073F35]"
            >
              {products.map((p) => (
                <option key={p.sku} value={p.sku}>
                  {p.sku} — {p.name}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-1 bg-slate-100 p-0.5 text-xs">
            {(['amazon', 'flipkart', 'meesho', 'direct'] as PricingChannel[]).map((ch) => (
              <button
                key={ch}
                type="button"
                onClick={() => setPricingChannel(ch)}
                className={`px-2.5 py-1 capitalize font-medium cursor-pointer transition-colors ${
                  pricingChannel === ch
                    ? 'bg-[#073F35] text-white'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {ch} ({(CHANNEL_FEE_RATES[ch] * 100).toFixed(ch === 'amazon' || ch === 'meesho' ? 0 : 1)}%)
              </button>
            ))}
          </div>
        </div>

        <button
          onClick={() => handleSelectProduct(selectedProduct.sku)}
          type="button"
          className="text-xs text-slate-500 hover:text-slate-900 flex items-center gap-1.5 self-start lg:self-auto cursor-pointer"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          <span>{t.whatifView.resetBtn}</span>
        </button>
      </div>

      {/* Main Simulation Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-7 space-y-5">
          {/* RL Parameters & Levers */}
          <div className="bg-white p-5 sm:p-6 border border-slate-200/90 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-sm font-semibold text-slate-900">
                  Adaptive Price &amp; Market Elasticity Levers
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  State bucket:{' '}
                  <span className="font-mono text-[#073F35] font-semibold">{rlResult.optimal.stateKey}</span>{' '}
                  · {rlResult.episodesTrained} Q-learning updates
                </p>
              </div>
              {/* Visual Merchandising Cue: Higher reference price LEFT, simulated/sale price RIGHT */}
              <div className="flex items-center gap-2 text-xs tabular-nums bg-slate-50 border border-slate-200 px-3 py-1.5">
                <span className="text-slate-400">MRP</span>
                <del className="font-mono text-slate-400">₹{selectedProduct.basePrice}</del>
                <ArrowRight className="w-3 h-3 text-slate-400" />
                <span className="font-mono font-bold text-[#073F35] text-sm">₹{simPrice}</span>
                {simDiscount > 0 && (
                  <span className="text-[11px] font-semibold text-[#28B99B]">({simDiscount}% off)</span>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label
                  htmlFor="whatif-selling-price"
                  className="flex items-center justify-between text-xs font-medium text-slate-700"
                >
                  <span>{t.whatifView.sliderPrice}</span>
                  <span className="text-[11px] font-mono text-slate-400">
                    RL Optimal: ₹{rlResult.optimal.recommendedPrice}
                  </span>
                </label>
                <div className="flex items-center border border-slate-200 bg-white focus-within:border-[#073F35] overflow-hidden">
                  <span className="px-3 py-2 bg-slate-50 border-r border-slate-200 text-xs font-mono font-semibold text-slate-500">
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
                </div>
                <p className="text-[11px] text-slate-400 font-mono">
                  Cost ₹{selectedProduct.costPrice} · Break-even ₹{breakEvenPrice}
                </p>
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="whatif-discount"
                  className="flex items-center justify-between text-xs font-medium text-slate-700"
                >
                  <span>{t.whatifView.sliderDiscount}</span>
                  <span className="text-[11px] font-mono text-slate-400">
                    Cap: {user.guardrails.maxDiscount}%
                  </span>
                </label>
                <div className="flex items-center border border-slate-200 bg-white focus-within:border-[#073F35] overflow-hidden">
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
                  <span className="px-3 py-2 bg-slate-50 border-l border-slate-200 text-xs font-mono font-semibold text-slate-500">
                    % OFF
                  </span>
                </div>
                <p className="text-[11px] text-slate-400 font-mono">
                  Margin floor guardrail: {user.guardrails.minMarginFloor}%
                </p>
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="whatif-competitor"
                  className="flex items-center justify-between text-xs font-medium text-slate-700"
                >
                  <span>Competitor Market Price</span>
                  <span className="text-[11px] font-mono text-slate-400">
                    Gap: {simEval.competitorGapPct > 0 ? `+${simEval.competitorGapPct}%` : `${simEval.competitorGapPct}%`}
                  </span>
                </label>
                <div className="flex items-center border border-slate-200 bg-white focus-within:border-[#073F35] overflow-hidden">
                  <span className="px-3 py-2 bg-slate-50 border-r border-slate-200 text-xs font-mono font-semibold text-slate-500">
                    ₹
                  </span>
                  <input
                    id="whatif-competitor"
                    type="number"
                    min={0}
                    step={1}
                    value={competitorPriceInput}
                    onChange={(e) => setCompetitorPriceInput(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono font-semibold text-slate-900 tabular-nums focus:outline-none bg-transparent"
                  />
                </div>
                <p className="text-[11px] text-slate-400">Adjusts conversion penalty/boost dynamically</p>
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="whatif-elasticity"
                  className="flex items-center justify-between text-xs font-medium text-slate-700"
                >
                  <span>Demand Elasticity (ε)</span>
                  <span className="text-[11px] font-mono font-semibold text-[#073F35]">
                    {elast.toFixed(1)}
                  </span>
                </label>
                <input
                  id="whatif-elasticity"
                  type="range"
                  min={-2.8}
                  max={-0.4}
                  step={0.1}
                  value={elast}
                  onChange={(e) => setElasticityInput(e.target.value)}
                  className="w-full accent-[#073F35] mt-2 cursor-pointer"
                />
                <div className="flex justify-between text-[10px] text-slate-400">
                  <span>Price-sensitive (-2.8)</span>
                  <span>Inelastic (-0.4)</span>
                </div>
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="whatif-orders"
                  className="flex items-center justify-between text-xs font-medium text-slate-700"
                >
                  <span>Projected Monthly Orders</span>
                  <span className="text-[11px] font-mono text-slate-400">
                    {ordersDeltaPct >= 0 ? `+${ordersDeltaPct}%` : `${ordersDeltaPct}%`} vs base
                  </span>
                </label>
                <div className="flex items-center border border-slate-200 bg-white focus-within:border-[#073F35] overflow-hidden">
                  <input
                    id="whatif-orders"
                    type="number"
                    min={0}
                    step={1}
                    value={expectedOrdersInput}
                    onChange={(e) => handleOrdersChange(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono font-semibold text-slate-900 tabular-nums focus:outline-none bg-transparent"
                  />
                  <span className="px-3 py-2 bg-slate-50 border-l border-slate-200 text-xs font-mono text-slate-500">
                    orders
                  </span>
                </div>
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="whatif-shipping"
                  className="flex items-center justify-between text-xs font-medium text-slate-700"
                >
                  <span>{t.whatifView.sliderShipping}</span>
                  <span className="text-[11px] font-mono text-slate-400">
                    Return rate: {selectedProduct.returnRate}%
                  </span>
                </label>
                <div className="flex items-center border border-slate-200 bg-white focus-within:border-[#073F35] overflow-hidden">
                  <span className="px-3 py-2 bg-slate-50 border-r border-slate-200 text-xs font-mono font-semibold text-slate-500">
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
                </div>
              </div>
            </div>
          </div>

          {/* Interactive RL Reward Curve (Dynamic visual element) */}
          <div className="bg-white p-5 border border-slate-200/90 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-semibold text-slate-900">
                  RL Profit-Reward Curve by Price Move
                </h3>
                <p className="text-xs text-slate-500">
                  Bellman Q-value reward accounting for elasticity, competitor gap &amp; guardrails
                </p>
              </div>
              <span className="text-[11px] font-mono font-semibold text-[#073F35] bg-[#BCEBDD]/50 px-2 py-0.5 self-start sm:self-auto">
                Optimal: ₹{rlResult.optimal.recommendedPrice} ({rlResult.optimal.actionTaken})
              </span>
            </div>

            <div className="h-56 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart data={rlResult.curve} margin={{ top: 8, right: 12, left: -8, bottom: 0 }}>
                  <XAxis
                    dataKey="price"
                    tickFormatter={(v) => `₹${v}`}
                    tick={{ fontSize: 11, fill: '#64748B' }}
                    stroke="#E2E8F0"
                  />
                  <YAxis tick={{ fontSize: 11, fill: '#64748B' }} stroke="#E2E8F0" />
                  <Tooltip
                    formatter={(val: unknown, name: unknown) => [
                      name === 'expectedOrders'
                        ? `${val} orders`
                        : `₹${Number(val).toLocaleString('en-IN')}`,
                      name === 'profit'
                        ? 'Projected Profit'
                        : name === 'qValue'
                        ? 'RL Reward (Q)'
                        : 'Expected Orders',
                    ]}
                    labelFormatter={(lbl) => `Simulated Price: ₹${lbl}`}
                    contentStyle={{
                      backgroundColor: '#0F172A',
                      color: '#fff',
                      borderRadius: '0px',
                      fontSize: '12px',
                      border: 'none',
                    }}
                  />
                  <ReferenceLine
                    x={rlResult.optimal.recommendedPrice}
                    stroke="#28B99B"
                    strokeDasharray="3 3"
                  />
                  <Bar dataKey="profit" fill="#073F35" opacity={0.85} />
                  <Line type="monotone" dataKey="qValue" stroke="#F18D78" strokeWidth={2} dot={{ r: 3 }} />
                </ComposedChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>

        {/* Right 5 cols: Vertical Outcome Comparison (Grewal et al. 2017) */}
        <div className="lg:col-span-5 bg-white border border-slate-200/90 p-5 sm:p-6 space-y-4">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <div>
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
                Vertical Price Comparison
              </span>
              <h4 className="text-sm font-semibold text-slate-900 mt-0.5">
                Current vs. Simulated Impact
              </h4>
            </div>
            <span
              className={`text-[11px] font-mono px-2 py-0.5 font-semibold ${
                simEval.respectsGuardrails
                  ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                  : 'bg-amber-50 text-amber-800 border border-amber-200'
              }`}
            >
              {simEval.respectsGuardrails ? 'Guardrail OK' : 'Guardrail Alert'}
            </span>
          </div>

          {/* Vertical Stack Comparison */}
          <div className="space-y-2.5">
            <div className="p-3.5 bg-slate-50 border border-slate-200/70 flex items-center justify-between">
              <div>
                <span className="text-[10px] text-slate-500 uppercase font-semibold block">
                  {t.whatifView.currentResult}
                </span>
                <span className="text-xs text-slate-500 mt-0.5 block">
                  {currentOrders} orders · <del>₹{selectedProduct.basePrice}</del> → ₹{selectedProduct.sellingPrice}
                </span>
              </div>
              <p
                className={`text-lg font-bold tabular-nums ${
                  currentProfit >= 0 ? 'text-slate-900' : 'text-rose-700'
                }`}
              >
                {currentProfit >= 0
                  ? `₹${currentProfit.toLocaleString('en-IN')}`
                  : `-₹${Math.abs(currentProfit).toLocaleString('en-IN')}`}
              </p>
            </div>

            <div className="p-3.5 bg-[#073F35]/5 border border-[#073F35]/25 flex items-center justify-between">
              <div>
                <span className="text-[10px] text-[#073F35] uppercase font-bold block">
                  {t.whatifView.expectedResult}
                </span>
                <span className="text-xs text-slate-600 mt-0.5 block">
                  {simOrders} orders · <del className="text-slate-400">₹{selectedProduct.basePrice}</del> →{' '}
                  <strong className="text-[#073F35]">₹{simPrice}</strong>
                </span>
              </div>
              <p
                className={`text-lg font-bold tabular-nums ${
                  simProfit >= 0 ? 'text-[#073F35]' : 'text-rose-700'
                }`}
              >
                {simProfit >= 0
                  ? `₹${simProfit.toLocaleString('en-IN')}`
                  : `-₹${Math.abs(simProfit).toLocaleString('en-IN')}`}
              </p>
            </div>

            <div className="p-3.5 bg-emerald-50/50 border border-emerald-200 flex items-center justify-between">
              <div>
                <span className="text-[10px] text-emerald-800 uppercase font-bold block">
                  RL Policy Recommendation
                </span>
                <span className="text-xs text-slate-600 mt-0.5 block">
                  {rlResult.optimal.expectedOrders} orders · {rlResult.optimal.netMarginPct}% net margin
                </span>
              </div>
              <div className="text-right">
                <span className="text-sm font-bold text-[#073F35] tabular-nums block">
                  ₹{rlResult.optimal.recommendedPrice}
                </span>
                <span className="text-[10px] font-mono text-emerald-700">
                  {rlResult.optimal.actionTaken}
                </span>
              </div>
            </div>
          </div>

          <div
            className={`p-4 border ${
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
          </div>

          <div className="space-y-1.5 text-xs text-slate-600 bg-slate-50 p-3 border border-slate-100">
            <div className="flex justify-between">
              <span>Simulated Sale Price:</span>
              <span className="font-mono font-medium text-slate-900">
                <del className="text-slate-400 mr-1.5">₹{selectedProduct.basePrice}</del>
                ₹{simPrice}
              </span>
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
              <span>
                {pricingChannel.toUpperCase()} Fee ({rlResult.channelFeeRatePct}%):
              </span>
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
            className="w-full py-2.5 px-4 bg-[#073F35] hover:bg-[#0B5145] disabled:opacity-60 text-white font-semibold text-xs transition-colors flex items-center justify-center gap-2 cursor-pointer"
          >
            <CheckCircle2 className="w-4 h-4 text-[#28B99B]" />
            <span>{applying ? 'Saving to Store...' : 'Apply Scenario to Store Plan'}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
