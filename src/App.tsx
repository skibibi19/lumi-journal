import React, { Suspense, lazy, useEffect, useState } from 'react';
import {
  BookOpen,
  Camera,
  Home,
  Plus,
  Settings,
  Sparkles,
} from 'lucide-react';
import {
  type ActiveTab,
  type ChatMessage,
  type DiaryEntry,
  type EntryType,
  type LogEntry,
  type UserSettings,
} from './types';
import { DEFAULT_SETTINGS, dbApi } from './lib/db';
import { createSeedData, formatDateKey } from './lib/seedData';
import { TodayView } from './components/TodayView';

// Lazy-load secondary views and heavy modal for faster initial mobile paint
const MomentsView = lazy(() =>
  import('./components/MomentsView').then((m) => ({ default: m.MomentsView }))
);
const DiaryView = lazy(() =>
  import('./components/DiaryView').then((m) => ({ default: m.DiaryView }))
);
const AIView = lazy(() =>
  import('./components/AIView').then((m) => ({ default: m.AIView }))
);
const SettingsView = lazy(() =>
  import('./components/SettingsView').then((m) => ({ default: m.SettingsView }))
);
const CaptureModal = lazy(() =>
  import('./components/CaptureModal').then((m) => ({ default: m.CaptureModal }))
);

const ViewFallback: React.FC = () => (
  <div className="space-y-4 animate-pulse">
    <div className="h-8 w-40 rounded-2xl bg-black/5" />
    <div className="h-44 w-full rounded-[24px] bg-white/80 border border-black/5" />
    <div className="h-28 w-full rounded-[24px] bg-white/80 border border-black/5" />
  </div>
);

export const App: React.FC = () => {
  const [ready, setReady] = useState(false);
  const [activeTab, setActiveTab] = useState<ActiveTab>('today');
  const [selectedDate, setSelectedDate] = useState<string>(() => formatDateKey(new Date()));

  const [entries, setEntries] = useState<LogEntry[]>([]);
  const [diaries, setDiaries] = useState<DiaryEntry[]>([]);
  const [chats, setChats] = useState<ChatMessage[]>([]);
  const [settings, setSettings] = useState<UserSettings>(DEFAULT_SETTINGS);

  const [captureOpen, setCaptureOpen] = useState(false);
  const [captureType, setCaptureType] = useState<EntryType>('meal');

  const todayKey = formatDateKey(new Date());

  useEffect(() => {
    (async () => {
      try {
        const seeded = await dbApi.isSeeded();
        if (!seeded) {
          const seed = createSeedData();
          await dbApi.replaceAll({
            entries: seed.entries,
            diaries: seed.diaries,
            chats: seed.chats,
            settings: DEFAULT_SETTINGS,
          });
        }
        const [e, d, c, s] = await Promise.all([
          dbApi.getEntries(),
          dbApi.getDiaries(),
          dbApi.getChats(),
          dbApi.getSettings(),
        ]);
        setEntries(e);
        setDiaries(d);
        setChats(c.sort((a, b) => a.createdAt.localeCompare(b.createdAt)));
        setSettings(s);
      } finally {
        setReady(true);
      }
    })();
  }, []);

  const openCapture = (type: EntryType) => {
    setCaptureType(type);
    setCaptureOpen(true);
  };

  const handleSaveEntry = async (entry: LogEntry) => {
    setEntries((prev) => [entry, ...prev.filter((item) => item.id !== entry.id)]);
    await dbApi.saveEntry(entry);
  };

  const handleDeleteEntry = async (id: string) => {
    setEntries((prev) => prev.filter((item) => item.id !== id));
    await dbApi.deleteEntry(id);
  };

  const handleSaveDiary = async (diary: DiaryEntry) => {
    setDiaries((prev) => [diary, ...prev.filter((item) => item.date !== diary.date && item.id !== diary.id)]);
    await dbApi.saveDiary(diary);
  };

  const handleDeleteDiary = async (id: string) => {
    setDiaries((prev) => prev.filter((item) => item.id !== id));
    await dbApi.deleteDiary(id);
  };

  const handleAddChat = async (msg: ChatMessage) => {
    setChats((prev) => [...prev, msg]);
    await dbApi.saveChat(msg);
  };

  const handleClearChats = async () => {
    const welcome: ChatMessage = {
      id: `chat-welcome-${Date.now()}`,
      role: 'assistant',
      mode: 'standard',
      createdAt: new Date().toISOString(),
      content: 'Đã làm mới cuộc trò chuyện. Bạn muốn hỏi Lumi điều gì hôm nay?',
    };
    setChats([welcome]);
    await dbApi.clearChats();
    await dbApi.saveChat(welcome);
  };

  const handleSaveSettings = async (next: UserSettings) => {
    setSettings(next);
    await dbApi.saveSettings(next);
  };

  const handleExport = async () => {
    const data = await dbApi.exportAll();
    const blob = new Blob([JSON.stringify(data, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `lumi-backup-${todayKey}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImport = async (file: File) => {
    const text = await file.text();
    const parsed = JSON.parse(text);
    if (!Array.isArray(parsed.entries) || !Array.isArray(parsed.diaries)) {
      throw new Error('Invalid backup');
    }
    await dbApi.replaceAll(parsed);
    const [e, d, c, s] = await Promise.all([
      dbApi.getEntries(),
      dbApi.getDiaries(),
      dbApi.getChats(),
      dbApi.getSettings(),
    ]);
    setEntries(e);
    setDiaries(d);
    setChats(c.sort((a, b) => a.createdAt.localeCompare(b.createdAt)));
    setSettings(s);
  };

  const handleResetDemo = async () => {
    const seed = createSeedData();
    await dbApi.replaceAll({
      entries: seed.entries,
      diaries: seed.diaries,
      chats: seed.chats,
    });
    setEntries(seed.entries);
    setDiaries(seed.diaries);
    setChats(seed.chats);
    setSelectedDate(todayKey);
  };

  const navItems: Array<{
    id: ActiveTab;
    label: string;
    icon: React.FC<{ className?: string }>;
  }> = [
    { id: 'today', label: 'Hôm nay', icon: Home },
    { id: 'moments', label: 'Khoảnh khắc', icon: Camera },
    { id: 'diary', label: 'Nhật ký', icon: BookOpen },
    { id: 'ai', label: 'AI', icon: Sparkles },
    { id: 'settings', label: 'Cài đặt', icon: Settings },
  ];

  const todayDiary = diaries.find((d) => d.date === selectedDate);

  if (!ready) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F5F5F7]">
        <div className="flex flex-col items-center gap-3">
          <div className="w-11 h-11 rounded-[14px] bg-[#1D1D1F] flex items-center justify-center shadow-sm">
            <span className="w-4 h-4 rounded-full border-2 border-[#FF9F0A]" />
          </div>
          <p className="text-[13px] font-medium text-[#8E8E93]">Đang mở Lumi...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#F5F5F7] text-[#1D1D1F]">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex fixed inset-y-0 left-0 w-64 flex-col justify-between p-5 border-r border-black/5 bg-white/75 backdrop-blur-xl z-30">
        <div className="space-y-6">
          {/* Brand */}
          <div className="flex items-center gap-3 px-2 pt-1">
            <div className="w-10 h-10 rounded-[14px] bg-gradient-to-br from-[#1D1D1F] to-[#3A3A3C] flex items-center justify-center shadow-sm">
              <span className="w-4 h-4 rounded-full border-[2.5px] border-[#FF9F0A]" />
            </div>
            <div>
              <p className="text-[17px] font-semibold tracking-tight leading-none">
                Lumi
              </p>
              <p className="text-[11.5px] text-[#8E8E93] mt-0.5">
                Nhật ký & Calo
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => openCapture('meal')}
            className="w-full py-2.5 px-4 rounded-2xl bg-[#1D1D1F] text-white text-[14px] font-medium flex items-center justify-center gap-2 hover:bg-[#3A3A3C] active:scale-[0.99] transition-all shadow-sm"
          >
            <Plus className="w-4 h-4" />
            Ghi món / Chụp nhanh
          </button>

          <nav className="space-y-1">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-2xl text-[14px] font-medium transition-all ${
                    active
                      ? 'bg-[#1D1D1F]/7 text-[#1D1D1F]'
                      : 'text-[#6E6E73] hover:bg-black/[0.03] hover:text-[#1D1D1F]'
                  }`}
                >
                  <Icon
                    className={`w-[18px] h-[18px] ${
                      active ? 'text-[#1D1D1F]' : 'text-[#8E8E93]'
                    }`}
                  />
                  {item.label}
                </button>
              );
            })}
          </nav>
        </div>

        <div className="px-3 py-3 rounded-2xl bg-[#F5F5F7] text-[12px] text-[#6E6E73] leading-relaxed">
          <p className="font-semibold text-[#1D1D1F]">
            Xin chào, {settings.name}
          </p>
          <p className="mt-0.5">Dữ liệu hiện lưu riêng tư trên máy này.</p>
        </div>
      </aside>

      {/* Mobile Top Brand Bar */}
      <header className="lg:hidden sticky top-0 z-20 apple-glass border-b border-black/5 pt-safe">
        <div className="px-5 py-3 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-[10px] bg-gradient-to-br from-[#1D1D1F] to-[#3A3A3C] flex items-center justify-center">
              <span className="w-3.5 h-3.5 rounded-full border-2 border-[#FF9F0A]" />
            </div>
            <span className="text-[16px] font-semibold tracking-tight">Lumi</span>
          </div>
          <button
            type="button"
            onClick={() => setActiveTab('settings')}
            className={`w-9 h-9 rounded-full flex items-center justify-center transition-colors ${
              activeTab === 'settings'
                ? 'bg-[#1D1D1F] text-white'
                : 'bg-white/80 border border-black/5 text-[#6E6E73]'
            }`}
            aria-label="Cài đặt"
          >
            <Settings className="w-4 h-4" />
          </button>
        </div>
      </header>

      {/* Main Content Area */}
      <main className="lg:pl-64">
        <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-10 pt-5 pb-28 lg:py-10">
          {activeTab === 'today' && (
            <TodayView
              selectedDate={selectedDate}
              onChangeDate={setSelectedDate}
              entries={entries}
              diary={todayDiary}
              settings={settings}
              onOpenCapture={openCapture}
              onDeleteEntry={handleDeleteEntry}
              onGoToDiary={() => setActiveTab('diary')}
              onGoToAI={() => setActiveTab('ai')}
            />
          )}

          <Suspense fallback={<ViewFallback />}>
            {activeTab === 'moments' && (
              <MomentsView
                entries={entries}
                onOpenCapture={openCapture}
                onDeleteEntry={handleDeleteEntry}
              />
            )}

            {activeTab === 'diary' && (
              <DiaryView
                selectedDate={selectedDate}
                onChangeDate={setSelectedDate}
                diaries={diaries}
                entries={entries}
                onSaveDiary={handleSaveDiary}
                onDeleteDiary={handleDeleteDiary}
              />
            )}

            {activeTab === 'ai' && (
              <AIView
                chats={chats}
                entries={entries}
                diaries={diaries}
                settings={settings}
                todayKey={todayKey}
                onAddMessage={handleAddChat}
                onClearChats={handleClearChats}
                onGoToSettings={() => setActiveTab('settings')}
              />
            )}

            {activeTab === 'settings' && (
              <SettingsView
                settings={settings}
                onSaveSettings={handleSaveSettings}
                onExport={handleExport}
                onImport={handleImport}
                onResetDemo={handleResetDemo}
              />
            )}
          </Suspense>
        </div>
      </main>

      {/* Mobile Floating Frosted Bottom Tab Bar */}
      <nav className="lg:hidden fixed bottom-0 inset-x-0 z-30 px-3 pb-safe pointer-events-none">
        <div className="max-w-md mx-auto apple-glass-card rounded-[28px] px-2 py-1.5 flex items-center justify-around pointer-events-auto">
          <button
            type="button"
            onClick={() => setActiveTab('today')}
            className={`flex flex-col items-center gap-0.5 px-3 py-1.5 rounded-2xl transition-colors ${
              activeTab === 'today' ? 'text-[#1D1D1F]' : 'text-[#8E8E93]'
            }`}
          >
            <Home className="w-5 h-5" />
            <span className="text-[10px] font-medium">Hôm nay</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('moments')}
            className={`flex flex-col items-center gap-0.5 px-3 py-1.5 rounded-2xl transition-colors ${
              activeTab === 'moments' ? 'text-[#1D1D1F]' : 'text-[#8E8E93]'
            }`}
          >
            <Camera className="w-5 h-5" />
            <span className="text-[10px] font-medium">Ảnh</span>
          </button>

          <button
            type="button"
            onClick={() => openCapture('moment')}
            className="w-12 h-12 rounded-full bg-[#1D1D1F] text-white flex items-center justify-center shadow-lg active:scale-95 transition-transform -my-1"
            aria-label="Chụp nhanh hoặc ghi món"
          >
            <Plus className="w-6 h-6" />
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('diary')}
            className={`flex flex-col items-center gap-0.5 px-3 py-1.5 rounded-2xl transition-colors ${
              activeTab === 'diary' ? 'text-[#1D1D1F]' : 'text-[#8E8E93]'
            }`}
          >
            <BookOpen className="w-5 h-5" />
            <span className="text-[10px] font-medium">Nhật ký</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('ai')}
            className={`flex flex-col items-center gap-0.5 px-3 py-1.5 rounded-2xl transition-colors ${
              activeTab === 'ai' ? 'text-[#0071E3]' : 'text-[#8E8E93]'
            }`}
          >
            <Sparkles className="w-5 h-5" />
            <span className="text-[10px] font-medium">AI</span>
          </button>
        </div>
      </nav>

      {/* Capture / Quick Log Modal */}
      {captureOpen && (
        <Suspense fallback={null}>
          <CaptureModal
            open={captureOpen}
            initialType={captureType}
            dateKey={selectedDate}
            apiKey={settings.geminiApiKey}
            onClose={() => setCaptureOpen(false)}
            onSave={handleSaveEntry}
          />
        </Suspense>
      )}
    </div>
  );
};

export default App;
