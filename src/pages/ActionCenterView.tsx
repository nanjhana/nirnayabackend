import React, { useState } from 'react';
import { useApp } from '../context/AppContext';
import { CheckCircle2, RefreshCw, Mail, Send, X } from 'lucide-react';
import { ApiError, sendEmailNotification } from '../lib/api';
import type { ActionItem } from '../types';

export const ActionCenterView: React.FC = () => {
  const { user, actionItems, toggleActionCompleted, refreshActions, language, t, addToast } = useApp();
  const [filter, setFilter] = useState<'all' | 'urgent' | 'important' | 'normal' | 'done'>('all');
  const [refreshing, setRefreshing] = useState(false);
  const [emailActionItem, setEmailActionItem] = useState<ActionItem | null>(null);
  const [recipientEmail, setRecipientEmail] = useState('');
  const [sendingEmail, setSendingEmail] = useState(false);

  const urgentCount = actionItems.filter((i) => !i.completed && i.priority === 'urgent').length;
  const importantCount = actionItems.filter(
    (i) => !i.completed && i.priority === 'important'
  ).length;
  const completedCount = actionItems.filter((i) => i.completed).length;

  const filteredItems = actionItems.filter((item) => {
    if (filter === 'all') return !item.completed;
    if (filter === 'urgent') return !item.completed && item.priority === 'urgent';
    if (filter === 'important') return !item.completed && item.priority === 'important';
    if (filter === 'normal') return !item.completed && item.priority === 'normal';
    if (filter === 'done') return item.completed;
    return true;
  });

  const handleRefresh = async () => {
    setRefreshing(true);
    try {
      await refreshActions();
      addToast('Recalculated prioritized actions from your live catalog and orders.', 'success');
    } catch (err) {
      addToast(err instanceof Error ? err.message : 'Failed to refresh actions.', 'error');
    } finally {
      setRefreshing(false);
    }
  };

  const openEmailAlertModal = (item: ActionItem) => {
    setEmailActionItem(item);
    setRecipientEmail(user.email || '');
  };

  const handleSendActionEmail = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!emailActionItem) return;
    const trimmedEmail = recipientEmail.trim();
    if (!trimmedEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(trimmedEmail)) {
      addToast('Please enter a valid recipient email address.', 'warning');
      return;
    }

    const title =
      language === 'hi'
        ? emailActionItem.titleHi
        : language === 'kn'
        ? emailActionItem.titleKn
        : emailActionItem.title;
    const description =
      language === 'hi'
        ? emailActionItem.descriptionHi
        : language === 'kn'
        ? emailActionItem.descriptionKn
        : emailActionItem.description;
    const reason =
      language === 'hi'
        ? emailActionItem.reasonHi
        : language === 'kn'
        ? emailActionItem.reasonKn
        : emailActionItem.reason;
    const benefit =
      language === 'hi'
        ? emailActionItem.expectedBenefitHi
        : language === 'kn'
        ? emailActionItem.expectedBenefitKn
        : emailActionItem.expectedBenefit;

    setSendingEmail(true);
    try {
      await sendEmailNotification({
        to: trimmedEmail,
        subject: `[${emailActionItem.priority.toUpperCase()}] ${title}`,
        heading: title,
        message: `${description}\n\nSKU: ${emailActionItem.relatedSku} (${emailActionItem.relatedProductName})\nWhy this matters: ${reason}\nExpected gain: ${benefit}`,
      });
      addToast(`Email notification sent to ${trimmedEmail}!`, 'success');
      setEmailActionItem(null);
      setRecipientEmail('');
    } catch (err) {
      addToast(
        err instanceof ApiError ? err.message : 'Failed to send email notification.',
        'error'
      );
    } finally {
      setSendingEmail(false);
    }
  };

  return (
    <div className="space-y-6 pb-12">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-slate-900 tracking-tight">
            {t.actionCenter.title}
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">{t.actionCenter.subtitle}</p>
        </div>

        <button
          type="button"
          onClick={handleRefresh}
          disabled={refreshing}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white hover:bg-slate-50 border border-slate-200 text-xs font-semibold text-slate-700 cursor-pointer self-start sm:self-auto disabled:opacity-60"
        >
          <RefreshCw className={`w-3.5 h-3.5 text-[#28B99B] ${refreshing ? 'animate-spin' : ''}`} />
          <span>{refreshing ? 'Recalculating...' : 'Recalculate Actions'}</span>
        </button>
      </div>

      {/* 3 Summary Metric Strips */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white p-4 rounded-xl border border-slate-200/90 shadow-[0_1px_2px_rgba(0,0,0,0.03)] flex items-center justify-between">
          <div>
            <span className="text-[11px] font-semibold text-rose-700 uppercase tracking-wide">
              {t.actionCenter.urgentBadge}
            </span>
            <div className="text-2xl font-bold text-slate-900 mt-0.5 tabular-nums">
              {urgentCount} actions
            </div>
            <p className="text-[11px] text-slate-500 mt-0.5">Direct cash loss or stockout risk</p>
          </div>
          <span className="w-8 h-8 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 flex items-center justify-center font-bold text-xs">
            !
          </span>
        </div>

        <div className="bg-white p-4 rounded-xl border border-slate-200/90 shadow-[0_1px_2px_rgba(0,0,0,0.03)] flex items-center justify-between">
          <div>
            <span className="text-[11px] font-semibold text-[#0B5145] uppercase tracking-wide">
              {t.actionCenter.importantBadge}
            </span>
            <div className="text-2xl font-bold text-slate-900 mt-0.5 tabular-nums">
              {importantCount} actions
            </div>
            <p className="text-[11px] text-slate-500 mt-0.5">Revenue enhancement opportunities</p>
          </div>
          <span className="w-8 h-8 rounded-lg bg-emerald-50 border border-emerald-200 text-[#073F35] flex items-center justify-center font-bold text-xs">
            ★
          </span>
        </div>

        <div className="bg-white p-4 rounded-xl border border-slate-200/90 shadow-[0_1px_2px_rgba(0,0,0,0.03)] flex items-center justify-between">
          <div>
            <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wide">
              {t.actionCenter.completedBadge}
            </span>
            <div className="text-2xl font-bold text-slate-900 mt-0.5 tabular-nums">
              {completedCount} done
            </div>
            <p className="text-[11px] text-slate-500 mt-0.5">Decisions executed this cycle</p>
          </div>
          <span className="w-8 h-8 rounded-lg bg-slate-100 text-slate-600 flex items-center justify-center font-bold text-xs">
            ✓
          </span>
        </div>
      </div>

      {/* Filter Tabs Bar */}
      <div className="flex items-center justify-between flex-wrap gap-2">
        <div className="flex bg-slate-100 p-0.5 rounded-lg text-xs font-medium text-slate-600">
          <button
            onClick={() => setFilter('all')}
            type="button"
            className={`px-3 py-1.5 rounded transition-colors cursor-pointer ${
              filter === 'all' ? 'bg-white text-slate-900 shadow-xs font-semibold' : 'hover:text-slate-900'
            }`}
          >
            Pending ({actionItems.filter((i) => !i.completed).length})
          </button>
          <button
            onClick={() => setFilter('urgent')}
            type="button"
            className={`px-3 py-1.5 rounded transition-colors cursor-pointer ${
              filter === 'urgent' ? 'bg-white text-rose-700 shadow-xs font-semibold' : 'hover:text-slate-900'
            }`}
          >
            Urgent ({urgentCount})
          </button>
          <button
            onClick={() => setFilter('important')}
            type="button"
            className={`px-3 py-1.5 rounded transition-colors cursor-pointer ${
              filter === 'important' ? 'bg-white text-slate-900 shadow-xs font-semibold' : 'hover:text-slate-900'
            }`}
          >
            Important ({importantCount})
          </button>
          <button
            onClick={() => setFilter('done')}
            type="button"
            className={`px-3 py-1.5 rounded transition-colors cursor-pointer ${
              filter === 'done' ? 'bg-white text-emerald-800 shadow-xs font-semibold' : 'hover:text-slate-900'
            }`}
          >
            Completed ({completedCount})
          </button>
        </div>
      </div>

      {/* Actions List */}
      <div className="space-y-3">
        {filteredItems.length === 0 ? (
          <div className="bg-white rounded-xl p-8 text-center border border-slate-200/90 shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
            <CheckCircle2 className="w-10 h-10 text-emerald-600 mx-auto mb-2" />
            <h3 className="text-sm font-semibold text-slate-900">{t.actionCenter.allCaughtUp}</h3>
            <p className="text-xs text-slate-500 mt-1">
              No pending tasks in this category. Click Recalculate Actions after adding orders or SKUs.
            </p>
          </div>
        ) : (
          filteredItems.map((item) => {
            const isUrgent = item.priority === 'urgent';
            const isImportant = item.priority === 'important';

            return (
              <div
                key={item.id}
                className={`bg-white rounded-xl p-4 sm:p-5 border transition-all ${
                  item.completed
                    ? 'border-slate-200 bg-slate-50/50 opacity-60'
                    : isUrgent
                    ? 'border-rose-200 shadow-xs'
                    : isImportant
                    ? 'border-slate-200 shadow-xs'
                    : 'border-slate-200/90'
                }`}
              >
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                  <div className="flex items-start gap-3">
                    <button
                      onClick={() => toggleActionCompleted(item.id)}
                      type="button"
                      className={`w-5 h-5 rounded mt-0.5 flex items-center justify-center transition-colors cursor-pointer shrink-0 ${
                        item.completed
                          ? 'bg-[#073F35] text-white'
                          : isUrgent
                          ? 'border border-rose-300 hover:bg-rose-50 text-transparent'
                          : 'border border-slate-300 hover:bg-slate-100 text-transparent'
                      }`}
                      aria-label="Toggle action completion"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                    </button>

                    <div className="space-y-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span
                          className={`text-[10px] font-bold uppercase px-1.5 py-0.5 rounded ${
                            isUrgent
                              ? 'bg-rose-100 text-rose-800'
                              : isImportant
                              ? 'bg-emerald-100 text-emerald-800'
                              : 'bg-slate-100 text-slate-700'
                          }`}
                        >
                          {item.priority === 'urgent' && t.actionCenter.urgentBadge}
                          {item.priority === 'important' && t.actionCenter.importantBadge}
                          {item.priority === 'normal' && t.actionCenter.normalBadge}
                        </span>
                        <span className="text-[11px] font-mono text-slate-400">{item.relatedSku}</span>
                        <span className="text-[11px] text-slate-400">· Added {item.dateAdded}</span>
                      </div>

                      <h3
                        className={`text-sm font-semibold text-slate-900 ${
                          item.completed ? 'line-through text-slate-400' : ''
                        }`}
                      >
                        {language === 'hi'
                          ? item.titleHi
                          : language === 'kn'
                          ? item.titleKn
                          : item.title}
                      </h3>

                      <p className="text-xs text-slate-600 leading-relaxed">
                        {language === 'hi'
                          ? item.descriptionHi
                          : language === 'kn'
                          ? item.descriptionKn
                          : item.description}
                      </p>

                      <div className="pt-1.5">
                        <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-100 text-xs text-slate-700">
                          <p className="leading-relaxed">
                            <strong className="text-slate-900 font-semibold">
                              {t.actionCenter.whyThisMatters}:
                            </strong>{' '}
                            {language === 'hi'
                              ? item.reasonHi
                              : language === 'kn'
                              ? item.reasonKn
                              : item.reason}
                          </p>
                        </div>
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-col sm:items-end gap-2 shrink-0 sm:pl-4">
                    <div className="bg-emerald-50/70 border border-emerald-200/60 px-3 py-1.5 rounded-lg text-left sm:text-right">
                      <span className="text-[10px] text-emerald-800 font-semibold block uppercase">
                        {t.actionCenter.expectedGain}
                      </span>
                      <strong className="text-xs text-[#073F35] font-bold tabular-nums">
                        {language === 'hi'
                          ? item.expectedBenefitHi
                          : language === 'kn'
                          ? item.expectedBenefitKn
                          : item.expectedBenefit}
                      </strong>
                    </div>

                    <button
                      onClick={() => toggleActionCompleted(item.id)}
                      type="button"
                      className={`w-full py-1.5 px-3 rounded-lg text-xs font-semibold transition-colors cursor-pointer shadow-xs ${
                        item.completed
                          ? 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                          : 'bg-[#073F35] hover:bg-[#0B5145] text-white'
                      }`}
                    >
                      {item.completed ? 'Undo Completion' : t.actionCenter.markDone}
                    </button>

                    <button
                      onClick={() => openEmailAlertModal(item)}
                      type="button"
                      className="w-full py-1.5 px-3 border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold transition-colors cursor-pointer flex items-center justify-center gap-1.5"
                    >
                      <Mail className="w-3.5 h-3.5 text-[#28B99B]" />
                      <span>Email Notification</span>
                    </button>
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>
      {/* Email Notification Modal */}
      {emailActionItem && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-xs">
          <div className="bg-white max-w-md w-full p-5 shadow-xl border border-slate-200 space-y-4 text-slate-900">
            <div className="flex items-center justify-between pb-2 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <Mail className="w-4 h-4 text-[#073F35]" />
                <h3 className="text-sm font-bold">Send Email Notification</h3>
              </div>
              <button
                type="button"
                onClick={() => {
                  if (!sendingEmail) setEmailActionItem(null);
                }}
                className="p-1 text-slate-400 hover:text-slate-600 cursor-pointer"
                aria-label="Close modal"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-3 bg-[#F8F7F2] border border-slate-200 text-xs space-y-1">
              <p className="font-semibold text-slate-900">{emailActionItem.title}</p>
              <p className="text-[11px] font-mono text-slate-500">
                SKU: {emailActionItem.relatedSku} · Priority: {emailActionItem.priority.toUpperCase()}
              </p>
            </div>

            <form onSubmit={handleSendActionEmail} className="space-y-3 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Recipient Email Address
                </label>
                <input
                  type="email"
                  required
                  value={recipientEmail}
                  onChange={(e) => setRecipientEmail(e.target.value)}
                  placeholder="team@example.com"
                  className="w-full px-3 py-2 border border-slate-200 bg-white text-slate-900 focus:outline-none focus:border-[#073F35]"
                />
                <p className="text-[11px] text-slate-500 mt-1">
                  Sends this alert summary and recommended action via Resend.
                </p>
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  disabled={sendingEmail}
                  onClick={() => setEmailActionItem(null)}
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
                  <span>{sendingEmail ? 'Sending...' : 'Send Notification'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
