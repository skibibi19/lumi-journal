import React, { useRef, useState } from 'react';
import {
  Check,
  Download,
  KeyRound,
  RefreshCw,
  RotateCcw,
  Smartphone,
  Upload,
} from 'lucide-react';
import type { UserSettings } from '../types';
import { testGeminiApiKey } from '../lib/aiService';

interface SettingsViewProps {
  settings: UserSettings;
  onSaveSettings: (s: UserSettings) => void;
  onExport: () => Promise<void>;
  onImport: (file: File) => Promise<void>;
  onResetDemo: () => Promise<void>;
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  settings,
  onSaveSettings,
  onExport,
  onImport,
  onResetDemo,
}) => {
  const [form, setForm] = useState<UserSettings>(settings);
  const [saved, setSaved] = useState(false);
  const [statusMsg, setStatusMsg] = useState('');
  const [testingKey, setTestingKey] = useState(false);
  const [keyStatus, setKeyStatus] = useState<{ ok: boolean; text: string } | null>(
    null
  );
  const importRef = useRef<HTMLInputElement | null>(null);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSaveSettings({
      ...form,
      dailyCalorieGoal: Math.max(800, Math.round(Number(form.dailyCalorieGoal) || 2000)),
      proteinGoal: Math.max(20, Math.round(Number(form.proteinGoal) || 110)),
      carbsGoal: Math.max(20, Math.round(Number(form.carbsGoal) || 230)),
      fatGoal: Math.max(15, Math.round(Number(form.fatGoal) || 65)),
    });
    setSaved(true);
    setTimeout(() => setSaved(false), 2000);
  };

  return (
    <div className="space-y-5">
      <div>
        <p className="text-[13px] font-medium text-[#6E6E73]">
          Cá nhân hóa & dữ liệu
        </p>
        <h1 className="text-[30px] sm:text-[34px] font-semibold tracking-tight text-[#1D1D1F] leading-tight">
          Cài đặt
        </h1>
      </div>

      <form onSubmit={handleSubmit} className="space-y-5">
        {/* Profile & Goals */}
        <div className="apple-card p-5 space-y-4">
          <h2 className="text-[16px] font-semibold text-[#1D1D1F]">
            Hồ sơ & mục tiêu calo
          </h2>

          <div className="space-y-1.5">
            <label className="text-[12px] font-medium text-[#6E6E73]">
              Tên hiển thị
            </label>
            <input
              type="text"
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              className="w-full px-4 py-2.5 rounded-2xl bg-[#F5F5F7] text-[14.5px] text-[#1D1D1F] focus:outline-none focus:ring-2 focus:ring-[#0071E3]/25"
            />
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="p-3 rounded-2xl bg-[#FFF4EE]">
              <label className="text-[11px] font-medium text-[#C2410C]">
                Calo / ngày
              </label>
              <input
                type="number"
                value={form.dailyCalorieGoal}
                onChange={(e) =>
                  setForm({ ...form, dailyCalorieGoal: Number(e.target.value) })
                }
                className="w-full bg-transparent text-[18px] font-semibold text-[#1D1D1F] tabular-nums focus:outline-none mt-1"
              />
            </div>
            <div className="p-3 rounded-2xl bg-[#F5F5F7]">
              <label className="text-[11px] font-medium text-[#34C759]">
                Đạm (g)
              </label>
              <input
                type="number"
                value={form.proteinGoal}
                onChange={(e) =>
                  setForm({ ...form, proteinGoal: Number(e.target.value) })
                }
                className="w-full bg-transparent text-[18px] font-semibold text-[#1D1D1F] tabular-nums focus:outline-none mt-1"
              />
            </div>
            <div className="p-3 rounded-2xl bg-[#F5F5F7]">
              <label className="text-[11px] font-medium text-[#007AFF]">
                Carb (g)
              </label>
              <input
                type="number"
                value={form.carbsGoal}
                onChange={(e) =>
                  setForm({ ...form, carbsGoal: Number(e.target.value) })
                }
                className="w-full bg-transparent text-[18px] font-semibold text-[#1D1D1F] tabular-nums focus:outline-none mt-1"
              />
            </div>
            <div className="p-3 rounded-2xl bg-[#F5F5F7]">
              <label className="text-[11px] font-medium text-[#FF9F0A]">
                Béo (g)
              </label>
              <input
                type="number"
                value={form.fatGoal}
                onChange={(e) =>
                  setForm({ ...form, fatGoal: Number(e.target.value) })
                }
                className="w-full bg-transparent text-[18px] font-semibold text-[#1D1D1F] tabular-nums focus:outline-none mt-1"
              />
            </div>
          </div>
        </div>

        {/* AI API Key */}
        <div className="apple-card p-5 space-y-3">
          <div className="flex items-center gap-2">
            <KeyRound className="w-4 h-4 text-[#0071E3]" />
            <h2 className="text-[16px] font-semibold text-[#1D1D1F]">
              Kết nối Gemini AI (tùy chọn)
            </h2>
          </div>
          <p className="text-[13px] text-[#6E6E73] leading-relaxed">
            Dán API key từ Google AI Studio để bật tính năng{' '}
            <strong>nhìn ảnh món ăn tính calo</strong>, <strong>Tư duy sâu</strong>{' '}
            và <strong>Research web</strong>. Key chỉ lưu trên trình duyệt máy này
            (không gửi đi nơi khác). Khi chia sẻ cho người thân sau này, mình sẽ
            chuyển key lên server riêng cho an toàn.
          </p>
          <div className="flex flex-col sm:flex-row gap-2">
            <input
              type="password"
              value={form.geminiApiKey}
              onChange={(e) => {
                setForm({ ...form, geminiApiKey: e.target.value });
                setKeyStatus(null);
              }}
              placeholder="Dán API Key (AQ... hoặc AIza...)"
              className="flex-1 px-4 py-2.5 rounded-2xl bg-[#F5F5F7] text-[14px] text-[#1D1D1F] placeholder:text-[#8E8E93] focus:outline-none focus:ring-2 focus:ring-[#0071E3]/25 font-mono"
            />
            <button
              type="button"
              disabled={testingKey || !form.geminiApiKey.trim()}
              onClick={async () => {
                setTestingKey(true);
                setKeyStatus(null);
                try {
                  const res = await testGeminiApiKey(form.geminiApiKey);
                  setKeyStatus({
                    ok: true,
                    text: `Kết nối thành công! Đang dùng model: ${res.model}. Nhớ bấm "Lưu thay đổi".`,
                  });
                } catch (err) {
                  setKeyStatus({
                    ok: false,
                    text:
                      err instanceof Error
                        ? err.message
                        : 'Không kiểm tra được API Key.',
                  });
                } finally {
                  setTestingKey(false);
                }
              }}
              className="flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-2xl bg-[#0071E3]/10 text-[#0071E3] text-[13px] font-semibold hover:bg-[#0071E3]/15 disabled:opacity-40 transition-colors shrink-0"
            >
              {testingKey && <RefreshCw className="w-3.5 h-3.5 animate-spin" />}
              Kiểm tra
            </button>
          </div>
          {keyStatus && (
            <p
              className={`text-[12.5px] rounded-xl px-3 py-2 leading-relaxed ${
                keyStatus.ok
                  ? 'bg-[#34C759]/12 text-[#15803D]'
                  : 'bg-[#FF3B30]/10 text-[#B91C1C]'
              }`}
            >
              {keyStatus.text}
            </p>
          )}
        </div>

        <button
          type="submit"
          className="w-full sm:w-auto flex items-center justify-center gap-2 px-6 py-3 rounded-full bg-[#1D1D1F] text-white text-[14.5px] font-medium hover:bg-[#3A3A3C] transition-colors"
        >
          <Check className="w-4 h-4" />
          {saved ? 'Đã lưu cài đặt!' : 'Lưu thay đổi'}
        </button>
      </form>

      {/* Backup & Restore */}
      <div className="apple-card p-5 space-y-3">
        <h2 className="text-[16px] font-semibold text-[#1D1D1F]">
          Sao lưu dữ liệu trên máy
        </h2>
        <p className="text-[13px] text-[#6E6E73]">
          Hiện toàn bộ ảnh, món ăn và nhật ký đang lưu offline trong{' '}
          <strong>IndexedDB</strong> của trình duyệt. Bạn có thể xuất file JSON để
          lưu trữ hoặc chuyển sang thiết bị khác.
        </p>
        <div className="flex flex-wrap gap-2.5 pt-1">
          <button
            type="button"
            onClick={async () => {
              await onExport();
              setStatusMsg('Đã xuất file sao lưu JSON.');
            }}
            className="flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#F5F5F7] text-[#1D1D1F] text-[13px] font-medium hover:bg-[#E8E8ED] transition-colors"
          >
            <Download className="w-4 h-4" />
            Xuất JSON
          </button>
          <button
            type="button"
            onClick={() => importRef.current?.click()}
            className="flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#F5F5F7] text-[#1D1D1F] text-[13px] font-medium hover:bg-[#E8E8ED] transition-colors"
          >
            <Upload className="w-4 h-4" />
            Nhập JSON
          </button>
          <button
            type="button"
            onClick={async () => {
              await onResetDemo();
              setStatusMsg('Đã khôi phục dữ liệu mẫu ban đầu.');
            }}
            className="flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#FF3B30]/10 text-[#FF3B30] text-[13px] font-medium hover:bg-[#FF3B30]/15 transition-colors"
          >
            <RotateCcw className="w-4 h-4" />
            Dữ liệu mẫu
          </button>
          <input
            ref={importRef}
            type="file"
            accept="application/json"
            className="hidden"
            onChange={async (e) => {
              const f = e.target.files?.[0];
              if (!f) return;
              try {
                await onImport(f);
                setStatusMsg('Đã nhập dữ liệu thành công!');
              } catch {
                setStatusMsg('File JSON không hợp lệ.');
              } finally {
                e.target.value = '';
              }
            }}
          />
        </div>
        {statusMsg && (
          <p className="text-[12.5px] text-[#0071E3] font-medium">{statusMsg}</p>
        )}
      </div>

      {/* iPhone PWA install guide */}
      <div className="apple-card p-5 space-y-2.5">
        <div className="flex items-center gap-2">
          <Smartphone className="w-4 h-4 text-[#1D1D1F]" />
          <h2 className="text-[16px] font-semibold text-[#1D1D1F]">
            Cách cài Lumi như app thật trên iPhone
          </h2>
        </div>
        <ol className="text-[13.5px] text-[#6E6E73] space-y-1.5 list-decimal list-inside leading-relaxed">
          <li>Mở đường link app bằng trình duyệt <strong>Safari</strong> trên iPhone.</li>
          <li>Bấm nút <strong>Chia sẻ (Share)</strong> ở thanh dưới cùng.</li>
          <li>Chọn <strong>Thêm vào Màn hình chính (Add to Home Screen)</strong>.</li>
          <li>Mở icon <strong>Lumi</strong> ngoài màn hình chính để dùng toàn màn hình!</li>
        </ol>
      </div>
    </div>
  );
};
