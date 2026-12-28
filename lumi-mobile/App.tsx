import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Animated,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import * as Haptics from 'expo-haptics';
import { Ionicons } from '@expo/vector-icons';
import {
  useFonts,
  BeVietnamPro_400Regular,
  BeVietnamPro_500Medium,
  BeVietnamPro_600SemiBold,
  BeVietnamPro_700Bold,
  BeVietnamPro_800ExtraBold,
  BeVietnamPro_900Black,
} from '@expo-google-fonts/be-vietnam-pro';
import {
  JetBrainsMono_500Medium,
  JetBrainsMono_700Bold,
} from '@expo-google-fonts/jetbrains-mono';
import {
  type ActiveTab,
  type ChatMessage,
  type DailyStepsMap,
  type DiaryEntry,
  type EntryType,
  type LogEntry,
  type UserSettings,
} from './src/types';
import { DEFAULT_SETTINGS, storage } from './src/lib/storage';
import { cloudSync } from './src/lib/cloudSync';
import { stravaService } from './src/lib/stravaService';
import { getSupabaseClient } from './src/lib/supabase';
import { createSeedData } from './src/lib/seedData';
import { formatDateKey } from './src/lib/dateUtils';
import { COLORS, DISPLAY, MONO, ThemeContext, applyThemeToColors } from './src/theme';
import { getThemePreset, type ThemeId } from './src/lib/themePresets';
import { TodayScreen } from './src/screens/TodayScreen';
import { MomentsScreen } from './src/screens/MomentsScreen';
import { DiaryScreen } from './src/screens/DiaryScreen';
import { AIScreen } from './src/screens/AIScreen';
import { ProgressScreen } from './src/screens/ProgressScreen';
import { SettingsScreen } from './src/screens/SettingsScreen';
import { CaptureModal } from './src/components/CaptureModal';
import { AuthModal } from './src/components/AuthModal';
import { FloatingInstantStack } from './src/components/FloatingInstantStack';
import { SMOOTH_EASE } from './src/components/AppleMotion';
import {
  AmbientBackdrop,
  HardwareKey,
  LiveLed,
  LumiBrandMark,
} from './src/components/ArtElements';

const TAB_ORDER: Record<ActiveTab, number> = {
  today: 0,
  moments: 1,
  diary: 2,
  ai: 3,
  progress: 4,
  settings: 5,
};

function LumiApp() {
  const [ready, setReady] = useState(false);
  const [activeTab, setActiveTab] = useState<ActiveTab>('today');
  const [selectedDate, setSelectedDate] = useState<string>(() =>
    formatDateKey(new Date())
  );

  const [entries, setEntries] = useState<LogEntry[]>([]);
  const [diaries, setDiaries] = useState<DiaryEntry[]>([]);
  const [chats, setChats] = useState<ChatMessage[]>([]);
  const [stepsMap, setStepsMap] = useState<DailyStepsMap>({});
  const [settings, setSettings] = useState<UserSettings>(DEFAULT_SETTINGS);

  const [captureOpen, setCaptureOpen] = useState(false);
  const [captureType, setCaptureType] = useState<EntryType>('meal');
  const [authOpen, setAuthOpen] = useState(false);
  const [userId, setUserId] = useState<string | null>(null);
  const [userEmail, setUserEmail] = useState<string | null>(null);
  const [syncing, setSyncing] = useState(false);
  const [syncingStrava, setSyncingStrava] = useState(false);

  const [fontsLoaded] = useFonts({
    ...Ionicons.font,
    BeVietnamPro_400Regular,
    BeVietnamPro_500Medium,
    BeVietnamPro_600SemiBold,
    BeVietnamPro_700Bold,
    BeVietnamPro_800ExtraBold,
    BeVietnamPro_900Black,
    JetBrainsMono_500Medium,
    JetBrainsMono_700Bold,
  });

  const todayKey = formatDateKey(new Date());
  const screenAnim = React.useRef(new Animated.Value(1)).current;
  const slideDir = React.useRef(1);
  const keyBounce = React.useRef<Record<ActiveTab, Animated.Value>>({
    today: new Animated.Value(1),
    moments: new Animated.Value(1),
    diary: new Animated.Value(1),
    ai: new Animated.Value(1),
    progress: new Animated.Value(1),
    settings: new Animated.Value(1),
  }).current;

  useEffect(() => {
    (async () => {
      try {
        const seeded = await storage.isSeeded();
        if (!seeded) {
          const seed = createSeedData();
          await Promise.all([
            storage.saveEntries(seed.entries),
            storage.saveDiaries(seed.diaries),
            storage.saveChats(seed.chats),
            storage.markSeeded(),
          ]);
        }
        const [e, d, c, st, s] = await Promise.all([
          storage.getEntries(),
          storage.getDiaries(),
          storage.getChats(),
          storage.getSteps(),
          storage.getSettings(),
        ]);
        setEntries(e);
        setDiaries(d);
        setChats(c.sort((a, b) => a.createdAt.localeCompare(b.createdAt)));
        setStepsMap(st);
        setSettings(s);

        // Restore Supabase session if configured
        const user = await cloudSync.getSessionUser().catch(() => null);
        if (user) {
          setUserId(user.id);
          setUserEmail(user.email ?? null);
        }
      } finally {
        setReady(true);
      }
    })();
  }, []);

  const switchTab = (tab: ActiveTab) => {
    if (tab !== activeTab) {
      Haptics.selectionAsync();
      // Determine smooth horizontal slide direction from tab order
      slideDir.current = TAB_ORDER[tab] >= TAB_ORDER[activeTab] ? 1 : -1;
      setActiveTab(tab);

      // Tactile dock key bounce
      keyBounce[tab].setValue(0.88);
      Animated.spring(keyBounce[tab], {
        toValue: 1,
        useNativeDriver: true,
        friction: 6,
        tension: 200,
      }).start();

      // Smooth directional slide + fade settle
      screenAnim.setValue(0);
      Animated.timing(screenAnim, {
        toValue: 1,
        duration: 290,
        easing: SMOOTH_EASE,
        useNativeDriver: true,
      }).start();
    }
  };

  const openCapture = (type: EntryType) => {
    setCaptureType(type);
    setCaptureOpen(true);
  };

  const pullFromCloud = async (uid: string) => {
    setSyncing(true);
    try {
      const remote = await cloudSync.fetchAll(uid);
      if (remote.entries.length > 0 || remote.diaries.length > 0) {
        setEntries(remote.entries);
        setDiaries(remote.diaries);
        await Promise.all([
          storage.saveEntries(remote.entries),
          storage.saveDiaries(remote.diaries),
        ]);
      }
      if (remote.chats.length > 0) {
        setChats(remote.chats);
        await storage.saveChats(remote.chats);
      }
      if (remote.steps && Object.keys(remote.steps).length > 0) {
        const mergedSteps = { ...stepsMap, ...remote.steps };
        setStepsMap(mergedSteps);
        await storage.saveSteps(mergedSteps);
      }
      if (remote.profile) {
        const merged = { ...settings, ...remote.profile };
        setSettings(merged);
        await storage.saveSettings(merged);
      }
    } finally {
      setSyncing(false);
    }
  };

  const pushAllToCloud = async (uid: string) => {
    setSyncing(true);
    try {
      await cloudSync.pushAllLocal(uid, { entries, diaries, chats, steps: stepsMap, settings });
    } finally {
      setSyncing(false);
    }
  };

  const handleUpdateSteps = async (
    date: string,
    count: number,
    source: 'manual' | 'ai' = 'manual'
  ) => {
    const next = { ...stepsMap, [date]: Math.max(0, Math.round(count)) };
    setStepsMap(next);
    await storage.saveSteps(next);
    if (userId) cloudSync.upsertSteps(userId, date, count, source).catch(() => {});
  };

  const handleSyncStrava = async () => {
    if (!userId) {
      Alert.alert('Cần đăng nhập', 'Đăng nhập tài khoản Cloud để đồng bộ Strava nhé.');
      return;
    }
    setSyncingStrava(true);
    try {
      const res = await stravaService.syncActivities(14);
      if (res.entries.length > 0) {
        const map = new Map(entries.map((e) => [e.id, e]));
        for (const item of res.entries) map.set(item.id, item);
        const merged = Array.from(map.values()).sort((a, b) =>
          b.createdAt.localeCompare(a.createdAt)
        );
        setEntries(merged);
        await storage.saveEntries(merged);
      }
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      Alert.alert(
        'Đồng bộ Strava hoàn tất!',
        `Đã kéo về ${res.syncedCount} buổi tập từ Garmin/Strava trong 14 ngày qua.`
      );
    } catch (err) {
      Alert.alert(
        'Lỗi đồng bộ Strava',
        err instanceof Error ? err.message : 'Kiểm tra kết nối Strava trong Cài đặt.'
      );
    } finally {
      setSyncingStrava(false);
    }
  };

  const handleSignOut = async () => {
    const supabase = await getSupabaseClient();
    if (supabase) await supabase.auth.signOut();
    setUserId(null);
    setUserEmail(null);
  };

  const handleSaveEntry = async (entry: LogEntry) => {
    const next = [entry, ...entries.filter((i) => i.id !== entry.id)];
    setEntries(next);
    await storage.saveEntries(next);
    if (userId) {
      cloudSync
        .upsertEntry(userId, entry)
        .then((synced) => {
          if (synced.photoUri !== entry.photoUri) {
            setEntries((prev) =>
              prev.map((p) => (p.id === synced.id ? synced : p))
            );
          }
        })
        .catch(() => {});
    }
  };

  const handleDeleteEntry = async (id: string) => {
    const next = entries.filter((i) => i.id !== id);
    setEntries(next);
    await storage.saveEntries(next);
    if (userId) cloudSync.deleteEntry(userId, id).catch(() => {});
  };

  const handleToggleFavorite = async (id: string) => {
    let updated: LogEntry | undefined;
    const next = entries.map((item) => {
      if (item.id === id) {
        updated = { ...item, isFavorite: !item.isFavorite };
        return updated;
      }
      return item;
    });
    setEntries(next);
    await storage.saveEntries(next);
    if (userId && updated) cloudSync.upsertEntry(userId, updated).catch(() => {});
  };

  const handleQuickAddFavorite = async (template: LogEntry) => {
    const cloned: LogEntry = {
      ...template,
      id: `entry-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      date: selectedDate,
      createdAt: new Date().toISOString(),
      isFavorite: false,
    };
    const next = [cloned, ...entries];
    setEntries(next);
    await storage.saveEntries(next);
    if (userId) cloudSync.upsertEntry(userId, cloned).catch(() => {});
  };

  const handleSaveDiary = async (diary: DiaryEntry) => {
    const next = [
      diary,
      ...diaries.filter((i) => i.date !== diary.date && i.id !== diary.id),
    ];
    setDiaries(next);
    await storage.saveDiaries(next);
    if (userId) cloudSync.upsertDiary(userId, diary).catch(() => {});
  };

  const handleDeleteDiary = async (id: string) => {
    const next = diaries.filter((i) => i.id !== id);
    setDiaries(next);
    await storage.saveDiaries(next);
    if (userId) cloudSync.deleteDiary(userId, id).catch(() => {});
  };

  const handleAddChat = (msg: ChatMessage) => {
    setChats((prev) => {
      const next = [...prev, msg];
      storage.saveChats(next);
      return next;
    });
    if (userId) cloudSync.insertChat(userId, msg).catch(() => {});
  };

  const handleClearChats = async () => {
    const welcome: ChatMessage = {
      id: `chat-welcome-${Date.now()}`,
      role: 'assistant',
      mode: 'standard',
      createdAt: new Date().toISOString(),
      content: 'SESSION RESET // READY. Nhập lệnh hoặc câu hỏi mới.',
    };
    setChats([welcome]);
    await storage.saveChats([welcome]);
    if (userId) {
      await cloudSync.clearChats(userId).catch(() => {});
      cloudSync.insertChat(userId, welcome).catch(() => {});
    }
  };

  const handleSaveSettings = async (next: UserSettings) => {
    setSettings(next);
    await storage.saveSettings(next);
    if (userId) cloudSync.upsertProfile(userId, next).catch(() => {});
  };

  const handleSetThemeId = (id: ThemeId) => {
    const preset = getThemePreset(id);
    applyThemeToColors(preset);
    setSettings((prev) => {
      const next = { ...prev, themeId: id };
      storage.saveSettings(next);
      return next;
    });
  };

  const handleDeleteAccount = async () => {
    if (userId) {
      await cloudSync.deleteMyAccount();
    }
    const seed = createSeedData();
    setUserId(null);
    setUserEmail(null);
    setEntries(seed.entries);
    setDiaries(seed.diaries);
    setChats(seed.chats);
    await Promise.all([
      storage.saveEntries(seed.entries),
      storage.saveDiaries(seed.diaries),
      storage.saveChats(seed.chats),
    ]);
  };

  const handleResetDemo = async () => {
    const seed = createSeedData();
    setEntries(seed.entries);
    setDiaries(seed.diaries);
    setChats(seed.chats);
    setSelectedDate(todayKey);
    await Promise.all([
      storage.saveEntries(seed.entries),
      storage.saveDiaries(seed.diaries),
      storage.saveChats(seed.chats),
    ]);
  };

  const activeTheme = getThemePreset(settings.themeId);
  applyThemeToColors(activeTheme);
  const tc = activeTheme.colors;

  if (!ready || !fontsLoaded) {
    return (
      <View style={[styles.loading, { backgroundColor: tc.bg }]}>
        <LumiBrandMark size={52} />
        <ActivityIndicator color={tc.signal} style={{ marginTop: 14 }} />
      </View>
    );
  }

  const todayDiary = diaries.find((d) => d.date === selectedDate);

  const dockKeys: Array<{ id: ActiveTab; idx: string; label: string }> = [
    { id: 'today', idx: '01', label: 'LOG' },
    { id: 'moments', idx: '02', label: 'CAM' },
  ];
  const dockKeysRight: Array<{ id: ActiveTab; idx: string; label: string }> = [
    { id: 'diary', idx: '03', label: 'JRN' },
    { id: 'ai', idx: '04', label: 'AI' },
  ];

  return (
    <ThemeContext.Provider value={{ theme: activeTheme, setThemeId: handleSetThemeId }}>
    <SafeAreaView style={[styles.safeRoot, { backgroundColor: tc.bg }]} edges={['top']}>
      <StatusBar style={activeTheme.isDark ? 'light' : 'dark'} />
      <AmbientBackdrop />

      {/* Instrument Top Rail */}
      <View style={[styles.topBar, { backgroundColor: tc.surface, borderBottomColor: tc.line }]}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <LumiBrandMark size={30} />
          <View>
            <Text style={[styles.brandText, { color: tc.ink }]}>LUMI</Text>
            <Text style={[styles.brandSub, { color: tc.inkSecondary }]}>
              {activeTheme.tag} // 01
            </Text>
          </View>
        </View>

        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <LiveLed label="REC" color={tc.signal} size={7} />
          <Pressable
            onPress={() => switchTab('progress')}
            style={[
              styles.cfgBtn,
              {
                borderColor: tc.line,
                backgroundColor: activeTab === 'progress' ? tc.cobalt : tc.bg,
              },
            ]}
          >
            <Text
              style={[
                styles.cfgTxt,
                { color: activeTab === 'progress' ? '#FFFFFF' : tc.ink },
              ]}
            >
              STAT
            </Text>
          </Pressable>
          <Pressable
            onPress={() => switchTab('settings')}
            style={[
              styles.cfgBtn,
              {
                borderColor: tc.line,
                backgroundColor: activeTab === 'settings' ? tc.volt : tc.bg,
              },
            ]}
          >
            <Text
              style={[
                styles.cfgTxt,
                { color: activeTab === 'settings' ? tc.onVolt : tc.ink },
              ]}
            >
              CFG
            </Text>
          </Pressable>
        </View>
      </View>

      {/* Active Screen with Smooth Directional Slide */}
      <Animated.View
        style={{
          flex: 1,
          opacity: screenAnim.interpolate({
            inputRange: [0, 0.4, 1],
            outputRange: [0.15, 0.85, 1],
          }),
          transform: [
            {
              translateX: screenAnim.interpolate({
                inputRange: [0, 1],
                outputRange: [slideDir.current * 44, 0],
              }),
            },
            {
              scale: screenAnim.interpolate({
                inputRange: [0, 1],
                outputRange: [0.985, 1],
              }),
            },
          ],
        }}
      >
        {activeTab === 'today' && (
          <TodayScreen
            selectedDate={selectedDate}
            onChangeDate={setSelectedDate}
            entries={entries}
            diary={todayDiary}
            settings={settings}
            onOpenCapture={openCapture}
            onDeleteEntry={handleDeleteEntry}
            onToggleFavorite={handleToggleFavorite}
            onQuickAddFavorite={handleQuickAddFavorite}
            onGoToDiary={() => switchTab('diary')}
            onGoToAI={() => switchTab('ai')}
          />
        )}

        {activeTab === 'moments' && (
          <MomentsScreen
            entries={entries}
            onOpenCapture={openCapture}
            onDeleteEntry={handleDeleteEntry}
          />
        )}

        {activeTab === 'diary' && (
          <DiaryScreen
            selectedDate={selectedDate}
            onChangeDate={setSelectedDate}
            diaries={diaries}
            entries={entries}
            onSaveDiary={handleSaveDiary}
            onDeleteDiary={handleDeleteDiary}
          />
        )}

        {activeTab === 'ai' && (
          <AIScreen
            chats={chats}
            entries={entries}
            diaries={diaries}
            settings={settings}
            todayKey={todayKey}
            onAddMessage={handleAddChat}
            onClearChats={handleClearChats}
            onGoToSettings={() => switchTab('settings')}
          />
        )}

        {activeTab === 'progress' && (
          <ProgressScreen
            entries={entries}
            stepsMap={stepsMap}
            settings={settings}
            userEmail={userEmail}
            syncingStrava={syncingStrava}
            onUpdateSteps={handleUpdateSteps}
            onSyncStrava={handleSyncStrava}
            onOpenCapture={openCapture}
            onGoToSettings={() => switchTab('settings')}
          />
        )}

        {activeTab === 'settings' && (
          <SettingsScreen
            settings={settings}
            userEmail={userEmail}
            syncing={syncing}
            syncingStrava={syncingStrava}
            onSyncStrava={handleSyncStrava}
            onSaveSettings={handleSaveSettings}
            onResetDemo={handleResetDemo}
            onOpenAuth={() => setAuthOpen(true)}
            onSignOut={handleSignOut}
            onDeleteAccount={handleDeleteAccount}
            onPushCloud={async () => {
              if (userId) await pushAllToCloud(userId);
            }}
            onPullCloud={async () => {
              if (userId) await pullFromCloud(userId);
            }}
          />
        )}
      </Animated.View>

      {/* Always-on mini Instant Photo Stack on core journal tabs (hidden on AI, STAT & CFG) */}
      <FloatingInstantStack
        visible={activeTab === 'today' || activeTab === 'moments' || activeTab === 'diary'}
        entries={entries}
        onPress={() => {
          if (activeTab === 'moments') {
            openCapture('moment');
          } else {
            switchTab('moments');
          }
        }}
      />

      {/* Bolted Hardware Key-Switch Dock */}
      <View style={[styles.dockOuter, { backgroundColor: tc.darkPlate, borderTopColor: tc.line }]}>
        <SafeAreaView edges={['bottom']} style={styles.dockSafe}>
          <View style={styles.dockBar}>
            {dockKeys.map((k) => {
              const active = activeTab === k.id;
              return (
                <Animated.View
                  key={k.id}
                  style={{ flex: 1, transform: [{ scale: keyBounce[k.id] }] }}
                >
                  <Pressable
                    onPress={() => switchTab(k.id)}
                    style={[
                      styles.keyCap,
                      active && { backgroundColor: tc.volt, borderColor: tc.volt },
                    ]}
                  >
                    <Text
                      style={[
                        styles.keyIdx,
                        active && { color: tc.onVolt, opacity: 0.72 },
                      ]}
                    >
                      {k.idx}
                    </Text>
                    <Text
                      style={[
                        styles.keyLabel,
                        active && { color: tc.onVolt },
                      ]}
                    >
                      {k.label}
                    </Text>
                  </Pressable>
                </Animated.View>
              );
            })}

            {/* Center Mechanical SHUTTER */}
            <HardwareKey
              shadowOffset={2}
              shadowColor="#000"
              onPress={() => {
                Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy);
                openCapture('meal');
              }}
              style={[styles.shutterBtn, { backgroundColor: tc.signal, borderColor: tc.line }]}
            >
              <Ionicons name="add" size={26} color={tc.onSignal} />
            </HardwareKey>

            {dockKeysRight.map((k) => {
              const active = activeTab === k.id;
              const isAi = k.id === 'ai';
              return (
                <Animated.View
                  key={k.id}
                  style={{ flex: 1, transform: [{ scale: keyBounce[k.id] }] }}
                >
                  <Pressable
                    onPress={() => switchTab(k.id)}
                    style={[
                      styles.keyCap,
                      active && {
                        backgroundColor: isAi ? tc.cobalt : tc.volt,
                        borderColor: isAi ? tc.cobalt : tc.volt,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.keyIdx,
                        active && { color: isAi ? '#FFFFFF' : tc.onVolt, opacity: 0.78 },
                      ]}
                    >
                      {k.idx}
                    </Text>
                    <Text
                      style={[
                        styles.keyLabel,
                        active && { color: isAi ? '#FFFFFF' : tc.onVolt },
                      ]}
                    >
                      {k.label}
                    </Text>
                  </Pressable>
                </Animated.View>
              );
            })}
          </View>
        </SafeAreaView>
      </View>

      <CaptureModal
        visible={captureOpen}
        initialType={captureType}
        dateKey={selectedDate}
        apiKey={settings.geminiApiKey}
        onClose={() => setCaptureOpen(false)}
        onSave={handleSaveEntry}
      />

      <AuthModal
        visible={authOpen}
        onClose={() => setAuthOpen(false)}
        onAuthed={async (uid, email) => {
          setUserId(uid);
          setUserEmail(email);
          await pullFromCloud(uid).catch(() => {});
        }}
      />
    </SafeAreaView>
    </ThemeContext.Provider>
  );
}

export default function App() {
  return (
    <SafeAreaProvider>
      <LumiAppShell />
    </SafeAreaProvider>
  );
}

function LumiAppShell() {
  return (
    <View style={Platform.OS === 'web' ? styles.webOuter : { flex: 1 }}>
      <View style={Platform.OS === 'web' ? styles.webPhoneFrame : { flex: 1 }}>
        <LumiApp />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  webOuter: {
    flex: 1,
    backgroundColor: '#191918',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 12,
  },
  webPhoneFrame: {
    flex: 1,
    width: '100%',
    maxWidth: 430,
    backgroundColor: '#191918',
    overflow: 'hidden',
    borderWidth: 2,
    borderColor: '#3A3A36',
  },
  safeRoot: { flex: 1, backgroundColor: COLORS.bg },
  loading: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: COLORS.bg,
    gap: 10,
  },
  loadingTxt: {
    fontFamily: MONO,
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 1.5,
    color: COLORS.ink,
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 9,
    backgroundColor: COLORS.surface,
    borderBottomWidth: 1.5,
    borderBottomColor: COLORS.ink,
  },
  brandText: {
    fontFamily: DISPLAY,
    fontSize: 17,
    fontWeight: '900',
    letterSpacing: 1.2,
    color: COLORS.ink,
    lineHeight: 18,
  },
  brandSub: {
    fontFamily: MONO,
    fontSize: 8.5,
    letterSpacing: 1,
    color: COLORS.inkSecondary,
    fontWeight: '700',
  },
  cfgBtn: {
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: 2,
    borderWidth: 1.5,
    borderColor: COLORS.ink,
    backgroundColor: COLORS.bg,
  },
  cfgTxt: {
    fontFamily: MONO,
    fontSize: 10.5,
    fontWeight: '700',
    letterSpacing: 0.8,
    color: COLORS.ink,
  },
  dockOuter: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: COLORS.darkPlate,
    borderTopWidth: 2,
    borderTopColor: COLORS.ink,
  },
  dockSafe: {
    paddingHorizontal: 10,
    paddingTop: 9,
    paddingBottom: Platform.OS === 'ios' ? 4 : 10,
  },
  dockBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 6,
  },
  keyCap: {
    flex: 1,
    alignItems: 'flex-start',
    justifyContent: 'center',
    backgroundColor: '#232320',
    borderWidth: 1,
    borderColor: '#3A3A35',
    borderRadius: 3,
    paddingVertical: 7,
    paddingHorizontal: 9,
  },
  keyCapActive: {
    backgroundColor: COLORS.volt,
    borderColor: COLORS.volt,
  },
  keyCapCobalt: {
    backgroundColor: COLORS.cobalt,
    borderColor: COLORS.cobalt,
  },
  keyIdx: {
    fontFamily: MONO,
    fontSize: 8.5,
    fontWeight: '700',
    color: '#7E7C74',
    letterSpacing: 0.5,
  },
  keyIdxActive: {
    color: COLORS.voltDark,
  },
  keyLabel: {
    fontFamily: DISPLAY,
    fontSize: 12.5,
    fontWeight: '800',
    color: '#ECEBE4',
    letterSpacing: 0.6,
    marginTop: 1,
  },
  keyLabelActive: {
    color: COLORS.ink,
  },
  shutterBtn: {
    width: 52,
    height: 46,
    borderRadius: 4,
    backgroundColor: COLORS.signal,
    borderWidth: 1.5,
    borderColor: '#111111',
    alignItems: 'center',
    justifyContent: 'center',
    marginHorizontal: 2,
  },
});
