import React, { useState } from 'react';
import { Camera, MapPin, Trash2, X } from 'lucide-react';
import { MOOD_META, type EntryType, type LogEntry } from '../types';
import { formatReadableDate, formatTime } from '../lib/dateUtils';

interface MomentsViewProps {
  entries: LogEntry[];
  onOpenCapture: (type: EntryType) => void;
  onDeleteEntry: (id: string) => void;
}

export const MomentsView: React.FC<MomentsViewProps> = ({
  entries,
  onOpenCapture,
  onDeleteEntry,
}) => {
  const [filter, setFilter] = useState<'all' | 'moment' | 'meal'>('all');
  const [activePhoto, setActivePhoto] = useState<LogEntry | null>(null);

  const photos = entries
    .filter((e) => Boolean(e.photoDataUrl))
    .filter((e) => (filter === 'all' ? true : e.type === filter))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

  return (
    <div className="space-y-5">
      <div className="flex items-end justify-between gap-3">
        <div>
          <p className="text-[13px] font-medium text-[#6E6E73]">
            Locket & ảnh nhanh
          </p>
          <h1 className="text-[30px] sm:text-[34px] font-semibold tracking-tight text-[#1D1D1F] leading-tight">
            Khoảnh khắc
          </h1>
        </div>
        <button
          type="button"
          onClick={() => onOpenCapture('moment')}
          className="flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#1D1D1F] text-white text-[13.5px] font-medium hover:bg-[#3A3A3C] transition-colors"
        >
          <Camera className="w-4 h-4" />
          Chụp ngay
        </button>
      </div>

      {/* Filter pills */}
      <div className="inline-flex items-center gap-1 p-1 rounded-full bg-[#E9E9EE]">
        {(
          [
            { key: 'all', label: 'Tất cả' },
            { key: 'moment', label: 'Đời thường' },
            { key: 'meal', label: 'Món ăn' },
          ] as const
        ).map((tab) => (
          <button
            key={tab.key}
            type="button"
            onClick={() => setFilter(tab.key)}
            className={`px-4 py-1.5 rounded-full text-[13px] font-medium transition-all ${
              filter === tab.key
                ? 'bg-white text-[#1D1D1F] shadow-sm'
                : 'text-[#6E6E73] hover:text-[#1D1D1F]'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Square Locket grid */}
      {photos.length === 0 ? (
        <div className="apple-card p-10 text-center space-y-2">
          <p className="text-[32px]">📸</p>
          <p className="text-[15.5px] font-semibold text-[#1D1D1F]">
            Chưa có khoảnh khắc nào
          </p>
          <p className="text-[13.5px] text-[#6E6E73]">
            Chụp một bức ảnh nhanh kiểu Locket để bắt đầu bộ sưu tập cá nhân.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 sm:gap-4">
          {photos.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setActivePhoto(item)}
              className="group relative aspect-square rounded-[26px] overflow-hidden bg-white border border-black/5 shadow-sm text-left"
            >
              <img
                src={item.photoDataUrl}
                alt={item.title}
                loading="lazy"
                decoding="async"
                className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
              />
              <div className="absolute inset-x-0 bottom-0 p-3 bg-gradient-to-t from-black/60 via-black/20 to-transparent">
                <p className="text-[12.5px] font-semibold text-white truncate">
                  {item.title}
                </p>
                <div className="flex items-center justify-between text-[11px] text-white/85 mt-0.5 tabular-nums">
                  <span>{formatReadableDate(item.date)}</span>
                  {item.type === 'meal' && item.calories !== undefined && (
                    <span>{item.calories} kcal</span>
                  )}
                </div>
              </div>
              {item.mood && (
                <span className="absolute top-2.5 right-2.5 w-7 h-7 rounded-full bg-white/85 backdrop-blur-md flex items-center justify-center text-[13px] shadow-sm">
                  {MOOD_META[item.mood].emoji}
                </span>
              )}
            </button>
          ))}
        </div>
      )}

      {/* Lightbox Modal */}
      {activePhoto && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 backdrop-blur-md p-4"
          onClick={() => setActivePhoto(null)}
        >
          <div
            className="w-full max-w-md bg-white rounded-[30px] overflow-hidden shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="relative aspect-square bg-[#F5F5F7]">
              <img
                src={activePhoto.photoDataUrl}
                alt={activePhoto.title}
                className="w-full h-full object-cover"
              />
              <button
                type="button"
                onClick={() => setActivePhoto(null)}
                className="absolute top-3 right-3 w-9 h-9 rounded-full bg-black/50 text-white flex items-center justify-center backdrop-blur-md"
                aria-label="Đóng"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-2.5">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-[12px] text-[#8E8E93] tabular-nums">
                    {formatReadableDate(activePhoto.date)} ·{' '}
                    {formatTime(activePhoto.createdAt)}
                  </p>
                  <h3 className="text-[18px] font-semibold text-[#1D1D1F] mt-0.5">
                    {activePhoto.title}
                  </h3>
                </div>
                {activePhoto.type === 'meal' && (
                  <span className="px-2.5 py-1 rounded-full bg-[#FFF4EE] text-[#C2410C] text-[12.5px] font-semibold tabular-nums shrink-0">
                    {activePhoto.calories ?? 0} kcal
                  </span>
                )}
              </div>

              {activePhoto.note && (
                <p className="text-[14px] text-[#6E6E73] leading-relaxed">
                  {activePhoto.note}
                </p>
              )}

              <div className="flex items-center justify-between pt-2 border-t border-black/5">
                <div className="flex items-center gap-2 text-[12.5px] text-[#6E6E73]">
                  {activePhoto.location && (
                    <span className="inline-flex items-center gap-1">
                      <MapPin className="w-3.5 h-3.5" />
                      {activePhoto.location}
                    </span>
                  )}
                  {activePhoto.mood && (
                    <span>
                      {MOOD_META[activePhoto.mood].emoji}{' '}
                      {MOOD_META[activePhoto.mood].label}
                    </span>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => {
                    onDeleteEntry(activePhoto.id);
                    setActivePhoto(null);
                  }}
                  className="inline-flex items-center gap-1 text-[12.5px] font-medium text-[#FF3B30] hover:bg-[#FF3B30]/10 px-2.5 py-1.5 rounded-full transition-colors"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Xóa
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
