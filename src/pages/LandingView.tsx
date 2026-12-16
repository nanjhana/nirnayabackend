import React, { useState } from 'react';
import { useApp } from '../context/AppContext';
import {
  Sparkles,
  ArrowRight,
  RotateCcw,
  DollarSign,
  Package,
} from 'lucide-react';

export const LandingView: React.FC = () => {
  const { loginDemo, setShowAuthModal, setAuthModalMode, language, setLanguage, t, addToast } = useApp();
  const [launching, setLaunching] = useState(false);

  const handleLaunchDemo = async (sellerKey: 'angel' | 'apex') => {
    setLaunching(true);
    try {
      await loginDemo(sellerKey);
    } catch {
      addToast('Unable to launch demo store. Please try signing in.', 'error');
    } finally {
      setLaunching(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F8F7F2] text-slate-900 selection:bg-[#BCEBDD] selection:text-[#073F35]">
      {/* Top minimal header */}
      <header className="border-b border-slate-200/80 bg-white/80 backdrop-blur-md sticky top-0 z-30">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-3.5 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5 shrink-0">
            <div className="w-8 h-8 rounded-lg bg-[#073F35] flex items-center justify-center text-[#28B99B] shadow-xs">
              <Sparkles className="w-4 h-4" />
            </div>
            <span className="font-bold text-base tracking-tight text-slate-900 whitespace-nowrap">
              {t.appName}
            </span>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <div className="flex items-center bg-slate-100 p-0.5 rounded-lg text-xs font-medium text-slate-600">
              {(['en', 'hi', 'kn'] as const).map((l) => (
                <button
                  key={l}
                  onClick={() => setLanguage(l)}
                  className={`px-2 py-1 rounded transition-colors cursor-pointer whitespace-nowrap ${
                    language === l
                      ? 'bg-white text-slate-900 shadow-xs font-semibold'
                      : 'hover:text-slate-900'
                  }`}
                >
                  {l === 'en' ? 'English' : l === 'hi' ? 'हिंदी' : 'ಕನ್ನಡ'}
                </button>
              ))}
            </div>

            <button
              onClick={() => {
                setAuthModalMode('signin');
                setShowAuthModal(true);
              }}
              type="button"
              className="px-3.5 py-1.5 rounded-lg bg-[#073F35] hover:bg-[#0B5145] text-white text-xs font-semibold transition-colors cursor-pointer shadow-xs whitespace-nowrap"
            >
              {t.auth.signIn}
            </button>
          </div>
        </div>
      </header>

      {/* Hero Section */}
      <section className="max-w-4xl mx-auto px-4 pt-16 pb-14 text-center">
        <p className="text-xs font-semibold text-emerald-800 tracking-wide mb-3">
          Decision-Support System for Small E-Commerce Sellers
        </p>

        <h1 className="text-4xl sm:text-5xl md:text-6xl font-extrabold text-slate-950 tracking-tight leading-[1.1] text-balance">
          Turn Data Into Decisions.
        </h1>

        <p className="max-w-2xl mx-auto text-base sm:text-lg text-slate-600 mt-5 leading-relaxed">
          Stop guessing. Nirnaya continuously analyzes your sales, inventory, returns, courier fees, and discounts from Amazon, Meesho & Flipkart to answer three essential questions:
        </p>

        <div className="flex flex-wrap items-center justify-center gap-3 my-6 text-xs font-medium text-slate-600">
          <span>{t.threeQuestions.q1}</span>
          <span aria-hidden="true">·</span>
          <span>{t.threeQuestions.q2}</span>
          <span aria-hidden="true">·</span>
          <span className="font-semibold text-[#073F35]">{t.threeQuestions.q3}</span>
        </div>

        {/* CTA Buttons */}
        <div className="flex flex-col sm:flex-row items-center justify-center gap-3 mt-8">
          <button
            onClick={() => handleLaunchDemo('angel')}
            disabled={launching}
            type="button"
            className="w-full sm:w-auto py-2.5 px-6 rounded-lg bg-[#073F35] hover:bg-[#0B5145] disabled:opacity-60 text-white font-semibold text-xs sm:text-sm shadow-xs transition-colors flex items-center justify-center gap-2 cursor-pointer"
          >
            <span>Launch Seller 1 (Angel's Wardrobe)</span>
            <ArrowRight className="w-4 h-4 text-[#28B99B]" />
          </button>

          <button
            onClick={() => handleLaunchDemo('apex')}
            disabled={launching}
            type="button"
            className="w-full sm:w-auto py-2.5 px-5 rounded-lg bg-white hover:bg-slate-50 text-slate-800 border border-slate-200 font-semibold text-xs sm:text-sm shadow-xs transition-colors cursor-pointer"
          >
            Launch Seller 2 (Apex Tech)
          </button>

          <button
            onClick={() => {
              setAuthModalMode('signup');
              setShowAuthModal(true);
            }}
            type="button"
            className="w-full sm:w-auto py-2.5 px-5 rounded-lg bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 font-semibold text-xs sm:text-sm transition-colors cursor-pointer"
          >
            {t.auth.signUp}
          </button>
        </div>
      </section>

      {/* Feature Pillars Grid */}
      <section className="max-w-6xl mx-auto px-4 pb-20">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="bg-white p-5 rounded-xl border border-slate-200/90 space-y-2.5">
            <div className="w-9 h-9 rounded-lg bg-emerald-50 text-emerald-700 border border-emerald-200 flex items-center justify-center">
              <DollarSign className="w-5 h-5" />
            </div>
            <h3 className="text-sm font-bold text-slate-900">1. Know Your True Profit</h3>
            <p className="text-xs text-slate-600 leading-relaxed">
              Factor in hidden courier charges, marketplace commissions, packaging, and returns. Pinpoint products where discounts turn sales into net losses.
            </p>
          </div>

          <div className="bg-white p-5 rounded-xl border border-slate-200/90 space-y-2.5">
            <div className="w-9 h-9 rounded-lg bg-teal-50 text-teal-700 border border-teal-200 flex items-center justify-center">
              <Package className="w-5 h-5" />
            </div>
            <h3 className="text-sm font-bold text-slate-900">2. Predict Stock & Surge</h3>
            <p className="text-xs text-slate-600 leading-relaxed">
              Never stock out of your hero SKUs during festive spikes. Get 30-day demand forecasts, days-to-zero alerts, and 1-click vendor POs.
            </p>
          </div>

          <div className="bg-white p-5 rounded-xl border border-slate-200/90 space-y-2.5">
            <div className="w-9 h-9 rounded-lg bg-rose-50 text-rose-700 border border-rose-200 flex items-center justify-center">
              <RotateCcw className="w-5 h-5" />
            </div>
            <h3 className="text-sm font-bold text-slate-900">3. Cut Wasteful Returns & RTO</h3>
            <p className="text-xs text-slate-600 leading-relaxed">
              Flag suspicious COD orders before dispatching. Pinpoint exact size discrepancies causing returns and resolve listings with explainable AI.
            </p>
          </div>
        </div>
      </section>

      <footer className="border-t border-slate-200/80 bg-white py-6">
        <div className="max-w-6xl mx-auto px-4 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-slate-500">
          <div className="flex items-center gap-2">
            <span className="font-semibold text-slate-900">Nirnaya</span>
            <span aria-hidden="true">·</span>
            <span>Turn Data Into Decisions.</span>
          </div>
          <p>© 2026 Nirnaya Technologies. Built for small e-commerce retailers & sellers.</p>
        </div>
      </footer>
    </div>
  );
};
