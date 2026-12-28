import React from 'react';
import {
  Camera,
  ChevronLeft,
  ChevronRight,
  MapPin,
  Sparkles,
  Trash2,
  Utensils,
} from 'lucide-react';
import { CalorieRing } from './CalorieRing';
import {
  MEAL_META,
  MOOD_META,
  type DiaryEntry,
  type EntryType,
  type LogEntry,
  type UserSettings,
} from '../types';
import { formatFullDate, formatReadableDate, formatTime } from '../lib/dateUtils';
import { shiftDateKey } from '../lib/seedData';

interface TodayViewProps {
  selectedDate: string;
  onChangeDate: (date: string) => void;
  entries: LogEntry[];
  diary?: DiaryEntry;
  settings: UserSettings;
  onOpenCapture: (type: EntryType) => void;
  onDeleteEntry: (id: string) => void;
  onGoToDiary: () => void;
  onGoToAI: () => void;
}

export const TodayView: React.FC<TodayViewProps> = ({
  selectedDate,
  onChangeDate,
  entries,
  diary,
  settings,
  onOpenCapture,
  onDeleteEntry,
  onGoToDiary,
  onGoToAI,
}) => {
  const dayEntries = entries
    .filter((e) => e.date === selectedDate)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

  const meals = dayEntries.filter((e) => e.type === 'meal');
  const eaten = meals.reduce((sum, m) => sum + (m.calories ?? 0), 0);
  const protein = meals.reduce((sum, m) => sum + (m.macros?.protein ?? 0), 0);
  const carbs = meals.reduce((sum, m) => sum + (m.macros?.carbs ?? 0), 0);
  const fat = meals.reduce((sum, m) => sum + (m.macros?.fat ?? 0), 0);

  const macroRows = [
    {
      label: 'Đạm',
      value: protein,
      goal: settings.proteinGoal,
      color: '#34C759',
    },
    {
      label: 'Tinh bột',
      value: carbs,
      goal: settings.carbsGoal,
      color: '#007AFF',
    },
    {
      label: 'Chất béo',
      value: fat,
      goal: settings.fatGoal,
      color: '#FF9F0A',
    },
  ];

  return (
    <div className="space-y-5">
      {/* Header row with date switcher */}
      <div className="flex items-end justify-between gap-3">
        <div>
          <p className="text-[13px] font-medium text-[#6E6E73] capitalize">
            {formatFullDate(selectedDate)}
          </p>
          <h1 className="text-[30px] sm:text-[34px] font-semibold tracking-tight text-[#1D1D1F] leading-tight">
            {formatReadableDate(selectedDate)}
          </h1>
        </div>
        <div className="flex items-center gap-1 p-1 rounded-full bg-white border border-black/5 shadow-sm">
          <button
            type="button"
            onClick={() => onChangeDate(shiftDateKey(selectedDate, -1))}
            className="w-8 h-8 rounded-full flex items-center justify-center text-[#1D1D1F] hover:bg-[#F5F5F7] transition-colors"
            aria-label="Ngày trước"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => onChangeDate(shiftDateKey(selectedDate, 1))}
            className="w-8 h-8 rounded-full flex items-center justify-center text-[#1D1D1F] hover:bg-[#F5F5F7] transition-colors"
            aria-label="Ngày sau"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Hero Apple-Health Calorie Card */}
      <div className="apple-card p-5 sm:p-6">
        <div className="flex flex-col sm:flex-row items-center gap-6">
          <CalorieRing eaten={eaten} goal={settings.dailyCalorieGoal} />

          <div className="flex-1 w-full space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <div className="rounded-2xl bg-[#F5F5F7] px-3.5 py-2.5">
                <p className="text-[11px] font-medium text-[#6E6E73]">Đã nạp</p>
                <p className="text-[20px] font-semibold text-[#1D1D1F] tabular-nums">
                  {eaten.toLocaleString('vi-VN')}
                  <span className="text-[12px] font-normal text-[#8E8E93] ml-1">
                    kcal
                  </span>
                </p>
              </div>
              <div className="rounded-2xl bg-[#F5F5F7] px-3.5 py-2.5">
                <p className="text-[11px] font-medium text-[#6E6E73]">Mục tiêu</p>
                <p className="text-[20px] font-semibold text-[#1D1D1F] tabular-nums">
                  {settings.dailyCalorieGoal.toLocaleString('vi-VN')}
                  <span className="text-[12px] font-normal text-[#8E8E93] ml-1">
                    kcal
                  </span>
                </p>
              </div>
            </div>

            <div className="space-y-2.5">
              {macroRows.map((m) => {
                const pct = Math.min(100, (m.value / Math.max(1, m.goal)) * 100);
                return (
                  <div key={m.label} className="space-y-1">
                    <div className="flex justify-between text-[12px]">
                      <span className="font-medium text-[#1D1D1F]">{m.label}</span>
                      <span className="text-[#6E6E73] tabular-nums">
                        {m.value} / {m.goal} g
                      </span>
                    </div>
                    <div className="h-2 w-full rounded-full bg-[#F2F2F7] overflow-hidden">
                      <div
                        className="h-full rounded-full transition-all duration-500"
                        style={{ width: `${pct}%`, backgroundColor: m.color }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* Quick actions */}
        <div className="grid grid-cols-3 gap-2 sm:gap-2.5 mt-5 pt-4 border-t border-black/5">
          <button
            type="button"
            onClick={() => onOpenCapture('meal')}
            className="flex items-center justify-center gap-1.5 min-h-[44px] px-2 py-2.5 rounded-2xl bg-[#1D1D1F] text-white text-[12.5px] sm:text-[13px] font-medium whitespace-nowrap hover:bg-[#3A3A3C] active:scale-[0.97] transition-all"
          >
            <Utensils className="w-3.5 h-3.5 shrink-0" />
            Ghi món
          </button>
          <button
            type="button"
            onClick={() => onOpenCapture('moment')}
            className="flex items-center justify-center gap-1.5 min-h-[44px] px-2 py-2.5 rounded-2xl bg-[#F5F5F7] text-[#1D1D1F] text-[12.5px] sm:text-[13px] font-medium whitespace-nowrap hover:bg-[#E8E8ED] active:scale-[0.97] transition-all"
          >
            <Camera className="w-3.5 h-3.5 shrink-0" />
            Chụp nhanh
          </button>
          <button
            type="button"
            onClick={onGoToAI}
            className="flex items-center justify-center gap-1.5 min-h-[44px] px-2 py-2.5 rounded-2xl bg-[#0071E3]/10 text-[#0071E3] text-[12.5px] sm:text-[13px] font-medium whitespace-nowrap hover:bg-[#0071E3]/15 active:scale-[0.97] transition-all"
          >
            <Sparkles className="w-3.5 h-3.5 shrink-0" />
            Hỏi AI
          </button>
        </div>
      </div>

      {/* Today's diary preview */}
      <button
        type="button"
        onClick={onGoToDiary}
        className="w-full text-left apple-card p-4 sm:p-5 hover:bg-white/95 transition-colors flex items-start justify-between gap-4"
      >
        <div className="space-y-1 min-w-0">
          <div className="flex items-center gap-2">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-[#5E5CE6]">
              Nhật ký hôm nay
            </span>
            {diary?.mood && (
              <span className="text-[13px]" title={MOOD_META[diary.mood].label}>
                {MOOD_META[diary.mood].emoji}
              </span>
            )}
          </div>
          <p className="text-[15px] font-semibold text-[#1D1D1F] truncate">
            {diary ? diary.title : 'Chưa có dòng nhật ký nào cho ngày này'}
          </p>
          <p className="text-[13.5px] text-[#6E6E73] line-clamp-2">
            {diary
              ? diary.content
              : 'Chạm để viết vài dòng suy nghĩ hoặc ghi lại điều đáng nhớ hôm nay.'}
          </p>
        </div>
        <ChevronRight className="w-4 h-4 text-[#8E8E93] shrink-0 mt-1" />
      </button>

      {/* Timeline */}
      <div className="space-y-3">
        <div className="flex items-center justify-between px-1">
          <h2 className="text-[17px] font-semibold text-[#1D1D1F]">
            Dòng thời gian
          </h2>
          <span className="text-[12.5px] text-[#8E8E93] tabular-nums">
            {dayEntries.length} mục
          </span>
        </div>

        {dayEntries.length === 0 ? (
          <div className="apple-card p-8 text-center space-y-2">
            <p className="text-[28px]">🌿</p>
            <p className="text-[15px] font-medium text-[#1D1D1F]">
              Một ngày thật trống trải & yên tĩnh
            </p>
            <p className="text-[13px] text-[#6E6E73]">
              Bấm nút <strong>Ghi món</strong> hoặc <strong>Chụp nhanh</strong> để bắt
              đầu lưu lại ngày hôm nay.
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {dayEntries.map((entry) => (
              <div
                key={entry.id}
                className="apple-card p-3.5 sm:p-4 flex gap-3.5 items-start group"
              >
                {entry.photoDataUrl ? (
                  <img
                    src={entry.photoDataUrl}
                    alt={entry.title}
                    loading="lazy"
                    decoding="async"
                    className="w-20 h-20 sm:w-24 sm:h-24 rounded-[18px] object-cover shrink-0 border border-black/5"
                  />
                ) : (
                  <div className="w-12 h-12 rounded-[16px] bg-[#F5F5F7] flex items-center justify-center text-[20px] shrink-0">
                    {entry.type === 'meal'
                      ? MEAL_META[entry.mealCategory ?? 'snack'].icon
                      : entry.mood
                        ? MOOD_META[entry.mood].emoji
                        : '📷'}
                  </div>
                )}

                <div className="flex-1 min-w-0">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="text-[11.5px] font-medium text-[#8E8E93] tabular-nums">
                          {formatTime(entry.createdAt)}
                        </span>
                        <span className="text-[#D1D1D6]">•</span>
                        <span className="text-[11.5px] font-medium text-[#6E6E73]">
                          {entry.type === 'meal'
                            ? MEAL_META[entry.mealCategory ?? 'snack'].label
                            : 'Khoảnh khắc'}
                        </span>
                        {entry.aiEstimated && (
                          <span className="inline-flex items-center gap-0.5 text-[10.5px] font-semibold px-1.5 py-0.5 rounded-full bg-[#0071E3]/10 text-[#0071E3]">
                            <Sparkles className="w-2.5 h-2.5" />
                            AI
                          </span>
                        )}
                      </div>
                      <h3 className="text-[15.5px] font-semibold text-[#1D1D1F] leading-snug mt-0.5">
                        {entry.title}
                      </h3>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      {entry.type === 'meal' && (
                        <span className="px-2.5 py-1 rounded-full bg-[#FFF4EE] text-[#C2410C] text-[12.5px] font-semibold tabular-nums">
                          {entry.calories ?? 0} kcal
                        </span>
                      )}
                      <button
                        type="button"
                        onClick={() => onDeleteEntry(entry.id)}
                        className="w-7 h-7 rounded-full flex items-center justify-center text-[#8E8E93] hover:text-[#FF3B30] hover:bg-[#FF3B30]/10 transition-colors sm:opacity-0 sm:group-hover:opacity-100"
                        aria-label="Xóa mục"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {entry.note && (
                    <p className="text-[13.5px] text-[#6E6E73] mt-1 leading-relaxed">
                      {entry.note}
                    </p>
                  )}

                  <div className="flex items-center gap-2 flex-wrap mt-2">
                    {entry.type === 'meal' && entry.macros && (
                      <span className="text-[11.5px] text-[#8E8E93] tabular-nums">
                        Đạm {entry.macros.protein}g · Carb {entry.macros.carbs}g · Béo{' '}
                        {entry.macros.fat}g
                      </span>
                    )}
                    {entry.location && (
                      <span className="inline-flex items-center gap-1 text-[11.5px] text-[#6E6E73]">
                        <MapPin className="w-3 h-3" />
                        {entry.location}
                      </span>
                    )}
                    {entry.mood && (
                      <span
                        className="inline-flex items-center gap-1 text-[11px] font-medium px-2 py-0.5 rounded-full"
                        style={{
                          backgroundColor: MOOD_META[entry.mood].bg,
                          color: MOOD_META[entry.mood].color,
                        }}
                      >
                        {MOOD_META[entry.mood].emoji} {MOOD_META[entry.mood].label}
                      </span>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
