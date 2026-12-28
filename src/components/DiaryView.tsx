import React, { useEffect, useMemo, useState } from 'react';
import { Check, Search, Sparkles, Trash2 } from 'lucide-react';
import {
  DIARY_TAGS,
  MOOD_META,
  type DiaryEntry,
  type LogEntry,
  type MoodType,
} from '../types';
import { formatDateKey, shiftDateKey } from '../lib/seedData';
import {
  formatReadableDate,
  getDayNumber,
  getShortWeekday,
} from '../lib/dateUtils';

interface DiaryViewProps {
  selectedDate: string;
  onChangeDate: (date: string) => void;
  diaries: DiaryEntry[];
  entries: LogEntry[];
  onSaveDiary: (diary: DiaryEntry) => void;
  onDeleteDiary: (id: string) => void;
}

export const DiaryView: React.FC<DiaryViewProps> = ({
  selectedDate,
  onChangeDate,
  diaries,
  entries,
  onSaveDiary,
  onDeleteDiary,
}) => {
  const existing = diaries.find((d) => d.date === selectedDate);

  const [title, setTitle] = useState(existing?.title ?? '');
  const [content, setContent] = useState(existing?.content ?? '');
  const [highlight, setHighlight] = useState(existing?.highlight ?? '');
  const [mood, setMood] = useState<MoodType>(existing?.mood ?? 'calm');
  const [tag, setTag] = useState(existing?.tag ?? DIARY_TAGS[0]);
  const [savedToast, setSavedToast] = useState(false);

  const [query, setQuery] = useState('');
  const [filterTag, setFilterTag] = useState<string>('Tất cả');

  useEffect(() => {
    const found = diaries.find((d) => d.date === selectedDate);
    setTitle(found?.title ?? '');
    setContent(found?.content ?? '');
    setHighlight(found?.highlight ?? '');
    setMood(found?.mood ?? 'calm');
    setTag(found?.tag ?? DIARY_TAGS[0]);
    setSavedToast(false);
  }, [selectedDate, diaries]);

  // 7-day strip ending on today
  const weekDays = useMemo(() => {
    const todayKey = formatDateKey(new Date());
    return Array.from({ length: 7 }, (_, i) => shiftDateKey(todayKey, i - 6));
  }, []);

  const dayStats = (dateKey: string) => {
    const hasDiary = diaries.some((d) => d.date === dateKey);
    const hasEntry = entries.some((e) => e.date === dateKey);
    return { hasDiary, hasEntry };
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() && !content.trim()) return;
    onSaveDiary({
      id: existing?.id ?? `diary-${selectedDate}`,
      date: selectedDate,
      updatedAt: new Date().toISOString(),
      title: title.trim() || `Nhật ký ${formatReadableDate(selectedDate)}`,
      content: content.trim(),
      highlight: highlight.trim() || undefined,
      mood,
      tag,
    });
    setSavedToast(true);
    setTimeout(() => setSavedToast(false), 2000);
  };

  const filteredDiaries = [...diaries]
    .filter((d) => (filterTag === 'Tất cả' ? true : d.tag === filterTag))
    .filter((d) => {
      const q = query.toLowerCase().trim();
      if (!q) return true;
      return (
        d.title.toLowerCase().includes(q) ||
        d.content.toLowerCase().includes(q) ||
        (d.highlight ?? '').toLowerCase().includes(q)
      );
    })
    .sort((a, b) => b.date.localeCompare(a.date));

  const dayCalories = entries
    .filter((e) => e.date === selectedDate && e.type === 'meal')
    .reduce((sum, m) => sum + (m.calories ?? 0), 0);

  return (
    <div className="space-y-5">
      <div>
        <p className="text-[13px] font-medium text-[#6E6E73]">
          Hành trình & suy nghĩ
        </p>
        <h1 className="text-[30px] sm:text-[34px] font-semibold tracking-tight text-[#1D1D1F] leading-tight">
          Nhật ký
        </h1>
      </div>

      {/* Week selector strip */}
      <div className="apple-card p-2.5 grid grid-cols-7 gap-1">
        {weekDays.map((dk) => {
          const active = dk === selectedDate;
          const stats = dayStats(dk);
          return (
            <button
              key={dk}
              type="button"
              onClick={() => onChangeDate(dk)}
              className={`flex flex-col items-center py-2.5 rounded-2xl transition-all ${
                active
                  ? 'bg-[#1D1D1F] text-white shadow-sm'
                  : 'text-[#1D1D1F] hover:bg-[#F5F5F7]'
              }`}
            >
              <span
                className={`text-[11px] font-medium ${
                  active ? 'text-white/75' : 'text-[#8E8E93]'
                }`}
              >
                {getShortWeekday(dk)}
              </span>
              <span className="text-[15px] font-semibold tabular-nums mt-0.5">
                {getDayNumber(dk)}
              </span>
              <div className="flex gap-1 mt-1 h-1.5">
                {stats.hasDiary && (
                  <span
                    className={`w-1.5 h-1.5 rounded-full ${
                      active ? 'bg-white' : 'bg-[#5E5CE6]'
                    }`}
                  />
                )}
                {stats.hasEntry && (
                  <span
                    className={`w-1.5 h-1.5 rounded-full ${
                      active ? 'bg-[#FF9F0A]' : 'bg-[#FF6B35]'
                    }`}
                  />
                )}
              </div>
            </button>
          );
        })}
      </div>

      {/* Editor card */}
      <form onSubmit={handleSave} className="apple-card p-5 space-y-4">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <div className="flex items-center gap-2">
            <span className="text-[12px] font-semibold uppercase tracking-wider text-[#5E5CE6]">
              {formatReadableDate(selectedDate)}
            </span>
            <span className="text-[#D1D1D6]">•</span>
            <span className="text-[12px] text-[#6E6E73] tabular-nums">
              {dayCalories.toLocaleString('vi-VN')} kcal
            </span>
          </div>
          <div className="flex items-center gap-1">
            {(Object.keys(MOOD_META) as MoodType[]).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setMood(m)}
                title={MOOD_META[m].label}
                className={`w-8 h-8 rounded-full text-[15px] flex items-center justify-center transition-all ${
                  mood === m
                    ? 'ring-2 ring-[#1D1D1F] bg-white shadow-sm'
                    : 'bg-[#F5F5F7] opacity-65 hover:opacity-100'
                }`}
              >
                {MOOD_META[m].emoji}
              </button>
            ))}
          </div>
        </div>

        <input
          type="text"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="Tiêu đề ngắn cho ngày hôm nay..."
          className="w-full text-[20px] font-semibold text-[#1D1D1F] placeholder:text-[#AEAEB2] bg-transparent focus:outline-none"
        />

        <textarea
          rows={5}
          value={content}
          onChange={(e) => setContent(e.target.value)}
          placeholder="Hôm nay của bạn thế nào? Có điều gì khiến bạn thấy vui, bình yên hay muốn ghi nhớ lại?"
          className="w-full text-[15px] leading-relaxed text-[#1D1D1F] placeholder:text-[#AEAEB2] bg-[#F5F5F7]/70 rounded-2xl p-4 focus:outline-none focus:ring-2 focus:ring-[#5E5CE6]/25 resize-none"
        />

        <div className="flex items-center gap-2 px-3.5 py-2.5 rounded-2xl bg-[#F5F5F7]/70">
          <Sparkles className="w-4 h-4 text-[#5E5CE6] shrink-0" />
          <input
            type="text"
            value={highlight}
            onChange={(e) => setHighlight(e.target.value)}
            placeholder="Điểm nhấn nhỏ hôm nay (VD: Uống đủ nước, đi bộ 30 phút...)"
            className="flex-1 bg-transparent text-[13.5px] text-[#1D1D1F] placeholder:text-[#8E8E93] focus:outline-none"
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <div className="flex items-center gap-1.5 flex-wrap">
            {DIARY_TAGS.map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setTag(t)}
                className={`px-3 py-1 rounded-full text-[12px] font-medium transition-all ${
                  tag === t
                    ? 'bg-[#5E5CE6] text-white'
                    : 'bg-[#F2F2F7] text-[#6E6E73] hover:text-[#1D1D1F]'
                }`}
              >
                {t}
              </button>
            ))}
          </div>
          <button
            type="submit"
            className="flex items-center gap-1.5 px-5 py-2.5 rounded-full bg-[#1D1D1F] text-white text-[13.5px] font-medium hover:bg-[#3A3A3C] transition-colors"
          >
            <Check className="w-4 h-4" />
            {savedToast ? 'Đã lưu!' : 'Lưu nhật ký'}
          </button>
        </div>
      </form>

      {/* Archive */}
      <div className="space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <h2 className="text-[17px] font-semibold text-[#1D1D1F] px-1">
            Hành trình đã lưu
          </h2>
          <div className="flex items-center gap-2 px-3 py-2 rounded-full bg-white border border-black/5 shadow-sm">
            <Search className="w-3.5 h-3.5 text-[#8E8E93]" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Tìm trong nhật ký..."
              className="bg-transparent text-[13px] text-[#1D1D1F] placeholder:text-[#8E8E93] focus:outline-none w-40 sm:w-48"
            />
          </div>
        </div>

        <div className="flex gap-1.5 overflow-x-auto pb-1 no-scrollbar">
          {['Tất cả', ...DIARY_TAGS].map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setFilterTag(t)}
              className={`px-3 py-1 rounded-full text-[12px] font-medium whitespace-nowrap transition-colors ${
                filterTag === t
                  ? 'bg-[#1D1D1F] text-white'
                  : 'bg-white border border-black/5 text-[#6E6E73]'
              }`}
            >
              {t}
            </button>
          ))}
        </div>

        {filteredDiaries.length === 0 ? (
          <div className="apple-card p-6 text-center text-[13.5px] text-[#6E6E73]">
            Chưa có bài nhật ký nào khớp bộ lọc.
          </div>
        ) : (
          <div className="space-y-3">
            {filteredDiaries.map((d) => (
              <div
                key={d.id}
                onClick={() => onChangeDate(d.date)}
                className="apple-card p-4 sm:p-5 cursor-pointer hover:bg-white/95 transition-colors group"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-[12px] font-medium text-[#8E8E93] tabular-nums">
                      {formatReadableDate(d.date)} ({d.date})
                    </span>
                    <span className="px-2 py-0.5 rounded-full bg-[#5E5CE6]/10 text-[#5E5CE6] text-[11px] font-medium">
                      {d.tag}
                    </span>
                    <span className="text-[14px]">{MOOD_META[d.mood].emoji}</span>
                  </div>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onDeleteDiary(d.id);
                    }}
                    className="w-7 h-7 rounded-full flex items-center justify-center text-[#8E8E93] hover:text-[#FF3B30] hover:bg-[#FF3B30]/10 sm:opacity-0 sm:group-hover:opacity-100 transition-all"
                    aria-label="Xóa nhật ký"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
                <h3 className="text-[16px] font-semibold text-[#1D1D1F] mt-1.5">
                  {d.title}
                </h3>
                <p className="text-[14px] text-[#6E6E73] mt-1 line-clamp-3 leading-relaxed">
                  {d.content}
                </p>
                {d.highlight && (
                  <p className="text-[12px] text-[#5E5CE6] mt-2 font-medium">
                    ✦ {d.highlight}
                  </p>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
