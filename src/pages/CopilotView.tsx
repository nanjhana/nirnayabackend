import React, { useState, useEffect, useRef } from 'react';
import { useApp } from '../context/AppContext';
import { Send, Trash2, User, Bot, Lightbulb, AlertCircle, RotateCcw } from 'lucide-react';
import { apiFetch, ApiError } from '../lib/api';
import { AiTextRenderer } from '../components/AiTextRenderer';

interface Message {
  id: string;
  sender: 'user' | 'bot';
  text: string;
  timestamp: string;
}

export const CopilotView: React.FC = () => {
  const { language, t, user, analytics, products } = useApp();

  const buildWelcomeMessage = (): Message => ({
    id: 'm-1',
    sender: 'bot',
    text:
      language === 'hi'
        ? `नमस्ते ${user.name}! मैं निर्णय हूँ। मैंने ${user.businessName} के ${products.length} उत्पादों और ${analytics.totalOrders} आर्डर्स का विश्लेषण किया है। आप अपने मुनाफे, स्टॉक या वापसी के बारे में कोई भी सवाल पूछ सकते हैं!`
        : language === 'kn'
        ? `ನಮಸ್ಕಾರ ${user.name}! ನಾನು ನಿರ್ಣಯ. ${user.businessName} ನ ${products.length} ಉತ್ಪನ್ನಗಳು ಮತ್ತು ${analytics.totalOrders} ಆರ್ಡರ್‌ಗಳನ್ನು ವಿಶ್ಲೇಷಿಸಲಾಗಿದೆ. ಲಾಭ, ಸ್ಟಾಕ್ ಅಥವಾ ರಿಟರ್ನ್ಸ್ ಬಗ್ಗೆ ಕೇಳಿ!`
        : `Hello ${user.name}! I am Nirnaya, your live business decision copilot for ${user.businessName}. I have loaded your ${products.length} active SKUs and ${analytics.totalOrders} orders. What would you like to analyze today?`,
    timestamp: 'Live Context',
  });

  const [messages, setMessages] = useState<Message[]>([buildWelcomeMessage()]);
  const [inputText, setInputText] = useState('');
  const [isTyping, setIsTyping] = useState(false);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const [lastFailedPrompt, setLastFailedPrompt] = useState<string | null>(null);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setMessages((prev) => {
      // Refresh welcome context counters/profile without erasing ongoing conversation
      const welcome = buildWelcomeMessage();
      if (prev.length <= 1 && prev[0]?.id === 'm-1') {
        return [welcome];
      }
      return [welcome, ...prev.slice(1)];
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [products.length, analytics.totalOrders, user.name, user.businessName]);

  useEffect(() => {
    setMessages([buildWelcomeMessage()]);
    setErrorBanner(null);
    setLastFailedPrompt(null);
    // Reset chat when switching authenticated seller or language
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user.email, language]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages.length, isTyping]);

  const suggestedQuestions = [
    { key: 'loss', q: t.copilotView.sampleQ1 },
    { key: 'reorder', q: t.copilotView.sampleQ2 },
    { key: 'returns', q: t.copilotView.sampleQ3 },
    { key: 'discount', q: t.copilotView.sampleQ4 },
  ];

  const handleSendMessage = async (textToSend?: string, isRetry = false) => {
    const text = (textToSend ?? inputText).trim();
    if (!text || isTyping) return;

    setErrorBanner(null);
    setLastFailedPrompt(null);

    const lastMessage = messages[messages.length - 1];
    const alreadyPendingUserBubble =
      isRetry && lastMessage?.sender === 'user' && lastMessage.text.trim() === text;

    const priorHistory = (
      alreadyPendingUserBubble ? messages.slice(0, -1) : messages
    )
      .filter((m) => m.id !== 'm-1')
      .slice(-6)
      .map((m) => ({ sender: m.sender, text: m.text }));

    if (!alreadyPendingUserBubble) {
      const userMsg: Message = {
        id: Date.now().toString(),
        sender: 'user',
        text,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      };
      setMessages((prev) => [...prev, userMsg]);
    }
    if (!textToSend) setInputText('');
    setIsTyping(true);

    try {
      const res = await apiFetch<{ reply: string }>('/api/ai/copilot', {
        method: 'POST',
        body: JSON.stringify({
          message: text,
          history: priorHistory,
          language,
        }),
      });

      setMessages((prev) => [
        ...prev,
        {
          id: (Date.now() + 1).toString(),
          sender: 'bot',
          text: res.reply,
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        },
      ]);
    } catch (err) {
      const errMsg =
        err instanceof ApiError
          ? err.message
          : 'Failed to reach Nirnaya Copilot service. Please try again.';
      setErrorBanner(errMsg);
      setLastFailedPrompt(text);
    } finally {
      setIsTyping(false);
    }
  };

  const handleClear = () => {
    setMessages([buildWelcomeMessage()]);
    setErrorBanner(null);
    setLastFailedPrompt(null);
  };

  return (
    <div className="space-y-4 pb-12 max-w-4xl mx-auto">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-xl font-bold text-slate-900 tracking-tight">{t.copilotView.title}</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            {t.copilotView.subtitle} · Scoped strictly to {user.businessName}
          </p>
        </div>
        <button
          onClick={handleClear}
          type="button"
          className="text-xs text-slate-400 hover:text-slate-600 flex items-center gap-1 font-medium cursor-pointer"
        >
          <Trash2 className="w-3.5 h-3.5" />
          <span>{t.copilotView.clearChat}</span>
        </button>
      </div>

      {/* Suggested Questions */}
      <div className="bg-white p-3.5 rounded-xl border border-slate-200/90">
        <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-700 mb-2">
          <Lightbulb className="w-3.5 h-3.5 text-[#28B99B]" />
          <span>{t.copilotView.suggestedPromptsTitle}</span>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {suggestedQuestions.map((item) => (
            <button
              key={item.key}
              onClick={() => handleSendMessage(item.q)}
              disabled={isTyping}
              type="button"
              className="px-2.5 py-1 rounded-lg text-xs bg-slate-50 hover:bg-slate-100 disabled:opacity-50 text-slate-700 font-medium border border-slate-200 transition-colors text-left cursor-pointer"
            >
              {item.q}
            </button>
          ))}
        </div>
      </div>

      {/* Real API Error Banner (no silent fallback) */}
      {errorBanner && (
        <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs flex items-start justify-between gap-3">
          <div className="flex items-start gap-2">
            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
            <div>
              <p className="font-semibold">AI Request Error</p>
              <p className="mt-0.5 text-rose-700">{errorBanner}</p>
            </div>
          </div>
          {lastFailedPrompt && (
            <button
              type="button"
              onClick={() => handleSendMessage(lastFailedPrompt, true)}
              className="px-2.5 py-1 rounded-md bg-white border border-rose-200 text-rose-800 font-semibold hover:bg-rose-100/50 inline-flex items-center gap-1 shrink-0 cursor-pointer"
            >
              <RotateCcw className="w-3 h-3" />
              <span>Retry</span>
            </button>
          )}
        </div>
      )}

      {/* Chat Messages Container */}
      <div className="bg-white rounded-xl border border-slate-200/90 min-h-[460px] flex flex-col justify-between overflow-hidden">
        <div className="p-4 sm:p-6 space-y-4 overflow-y-auto max-h-[500px]">
          {messages.map((msg) => {
            const isUser = msg.sender === 'user';
            return (
              <div
                key={msg.id}
                className={`flex items-start gap-3 ${isUser ? 'flex-row-reverse' : ''}`}
              >
                <div
                  className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 text-xs font-bold ${
                    isUser ? 'bg-slate-200 text-slate-700' : 'bg-[#073F35] text-[#28B99B]'
                  }`}
                >
                  {isUser ? <User className="w-3.5 h-3.5" /> : <Bot className="w-3.5 h-3.5" />}
                </div>

                <div
                  className={`max-w-xl rounded-xl p-3.5 text-xs sm:text-sm leading-relaxed ${
                    isUser
                      ? 'bg-[#073F35] text-white'
                      : 'bg-slate-50 text-slate-800 border border-slate-200/70'
                  }`}
                >
                  <AiTextRenderer text={msg.text} />
                  <span
                    className={`block text-[10px] mt-1.5 font-mono ${
                      isUser ? 'text-slate-300' : 'text-slate-400'
                    }`}
                  >
                    {msg.timestamp}
                  </span>
                </div>
              </div>
            );
          })}

          {isTyping && (
            <div className="flex items-center gap-3">
              <div className="w-7 h-7 rounded-lg bg-[#073F35] text-[#28B99B] flex items-center justify-center text-xs">
                <Bot className="w-3.5 h-3.5 animate-pulse" />
              </div>
              <div className="bg-slate-50 px-3.5 py-2.5 rounded-xl text-xs text-slate-500 flex items-center gap-2 border border-slate-200/70">
                <span>{t.copilotView.typing}</span>
              </div>
            </div>
          )}
          <div ref={messagesEndRef} />
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleSendMessage();
          }}
          className="p-3 sm:p-4 bg-slate-50/70 border-t border-slate-100 flex items-center gap-2"
        >
          <input
            type="text"
            value={inputText}
            onChange={(e) => setInputText(e.target.value)}
            placeholder={t.copilotView.placeholder}
            className="flex-1 px-3.5 py-2 text-xs sm:text-sm rounded-lg border border-slate-200 bg-white focus:outline-none focus:border-[#073F35] text-slate-900"
          />
          <button
            type="submit"
            disabled={!inputText.trim() || isTyping}
            className="py-2 px-3.5 rounded-lg bg-[#073F35] hover:bg-[#0B5145] disabled:opacity-40 text-white font-semibold text-xs sm:text-sm transition-colors flex items-center gap-1.5 cursor-pointer shrink-0"
          >
            <span>{t.copilotView.sendBtn}</span>
            <Send className="w-3.5 h-3.5 text-[#28B99B]" />
          </button>
        </form>
      </div>
    </div>
  );
};
