import React, { useEffect, useRef, useState } from 'react';
import {
  Camera,
  ImagePlus,
  MapPin,
  Sparkles,
  Utensils,
  X,
  Check,
  RefreshCw,
} from 'lucide-react';
import {
  MEAL_META,
  MOOD_META,
  type EntryType,
  type LogEntry,
  type MealCategory,
  type MoodType,
} from '../types';
import { captureSquareVideoFrame, compressImageFile } from '../lib/imageUtils';
import { estimateMealWithAI } from '../lib/aiService';

interface CaptureModalProps {
  open: boolean;
  initialType: EntryType;
  dateKey: string;
  apiKey: string;
  onClose: () => void;
  onSave: (entry: LogEntry) => void;
}

export const CaptureModal: React.FC<CaptureModalProps> = ({
  open,
  initialType,
  dateKey,
  apiKey,
  onClose,
  onSave,
}) => {
  const [type, setType] = useState<EntryType>(initialType);
  const [title, setTitle] = useState('');
  const [note, setNote] = useState('');
  const [location, setLocation] = useState('');
  const [mood, setMood] = useState<MoodType>('happy');
  const [mealCategory, setMealCategory] = useState<MealCategory>('lunch');
  const [calories, setCalories] = useState('450');
  const [protein, setProtein] = useState('25');
  const [carbs, setCarbs] = useState('50');
  const [fat, setFat] = useState('14');
  const [photoDataUrl, setPhotoDataUrl] = useState<string | undefined>();
  const [aiEstimated, setAiEstimated] = useState(false);

  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState('');
  const [estimating, setEstimating] = useState(false);
  const [estimateNotice, setEstimateNotice] = useState('');

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (open) {
      setType(initialType);
      setTitle('');
      setNote('');
      setLocation('');
      setMood('happy');
      const hour = new Date().getHours();
      setMealCategory(
        hour < 10 ? 'breakfast' : hour < 14 ? 'lunch' : hour < 17 ? 'snack' : 'dinner'
      );
      setCalories('450');
      setProtein('25');
      setCarbs('50');
      setFat('14');
      setPhotoDataUrl(undefined);
      setAiEstimated(false);
      setEstimateNotice('');
      setCameraError('');
    } else {
      stopCamera();
    }
    return () => stopCamera();
  }, [open, initialType]);

  const stopCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setCameraActive(false);
  };

  const startCamera = async () => {
    setCameraError('');
    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraError('Thiết bị không hỗ trợ camera trực tiếp. Hãy chọn ảnh từ máy nhé.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'environment' } },
        audio: false,
      });
      streamRef.current = stream;
      setCameraActive(true);
      requestAnimationFrame(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          videoRef.current.play().catch(() => {});
        }
      });
    } catch {
      setCameraError('Chưa được cấp quyền camera. Bạn có thể chọn ảnh từ thư viện.');
    }
  };

  const handleSnap = () => {
    if (!videoRef.current) return;
    const shot = captureSquareVideoFrame(videoRef.current);
    if (shot) {
      setPhotoDataUrl(shot);
      stopCamera();
    }
  };

  const handlePickFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const compressed = await compressImageFile(file);
      setPhotoDataUrl(compressed);
      stopCamera();
    } catch {
      setCameraError('Không đọc được ảnh vừa chọn.');
    } finally {
      e.target.value = '';
    }
  };

  const handleAIEstimate = async () => {
    if (!title.trim() && !photoDataUrl) {
      setEstimateNotice('Hãy nhập tên món hoặc chụp ảnh trước nhé.');
      return;
    }
    setEstimating(true);
    setEstimateNotice('');
    try {
      const res = await estimateMealWithAI({
        description: title,
        photoDataUrl,
        apiKey,
      });
      setTitle(res.title);
      setCalories(String(res.calories));
      setProtein(String(res.protein));
      setCarbs(String(res.carbs));
      setFat(String(res.fat));
      setAiEstimated(res.usedLiveAI);
      setEstimateNotice(res.note);
    } catch (err) {
      setEstimateNotice(
        err instanceof Error ? err.message : 'Không thể ước lượng lúc này.'
      );
    } finally {
      setEstimating(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanTitle =
      title.trim() ||
      (type === 'meal' ? MEAL_META[mealCategory].label : 'Khoảnh khắc hôm nay');

    const entry: LogEntry = {
      id: `entry-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      type,
      date: dateKey,
      createdAt: new Date().toISOString(),
      title: cleanTitle,
      note: note.trim() || undefined,
      photoDataUrl,
      mood,
      location: location.trim() || undefined,
      ...(type === 'meal'
        ? {
            calories: Math.max(0, Math.round(Number(calories) || 0)),
            mealCategory,
            macros: {
              protein: Math.max(0, Math.round(Number(protein) || 0)),
              carbs: Math.max(0, Math.round(Number(carbs) || 0)),
              fat: Math.max(0, Math.round(Number(fat) || 0)),
            },
            aiEstimated,
          }
        : {}),
    };
    onSave(entry);
    onClose();
  };

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/35 backdrop-blur-sm p-0 sm:p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-label={type === 'meal' ? 'Ghi món ăn' : 'Lưu khoảnh khắc'}
        className="w-full sm:max-w-lg max-h-[92dvh] overflow-y-auto bg-white sm:rounded-[28px] rounded-t-[28px] shadow-2xl border border-black/5 pb-safe sm:pb-0"
      >
        {/* Header */}
        <div className="sticky top-0 z-10 flex items-center justify-between px-5 py-4 bg-white/90 backdrop-blur-md border-b border-black/5">
          <div className="flex items-center gap-2 p-1 rounded-full bg-[#F2F2F7]">
            <button
              type="button"
              onClick={() => setType('meal')}
              className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-[13px] font-medium transition-all ${
                type === 'meal'
                  ? 'bg-white text-[#1D1D1F] shadow-sm'
                  : 'text-[#6E6E73] hover:text-[#1D1D1F]'
              }`}
            >
              <Utensils className="w-3.5 h-3.5" />
              Món ăn
            </button>
            <button
              type="button"
              onClick={() => setType('moment')}
              className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-[13px] font-medium transition-all ${
                type === 'moment'
                  ? 'bg-white text-[#1D1D1F] shadow-sm'
                  : 'text-[#6E6E73] hover:text-[#1D1D1F]'
              }`}
            >
              <Camera className="w-3.5 h-3.5" />
              Khoảnh khắc
            </button>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-[#F2F2F7] flex items-center justify-center text-[#6E6E73] hover:text-[#1D1D1F] transition-colors"
            aria-label="Đóng"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-5">
          {/* Locket-style square photo frame */}
          <div className="flex flex-col items-center">
            <div className="relative w-full max-w-[260px] aspect-square rounded-[28px] overflow-hidden bg-[#F5F5F7] border border-black/5 flex items-center justify-center">
              {cameraActive ? (
                <>
                  <video
                    ref={videoRef}
                    playsInline
                    muted
                    autoPlay
                    className="w-full h-full object-cover"
                  />
                  <button
                    type="button"
                    onClick={handleSnap}
                    className="absolute bottom-3 left-1/2 -translate-x-1/2 w-14 h-14 rounded-full bg-white p-1 shadow-lg active:scale-95 transition-transform"
                    aria-label="Chụp ảnh"
                  >
                    <span className="block w-full h-full rounded-full border-2 border-[#1D1D1F]" />
                  </button>
                </>
              ) : photoDataUrl ? (
                <>
                  <img
                    src={photoDataUrl}
                    alt="Xem trước"
                    className="w-full h-full object-cover"
                  />
                  <button
                    type="button"
                    onClick={() => setPhotoDataUrl(undefined)}
                    className="absolute top-2.5 right-2.5 w-8 h-8 rounded-full bg-black/55 text-white flex items-center justify-center backdrop-blur-md"
                    aria-label="Xóa ảnh"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </>
              ) : (
                <div className="flex flex-col items-center text-center px-5 gap-3">
                  <div className="w-12 h-12 rounded-2xl bg-white shadow-sm flex items-center justify-center text-[#1D1D1F]">
                    <Camera className="w-5 h-5" />
                  </div>
                  <p className="text-[13px] text-[#6E6E73]">
                    {type === 'meal'
                      ? 'Chụp món ăn kiểu Locket để lưu & ước lượng calo'
                      : 'Chụp nhanh một khoảnh khắc đáng nhớ'}
                  </p>
                </div>
              )}
            </div>

            <div className="flex items-center gap-2 mt-3">
              <button
                type="button"
                onClick={cameraActive ? stopCamera : startCamera}
                className="flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-[#1D1D1F] text-white text-[13px] font-medium hover:bg-[#3A3A3C] transition-colors"
              >
                <Camera className="w-3.5 h-3.5" />
                {cameraActive ? 'Tắt camera' : 'Mở camera'}
              </button>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-[#F2F2F7] text-[#1D1D1F] text-[13px] font-medium hover:bg-[#E5E5EA] transition-colors"
              >
                <ImagePlus className="w-3.5 h-3.5" />
                Chọn ảnh
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={handlePickFile}
              />
            </div>

            {cameraError && (
              <p className="text-[12px] text-[#FF3B30] mt-2 text-center">{cameraError}</p>
            )}
          </div>

          {/* Title + AI estimate */}
          <div className="space-y-2">
            <label className="block text-[12px] font-medium text-[#6E6E73]">
              {type === 'meal' ? 'Tên món ăn' : 'Tiêu đề khoảnh khắc'}
            </label>
            <div className="flex gap-2">
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder={
                  type === 'meal'
                    ? 'VD: Phở bò tái, cơm tấm sườn...'
                    : 'VD: Ly cà phê buổi chiều...'
                }
                className="flex-1 px-4 py-2.5 rounded-2xl bg-[#F5F5F7] text-[14.5px] text-[#1D1D1F] placeholder:text-[#8E8E93] focus:outline-none focus:ring-2 focus:ring-[#0071E3]/30"
              />
              {type === 'meal' && (
                <button
                  type="button"
                  onClick={handleAIEstimate}
                  disabled={estimating}
                  className="flex items-center gap-1.5 px-3.5 py-2.5 rounded-2xl bg-[#0071E3]/10 text-[#0071E3] text-[13px] font-semibold hover:bg-[#0071E3]/15 transition-colors disabled:opacity-60 shrink-0"
                  title="Ước lượng calo bằng AI"
                >
                  {estimating ? (
                    <RefreshCw className="w-4 h-4 animate-spin" />
                  ) : (
                    <Sparkles className="w-4 h-4" />
                  )}
                  <span className="hidden sm:inline">AI tính</span>
                </button>
              )}
            </div>
            {estimateNotice && (
              <p className="text-[12px] text-[#0071E3] bg-[#0071E3]/8 rounded-xl px-3 py-2">
                {estimateNotice}
              </p>
            )}
          </div>

          {/* Meal specific controls */}
          {type === 'meal' && (
            <div className="space-y-4">
              <div className="grid grid-cols-4 gap-1.5">
                {(Object.keys(MEAL_META) as MealCategory[]).map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setMealCategory(cat)}
                    className={`py-2 px-1 rounded-2xl text-[12px] font-medium transition-all flex flex-col items-center gap-0.5 ${
                      mealCategory === cat
                        ? 'bg-[#1D1D1F] text-white'
                        : 'bg-[#F5F5F7] text-[#6E6E73] hover:text-[#1D1D1F]'
                    }`}
                  >
                    <span>{MEAL_META[cat].icon}</span>
                    <span>
                      {(() => {
                        const short = MEAL_META[cat].label.replace('Bữa ', '');
                        return short.charAt(0).toUpperCase() + short.slice(1);
                      })()}
                    </span>
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-4 gap-2">
                <div className="p-2.5 rounded-2xl bg-[#FFF4EE]">
                  <label className="block text-[11px] font-medium text-[#C2410C]">
                    Calo
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={calories}
                    onChange={(e) => setCalories(e.target.value)}
                    className="w-full bg-transparent text-[16px] font-semibold text-[#1D1D1F] tabular-nums focus:outline-none mt-0.5"
                  />
                </div>
                <div className="p-2.5 rounded-2xl bg-[#F5F5F7]">
                  <label className="block text-[11px] font-medium text-[#34C759]">
                    Đạm (g)
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={protein}
                    onChange={(e) => setProtein(e.target.value)}
                    className="w-full bg-transparent text-[16px] font-semibold text-[#1D1D1F] tabular-nums focus:outline-none mt-0.5"
                  />
                </div>
                <div className="p-2.5 rounded-2xl bg-[#F5F5F7]">
                  <label className="block text-[11px] font-medium text-[#007AFF]">
                    Carb (g)
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={carbs}
                    onChange={(e) => setCarbs(e.target.value)}
                    className="w-full bg-transparent text-[16px] font-semibold text-[#1D1D1F] tabular-nums focus:outline-none mt-0.5"
                  />
                </div>
                <div className="p-2.5 rounded-2xl bg-[#F5F5F7]">
                  <label className="block text-[11px] font-medium text-[#FF9F0A]">
                    Béo (g)
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={fat}
                    onChange={(e) => setFat(e.target.value)}
                    className="w-full bg-transparent text-[16px] font-semibold text-[#1D1D1F] tabular-nums focus:outline-none mt-0.5"
                  />
                </div>
              </div>
            </div>
          )}

          {/* Note & Mood */}
          <div className="space-y-2">
            <label className="block text-[12px] font-medium text-[#6E6E73]">
              Ghi chú ngắn
            </label>
            <textarea
              rows={2}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder={
                type === 'meal'
                  ? 'Cảm nhận món ăn, quán quen...'
                  : 'Bạn đang nghĩ gì ngay lúc này?'
              }
              className="w-full px-4 py-2.5 rounded-2xl bg-[#F5F5F7] text-[14.5px] text-[#1D1D1F] placeholder:text-[#8E8E93] focus:outline-none focus:ring-2 focus:ring-[#0071E3]/30 resize-none"
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              {(Object.keys(MOOD_META) as MoodType[]).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setMood(m)}
                  title={MOOD_META[m].label}
                  className={`w-9 h-9 rounded-full text-[17px] flex items-center justify-center transition-all ${
                    mood === m
                      ? 'ring-2 ring-[#1D1D1F] scale-105 bg-white shadow-sm'
                      : 'bg-[#F5F5F7] opacity-70 hover:opacity-100'
                  }`}
                >
                  {MOOD_META[m].emoji}
                </button>
              ))}
            </div>

            {type === 'moment' && (
              <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#F5F5F7]">
                <MapPin className="w-3.5 h-3.5 text-[#8E8E93]" />
                <input
                  type="text"
                  value={location}
                  onChange={(e) => setLocation(e.target.value)}
                  placeholder="Địa điểm"
                  className="bg-transparent text-[13px] text-[#1D1D1F] placeholder:text-[#8E8E93] focus:outline-none w-28"
                />
              </div>
            )}
          </div>

          <button
            type="submit"
            className="w-full py-3.5 rounded-2xl bg-[#1D1D1F] text-white font-semibold text-[15px] flex items-center justify-center gap-2 hover:bg-[#3A3A3C] active:scale-[0.99] transition-all"
          >
            <Check className="w-4 h-4" />
            {type === 'meal' ? 'Lưu bữa ăn' : 'Lưu khoảnh khắc'}
          </button>
        </form>
      </div>
    </div>
  );
};
