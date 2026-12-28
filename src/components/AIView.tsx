import React, { useEffect, useRef, useState } from 'react';
import {
  Brain,
  ExternalLink,
  Globe,
  Send,
  Sparkles,
  Trash2,
} from 'lucide-react';
import type { ChatMessage, DiaryEntry, LogEntry, UserSettings } from '../types';
import { askLumiAI } from '../lib/aiService';
import { RichText } from './RichText';

interface AIViewProps {
  chats: ChatMessage[];
  entries: LogEntry[];
  diaries: DiaryEntry[];
  settings: UserSettings;
  todayKey: string;
  onAddMessage: (msg: ChatMessage) => void;
  onClearChats: () => void;
  onGoToSettings: () => void;
}

const SUGGESTIONS = [
  'Hôm nay mình còn bao nhiêu calo, tối nên ăn gì?',
  'Tóm tắt nhanh nhật ký & ăn uống hôm nay',
  'Gợi ý 3 bữa sáng giàu đạm dễ làm ở Việt Nam',
  'Tìm hiểu nguyên tắc ăn uống giúp tỉnh táo cả ngày',
];

export const AIView: React.FC<AIViewProps> = ({
  chats,
  entries,
  diaries,
  settings,
  todayKey,
  onAddMessage,
  onClearChats,
  onGoToSettings,
}) => {
  const [input, setInput] = useState('');
  const [mode, setMode] = useState<'standard' | 'thinking' | 'research'>('thinking');
  const [includeContext, setIncludeContext] = useState(true);
  const [loading, setLoading] = useState(false);
  const endRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [chats.length, loading]);

  const sendPrompt = async (text: string) => {
    const clean = text.trim();
    if (!clean || loading) return;

    const userMsg: ChatMessage = {
      id: `u-${Date.now()}`,
      role: 'user',
      content: clean,
      mode,
      createdAt: new Date().toISOString(),
    };
    onAddMessage(userMsg);
    setInput('');
    setLoading(true);

    try {
      const res = await askLumiAI({
        prompt: clean,
        mode,
        includeContext,
        entries,
        diaries,
        settings,
        todayKey,
      });
      onAddMessage({
        id: `a-${Date.now()}`,
        role: 'assistant',
        content: res.text,
        mode,
        sources: res.sources,
        createdAt: new Date().toISOString(),
      });
    } catch (err) {
      onAddMessage({
        id: `err-${Date.now()}`,
        role: 'assistant',
        content:
          err instanceof Error
            ? `Có chút trục trặc: ${err.message}`
            : 'Không thể kết nối AI lúc này.',
        createdAt: new Date().toISOString(),
      });
    } finally {
      setLoading(false);
    }
  };

  const hasLiveKey = Boolean(settings.geminiApiKey?.trim());

  return (
    <div className="flex flex-col min-h-[calc(100dvh-200px)] lg:min-h-[calc(100dvh-100px)]">
      {/* Header */}
      <div className="flex items-start justify-between gap-3 mb-4">
        <div>
          <p className="text-[13px] font-medium text-[#6E6E73]">
            Tư duy & Research cá nhân
          </p>
          <h1 className="text-[30px] sm:text-[34px] font-semibold tracking-tight text-[#1D1D1F] leading-tight">
            Lumi AI
          </h1>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onGoToSettings}
            className={`px-3 py-1.5 rounded-full text-[12px] font-medium transition-colors ${
              hasLiveKey
                ? 'bg-[#34C759]/12 text-[#15803D]'
                : 'bg-[#FF9F0A]/15 text-[#B45309]'
            }`}
          >
            {hasLiveKey ? '● Gemini AI sẵn sàng' : '○ Chưa gắn API Key'}
          </button>
          <button
            type="button"
            onClick={onClearChats}
            className="w-8 h-8 rounded-full bg-white border border-black/5 flex items-center justify-center text-[#8E8E93] hover:text-[#FF3B30]"
            title="Xóa lịch sử trò chuyện"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Mode controls */}
      <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
        <div className="inline-flex items-center gap-1 p-1 rounded-full bg-[#E9E9EE]">
          <button
            type="button"
            onClick={() => setMode('standard')}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[12.5px] font-medium transition-all ${
              mode === 'standard'
                ? 'bg-white text-[#1D1D1F] shadow-sm'
                : 'text-[#6E6E73]'
            }`}
          >
            <Sparkles className="w-3.5 h-3.5" />
            Nhanh
          </button>
          <button
            type="button"
            onClick={() => setMode('thinking')}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[12.5px] font-medium transition-all ${
              mode === 'thinking'
                ? 'bg-white text-[#1D1D1F] shadow-sm'
                : 'text-[#6E6E73]'
            }`}
          >
            <Brain className="w-3.5 h-3.5" />
            Tư duy sâu
          </button>
          <button
            type="button"
            onClick={() => setMode('research')}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[12.5px] font-medium transition-all ${
              mode === 'research'
                ? 'bg-white text-[#1D1D1F] shadow-sm'
                : 'text-[#6E6E73]'
            }`}
          >
            <Globe className="w-3.5 h-3.5" />
            Research web
          </button>
        </div>

        <label className="inline-flex items-center gap-2 text-[12.5px] text-[#6E6E73] cursor-pointer select-none">
          <input
            type="checkbox"
            checked={includeContext}
            onChange={(e) => setIncludeContext(e.target.checked)}
            className="accent-[#0071E3] w-4 h-4 rounded"
          />
          Đọc calo & nhật ký của tôi
        </label>
      </div>

      {/* Chat stream */}
      <div className="flex-1 apple-card p-4 sm:p-5 space-y-4 overflow-y-auto max-h-[54vh] lg:max-h-[58vh]">
        {chats.map((msg) => (
          <div
            key={msg.id}
            className={`flex ${
              msg.role === 'user' ? 'justify-end' : 'justify-start'
            }`}
          >
            <div
              className={`max-w-[88%] sm:max-w-[78%] rounded-[22px] px-4 py-3 ${
                msg.role === 'user'
                  ? 'bg-[#1D1D1F] text-white'
                  : 'bg-[#F5F5F7] text-[#1D1D1F]'
              }`}
            >
              {msg.role === 'user' ? (
                <p className="text-[14.5px] leading-relaxed whitespace-pre-wrap">
                  {msg.content}
                </p>
              ) : (
                <RichText text={msg.content} />
              )}

              {msg.sources && msg.sources.length > 0 && (
                <div className="mt-2.5 pt-2 border-t border-black/10 space-y-1">
                  <p className="text-[11px] font-semibold text-[#6E6E73] uppercase tracking-wider">
                    Nguồn tham khảo
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {msg.sources.slice(0, 4).map((s, idx) => (
                      <a
                        key={idx}
                        href={s.uri}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-white text-[#0071E3] text-[11.5px] font-medium hover:underline border border-black/5"
                      >
                        <span className="truncate max-w-[160px]">{s.title}</span>
                        <ExternalLink className="w-3 h-3 shrink-0" />
                      </a>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        ))}

        {loading && (
          <div className="flex justify-start">
            <div className="bg-[#F5F5F7] rounded-[22px] px-4 py-3 flex items-center gap-2 text-[13.5px] text-[#6E6E73]">
              <Sparkles className="w-4 h-4 text-[#0071E3] animate-pulse" />
              {mode === 'research'
                ? 'Đang tìm kiếm thông tin...'
                : mode === 'thinking'
                  ? 'Đang suy nghĩ...'
                  : 'Đang trả lời...'}
            </div>
          </div>
        )}
        <div ref={endRef} />
      </div>

      {/* Suggestion pills */}
      <div className="flex gap-2 overflow-x-auto py-3 no-scrollbar">
        {SUGGESTIONS.map((s) => (
          <button
            key={s}
            type="button"
            onClick={() => sendPrompt(s)}
            className="px-3.5 py-2 rounded-full bg-white border border-black/5 text-[12.5px] text-[#1D1D1F] whitespace-nowrap hover:bg-[#EFEFF2] transition-colors shadow-sm"
          >
            {s}
          </button>
        ))}
      </div>

      {/* Input box */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          sendPrompt(input);
        }}
        className="apple-card p-2 flex items-center gap-2"
      >
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Hỏi Lumi bất cứ điều gì..."
          className="flex-1 bg-transparent px-3 py-2 text-[15px] text-[#1D1D1F] placeholder:text-[#8E8E93] focus:outline-none"
        />
        <button
          type="submit"
          disabled={!input.trim() || loading}
          className="w-10 h-10 rounded-full bg-[#0071E3] text-white flex items-center justify-center hover:bg-[#0062CC] disabled:opacity-40 transition-all shrink-0"
          aria-label="Gửi"
        >
          <Send className="w-4 h-4" />
        </button>
      </form>
    </div>
  );
};
