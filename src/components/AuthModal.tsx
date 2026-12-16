import React, { useState } from 'react';
import { useApp } from '../context/AppContext';
import { Language } from '../types';
import { Eye, EyeOff, Lock, Mail, User, X, ArrowRight, ShieldCheck, Sparkles, AlertCircle } from 'lucide-react';
import { ApiError } from '../lib/api';

export const AuthModal: React.FC = () => {
  const {
    showAuthModal,
    setShowAuthModal,
    authModalMode,
    setAuthModalMode,
    language,
    setLanguage,
    loginWithCredentials,
    signupSeller,
    loginDemo,
    t,
    addToast,
  } = useApp();

  const [email, setEmail] = useState('angelkumawat2810@gmail.com');
  const [password, setPassword] = useState('Nirnaya2026!');
  const [fullName, setFullName] = useState('Angel Kumawat');
  const [businessName, setBusinessName] = useState("Angel's Ethnic Wardrobe");
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  if (!showAuthModal) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (authModalMode === 'forgot') {
      addToast(
        language === 'hi'
          ? 'पासवर्ड रीसेट लिंक आपके ईमेल पर भेजा गया!'
          : language === 'kn'
          ? 'ಪಾಸ್‌ವರ್ಡ್ ಮರುಹೊಂದಿಸುವ ಲಿಂಕ್ ಕಳುಹಿಸಲಾಗಿದೆ!'
          : 'Password reset instructions sent if this email is registered.',
        'info'
      );
      setAuthModalMode('signin');
      return;
    }

    setSubmitting(true);
    try {
      if (authModalMode === 'signin') {
        await loginWithCredentials(email, password);
        setShowAuthModal(false);
      } else {
        await signupSeller({ email, password, name: fullName, businessName });
        setShowAuthModal(false);
      }
    } catch (err) {
      const msg = err instanceof ApiError ? err.message : 'Authentication failed. Please try again.';
      setErrorMsg(msg);
    } finally {
      setSubmitting(false);
    }
  };

  const handleQuickDemo = async (sellerKey: 'angel' | 'apex') => {
    setErrorMsg(null);
    setSubmitting(true);
    try {
      await loginDemo(sellerKey);
      setShowAuthModal(false);
    } catch (err) {
      setErrorMsg(err instanceof ApiError ? err.message : 'Demo login failed.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-xs">
      <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-xl border border-slate-200/90 relative text-slate-900">
        <button
          onClick={() => setShowAuthModal(false)}
          className="absolute top-4 right-4 p-1.5 text-slate-400 hover:text-slate-600 rounded-lg transition-colors cursor-pointer"
          aria-label="Close modal"
        >
          <X className="w-4 h-4" />
        </button>

        {/* Top header & Language Switcher */}
        <div className="flex items-center justify-between mb-4 pr-6">
          <div className="flex items-center gap-2">
            <div className="w-7 h-7 rounded-lg bg-[#073F35] text-[#28B99B] flex items-center justify-center">
              <Sparkles className="w-4 h-4" />
            </div>
            <span className="font-bold text-base tracking-tight text-slate-900">Nirnaya</span>
          </div>

          <div className="flex items-center gap-1 bg-slate-100 p-0.5 rounded-md text-[11px]">
            {(['en', 'hi', 'kn'] as Language[]).map((lang) => (
              <button
                key={lang}
                type="button"
                onClick={() => setLanguage(lang)}
                className={`px-1.5 py-0.5 rounded font-medium transition-colors cursor-pointer ${
                  language === lang
                    ? 'bg-white text-slate-900 shadow-xs font-semibold'
                    : 'text-slate-500 hover:text-slate-900'
                }`}
              >
                {lang === 'en' ? 'EN' : lang === 'hi' ? 'हिं' : 'ಕನ್ನ'}
              </button>
            ))}
          </div>
        </div>

        <h3 className="text-lg font-bold text-slate-900 tracking-tight">
          {authModalMode === 'signin' && t.auth.signIn}
          {authModalMode === 'signup' && t.auth.signUp}
          {authModalMode === 'forgot' && t.auth.forgotPassword}
        </h3>
        <p className="text-xs text-slate-500 mt-0.5 mb-4">
          {authModalMode === 'signin'
            ? 'Sign in to access your isolated seller workspace.'
            : authModalMode === 'signup'
            ? 'Create a separate seller account with isolated inventory and orders.'
            : 'Enter your email to receive recovery instructions.'}
        </p>

        {errorMsg && (
          <div className="mb-3.5 p-2.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-800 text-xs flex items-start gap-2">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600" />
            <span>{errorMsg}</span>
          </div>
        )}

        {/* Quick Demo Logins for Seller 1 and Seller 2 (verify data isolation) */}
        {authModalMode === 'signin' && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 mb-4">
            <button
              type="button"
              disabled={submitting}
              onClick={() => handleQuickDemo('angel')}
              className="py-2 px-3 bg-emerald-50 hover:bg-emerald-100/70 text-[#073F35] border border-emerald-200/80 rounded-lg font-semibold text-xs flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
            >
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
              <span className="truncate">Seller 1: Angel's</span>
            </button>
            <button
              type="button"
              disabled={submitting}
              onClick={() => handleQuickDemo('apex')}
              className="py-2 px-3 bg-slate-50 hover:bg-slate-100 text-slate-800 border border-slate-200 rounded-lg font-semibold text-xs flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
            >
              <ShieldCheck className="w-3.5 h-3.5 text-slate-500 shrink-0" />
              <span className="truncate">Seller 2: Apex Tech</span>
            </button>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-3">
          {authModalMode === 'signup' && (
            <>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  {t.auth.fullName}
                </label>
                <div className="relative">
                  <User className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                  <input
                    type="text"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Priya Sharma"
                    className="w-full pl-9 pr-3 py-1.5 rounded-lg border border-slate-200 focus:outline-none focus:border-[#073F35] text-xs text-slate-900"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  {t.reportsSettings.storeName}
                </label>
                <input
                  type="text"
                  required
                  value={businessName}
                  onChange={(e) => setBusinessName(e.target.value)}
                  placeholder="Priya Ethnic Studio"
                  className="w-full px-3 py-1.5 rounded-lg border border-slate-200 focus:outline-none focus:border-[#073F35] text-xs text-slate-900"
                />
              </div>
            </>
          )}

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              {t.reportsSettings.email}
            </label>
            <div className="relative">
              <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder={t.auth.emailPlaceholder}
                className="w-full pl-9 pr-3 py-1.5 rounded-lg border border-slate-200 focus:outline-none focus:border-[#073F35] text-xs text-slate-900"
              />
            </div>
          </div>

          {authModalMode !== 'forgot' && (
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="block text-xs font-medium text-slate-700">Password</label>
                {authModalMode === 'signin' && (
                  <button
                    type="button"
                    onClick={() => setAuthModalMode('forgot')}
                    className="text-[11px] text-slate-500 hover:text-slate-900 cursor-pointer"
                  >
                    {t.auth.forgotPassword}
                  </button>
                )}
              </div>
              <div className="relative">
                <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={t.auth.passwordPlaceholder}
                  className="w-full pl-9 pr-9 py-1.5 rounded-lg border border-slate-200 focus:outline-none focus:border-[#073F35] text-xs text-slate-900"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-2.5 top-2.5 text-slate-400 hover:text-slate-600 cursor-pointer"
                >
                  {showPassword ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                </button>
              </div>
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full py-2.5 px-4 rounded-lg bg-[#073F35] hover:bg-[#0B5145] disabled:opacity-60 text-white font-semibold text-xs shadow-xs transition-colors flex items-center justify-center gap-1.5 cursor-pointer mt-1"
          >
            <span>
              {submitting
                ? 'Authenticating...'
                : authModalMode === 'signin'
                ? t.auth.signIn
                : authModalMode === 'signup'
                ? t.auth.signUp
                : 'Send Recovery Email'}
            </span>
            <ArrowRight className="w-3.5 h-3.5 text-[#28B99B]" />
          </button>
        </form>

        <div className="mt-4 pt-3 border-t border-slate-100 text-center text-xs text-slate-500">
          {authModalMode === 'signin' ? (
            <p>
              {t.auth.noAccount}{' '}
              <button
                type="button"
                onClick={() => {
                  setErrorMsg(null);
                  setAuthModalMode('signup');
                }}
                className="font-semibold text-slate-900 hover:underline cursor-pointer"
              >
                Sign Up
              </button>
            </p>
          ) : (
            <p>
              {t.auth.hasAccount}{' '}
              <button
                type="button"
                onClick={() => {
                  setErrorMsg(null);
                  setAuthModalMode('signin');
                }}
                className="font-semibold text-slate-900 hover:underline cursor-pointer"
              >
                Sign In
              </button>
            </p>
          )}
        </div>
      </div>
    </div>
  );
};
