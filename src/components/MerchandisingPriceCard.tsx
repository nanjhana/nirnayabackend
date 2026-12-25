import React, { useState } from 'react';

interface Props {
  productName: string;
  referencePrice: number;
  simulatedPrice: number;
  profitLiftPercent: number;
  onConsentChange?: (enabled: boolean) => void;
}

export const MerchandisingPriceCard: React.FC<Props> = ({
  productName,
  referencePrice,
  simulatedPrice,
  profitLiftPercent,
  onConsentChange,
}) => {
  const [personalizationConsent, setPersonalizationConsent] = useState(true);

  const toggleConsent = () => {
    const next = !personalizationConsent;
    setPersonalizationConsent(next);
    onConsentChange?.(next);
  };

  return (
    <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
      <h3 className="text-base font-semibold text-slate-900">{productName}</h3>

      {/* Higher reference price on the LEFT, simulated/sale price on the RIGHT */}
      <div className="flex items-baseline gap-3">
        <span className="text-sm text-slate-400 line-through">
          ₹{referencePrice.toLocaleString('en-IN')}
        </span>
        <span className="text-xl font-bold text-emerald-600">
          ₹{simulatedPrice.toLocaleString('en-IN')}
        </span>
        <span className="rounded bg-emerald-50 px-2 py-0.5 text-xs font-medium text-emerald-700">
          {profitLiftPercent >= 0 ? `+${profitLiftPercent}%` : `${profitLiftPercent}%`} profit
        </span>
      </div>

      <label className="mt-2 flex cursor-pointer items-center gap-2 border-t border-slate-100 pt-2 text-xs text-slate-600">
        <input
          type="checkbox"
          checked={personalizationConsent}
          onChange={toggleConsent}
          className="h-3.5 w-3.5 rounded border-slate-300 text-indigo-600"
        />
        Allow anonymised behavioural data for recommendations (capped at 4 items per category).
      </label>
    </div>
  );
};
