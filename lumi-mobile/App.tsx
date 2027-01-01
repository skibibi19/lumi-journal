import React, { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Animated,
  AppState,
  Image,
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
  type AnimeLayoutId,
  type BeverageType,
  type ChatMessage,
  type CustomHeroConfig,
  type DailyHydrationMap,
  type DailyStepsMap,
  type DailyWeightMap,
  type DiaryEntry,
  type EntryType,
  type ExerciseDef,
  type LogEntry,
  type SavedMealCombo,
  type StrengthSession,
  type UserSettings,
  type WeekdayKey,
  type WeeklyWorkoutPlan,
} from './src/types';
import { DEFAULT_SETTINGS, storage } from './src/lib/storage';
import { cloudSync, runWithConcurrency } from './src/lib/cloudSync';
import { backupService } from './src/lib/backupService';
import { stravaService } from './src/lib/stravaService';
import { getSupabaseClient } from './src/lib/supabase';
import { createSeedData } from './src/lib/seedData';
import { DEFAULT_EXERCISES, DEFAULT_WEEKLY_PLAN, mergeExerciseCatalog } from './src/lib/exerciseCatalog';
import { getLayoutPreset } from './src/lib/layoutPresets';
import { LayoutContext, getLayoutSpec } from './src/lib/layoutContext';
import { formatDateKey } from './src/lib/dateUtils';
import { COLORS, DISPLAY, MONO, ThemeContext, applyThemeToColors } from './src/theme';
import { getThemePreset, type ThemeId } from './src/lib/themePresets';
import { configureSoundEngine, playSound } from './src/lib/soundEngine';
import { configureAIService } from './src/lib/aiService';
import {
  computeSideloadStatus,
  syncStandingLocalReminders,
} from './src/lib/notificationGuardian';
import { computeReactiveAtmosphere } from './src/lib/atmosphereEngine';
import { APP_BUILD_NUMBER, formatVersionStamp } from './src/lib/versionInfo';
import {
  buildUnifiedCardioSession,
  updateAdaptiveCoachMemory,
} from './src/lib/workoutSync';
import {
  applyBeverageToHydrationMap,
  computeDailyHydrationSummary,
  detectBeverageFromMealTitle,
  undoLastHydrationLog,
} from './src/lib/hydrationEngine';
import { BootIntroOverlay } from './src/components/BootIntroOverlay';
import type { OmniParsedItem } from './src/lib/omniParser';
import { SPORT_META } from './src/types';
import { RestTimerIsland } from './src/components/RestTimerIsland';
import { TodayScreen } from './src/screens/TodayScreen';
import { MomentsScreen } from './src/screens/MomentsScreen';
import { DiaryScreen } from './src/screens/DiaryScreen';
import { AIScreen } from './src/screens/AIScreen';
import { ProgressScreen } from './src/screens/ProgressScreen';
import { SettingsScreen } from './src/screens/SettingsScreen';
import { CaptureModal } from './src/components/CaptureModal';
import { AuthModal } from './src/components/AuthModal';
import { FloatingInstantStack } from './src/components/FloatingInstantStack';
import { LiquidDock } from './src/components/LiquidDock';
import { LayoutMeshBackdrop } from './src/components/LiquidGlass';
import { SMOOTH_EASE } from './src/components/AppleMotion';
import {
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
  const [todayKey, setTodayKey] = useState<string>(() => formatDateKey(new Date()));
  const [selectedDate, setSelectedDate] = useState<string>(() =>
    formatDateKey(new Date())
  );

  const [entries, setEntries] = useState<LogEntry[]>([]);
  const [diaries, setDiaries] = useState<DiaryEntry[]>([]);
  const [chats, setChats] = useState<ChatMessage[]>([]);
  const [stepsMap, setStepsMap] = useState<DailyStepsMap>({});
  const [catalog, setCatalog] = useState<ExerciseDef[]>(DEFAULT_EXERCISES);
  const [strengthSessions, setStrengthSessions] = useState<StrengthSession[]>([]);
  const [workoutPlan, setWorkoutPlan] = useState<WeeklyWorkoutPlan>(DEFAULT_WEEKLY_PLAN);
  const [weightsMap, setWeightsMap] = useState<DailyWeightMap>({});
  const [hydrationMap, setHydrationMap] = useState<DailyHydrationMap>({});
  const [settings, setSettings] = useState<UserSettings>(DEFAULT_SETTINGS);

  const [captureOpen, setCaptureOpen] = useState(false);
  const [captureType, setCaptureType] = useState<EntryType>('meal');
  const [captureOmni, setCaptureOmni] = useState(false);
  const [editingEntry, setEditingEntry] = useState<LogEntry | null>(null);
  const [diaryMode, setDiaryMode] = useState<'write' | 'strength' | 'legacy'>('write');
  const [trainingSubTab, setTrainingSubTab] = useState<'strength' | 'cardio' | undefined>(undefined);
  const [autoLoadSplit, setAutoLoadSplit] = useState(false);
  const [authOpen, setAuthOpen] = useState(false);
  const [userId, setUserId] = useState<string | null>(null);
  const [userEmail, setUserEmail] = useState<string | null>(null);
  const [syncing, setSyncing] = useState(false);
  const [syncingStrava, setSyncingStrava] = useState(false);
  const [introReplayNonce, setIntroReplayNonce] = useState(0);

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

  const backupInFlightRef = React.useRef(false);
  const lastBackupCheckRef = React.useRef(0);
  const prefetchedUrlsRef = React.useRef<Set<string>>(new Set());

  useEffect(() => {
    (async () => {
      try {
        // Single batched multiGet round-trip (9x faster cold boot)
        let boot = await storage.loadAllBootState();
        if (!boot.seeded) {
          const seed = createSeedData();
          await Promise.all([
            storage.saveEntries(seed.entries),
            storage.saveDiaries(seed.diaries),
            storage.saveChats(seed.chats),
            storage.markSeeded(),
          ]);
          boot = { ...boot, seeded: true, entries: seed.entries, diaries: seed.diaries, chats: seed.chats };
        }
        // Auto-reset 7-day sideload shield whenever a fresh IPA buildNumber is installed!
        const buildChanged = boot.settings.lastSeenBuildNumber !== APP_BUILD_NUMBER;
        const needsShieldInit = !boot.settings.sideloadRefreshedAt || buildChanged;
        const ensuredSettings: UserSettings = needsShieldInit
          ? {
              ...boot.settings,
              sideloadRefreshedAt: new Date().toISOString(),
              lastSeenBuildNumber: APP_BUILD_NUMBER,
            }
          : boot.settings;
        if (needsShieldInit) {
          storage.saveSettings(ensuredSettings).catch(() => {});
        }
        setEntries(boot.entries);
        setDiaries(boot.diaries);
        setChats(boot.chats);
        setStepsMap(boot.steps);
        setCatalog(boot.catalog);
        setStrengthSessions(boot.strengthSessions);
        setWorkoutPlan(boot.workoutPlan);
        setWeightsMap(boot.dailyWeights);
        setHydrationMap(boot.hydrationMap);
        setSettings(ensuredSettings);
        setReady(true);

        // Non-blocking background cloud restore & daily backup check
        cloudSync
          .getSessionUser()
          .then((user) => {
            if (!user) return;
            setUserId(user.id);
            setUserEmail(user.email ?? null);
            syncPendingAndPull(user.id, boot.entries, boot.diaries, boot.strengthSessions).catch(() => {});
            maybeAutoDailyBackup();
          })
          .catch(() => {});
      } catch {
        setReady(true);
      }
    })();
  }, []);

  // Auto-roll date across midnight & retry pending local photo uploads on resume
  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        const freshToday = formatDateKey(new Date());
        setTodayKey((prev) => {
          if (prev !== freshToday) {
            setSelectedDate((sel) => (sel === prev ? freshToday : sel));
            return freshToday;
          }
          return prev;
        });
        if (userId) {
          retryPendingLocalPhotos(userId);
          maybeAutoDailyBackup();
        }
      }
    });
    return () => sub.remove();
  }, [userId]);

  // Deduplicated & bounded image prefetch (only fetches NEW https:// URLs, max 4 concurrent)
  useEffect(() => {
    const fresh: string[] = [];
    for (const e of entries) {
      if (e.photoUri && /^https?:\/\//i.test(e.photoUri) && !prefetchedUrlsRef.current.has(e.photoUri)) {
        prefetchedUrlsRef.current.add(e.photoUri);
        fresh.push(e.photoUri);
      }
    }
    for (const d of diaries) {
      if (d.photoUri && /^https?:\/\//i.test(d.photoUri) && !prefetchedUrlsRef.current.has(d.photoUri)) {
        prefetchedUrlsRef.current.add(d.photoUri);
        fresh.push(d.photoUri);
      }
    }
    for (const s of strengthSessions) {
      if (s.photoUri && /^https?:\/\//i.test(s.photoUri) && !prefetchedUrlsRef.current.has(s.photoUri)) {
        prefetchedUrlsRef.current.add(s.photoUri);
        fresh.push(s.photoUri);
      }
    }
    if (fresh.length === 0) return;
    runWithConcurrency(fresh.slice(0, 30), 4, (url) => Image.prefetch(url).catch(() => {})).catch(() => {});
  }, [entries, diaries, strengthSessions]);

  const entriesRef = React.useRef<LogEntry[]>(entries);
  useEffect(() => {
    entriesRef.current = entries;
  }, [entries]);

  const diariesRef = React.useRef<DiaryEntry[]>(diaries);
  useEffect(() => {
    diariesRef.current = diaries;
  }, [diaries]);

  const strengthRef = React.useRef<StrengthSession[]>(strengthSessions);
  useEffect(() => {
    strengthRef.current = strengthSessions;
  }, [strengthSessions]);

  const retryPendingLocalPhotos = async (uid: string) => {
    const current = entriesRef.current;
    const pending = current.filter(
      (e) => e.photoUri && !/^https?:\/\//i.test(e.photoUri)
    );
    if (pending.length > 0) {
      let changed = false;
      let working = [...current];
      for (const item of pending) {
        try {
          const res = await cloudSync.upsertEntry(uid, item);
          if (res.entry.photoUri !== item.photoUri) {
            working = working.map((p) => (p.id === res.entry.id ? res.entry : p));
            changed = true;
          }
        } catch {
          // retry on next resume
        }
      }
      if (changed) {
        setEntries(working);
        await storage.saveEntries(working);
      }
    }

    const pendingDiaries = diariesRef.current.filter(
      (d) => d.photoUri && !/^https?:\/\//i.test(d.photoUri)
    );
    if (pendingDiaries.length > 0) {
      let dChanged = false;
      let dWork = [...diariesRef.current];
      for (const d of pendingDiaries) {
        try {
          const res = await cloudSync.upsertDiary(uid, d);
          if (res.diary.photoUri !== d.photoUri) {
            dWork = dWork.map((x) => (x.id === res.diary.id ? res.diary : x));
            dChanged = true;
          }
        } catch {
          // retry on next resume
        }
      }
      if (dChanged) {
        setDiaries(dWork);
        await storage.saveDiaries(dWork);
      }
    }

    const pendingStrength = strengthRef.current.filter(
      (s) => s.photoUri && !/^https?:\/\//i.test(s.photoUri)
    );
    if (pendingStrength.length > 0) {
      let sChanged = false;
      let sWork = [...strengthRef.current];
      for (const s of pendingStrength) {
        try {
          const res = await cloudSync.upsertStrengthSession(uid, s);
          if (res.session.photoUri !== s.photoUri) {
            sWork = sWork.map((x) => (x.id === res.session.id ? res.session : x));
            sChanged = true;
          }
        } catch {
          // retry on next resume
        }
      }
      if (sChanged) {
        setStrengthSessions(sWork);
        await storage.saveStrengthSessions(sWork);
      }
    }
  };

  // Mutex + persisted 24h cooldown eliminates the duplicate auto-backup race condition!
  const maybeAutoDailyBackup = async () => {
    if (backupInFlightRef.current) return;
    const now = Date.now();
    if (now - lastBackupCheckRef.current < 10 * 60 * 1000) return;
    lastBackupCheckRef.current = now;
    backupInFlightRef.current = true;
    try {
      const localTs = await storage.getLastAutoBackupMs();
      if (now - localTs < 24 * 60 * 60 * 1000) return;
      const list = await backupService.list();
      const latest = list[0];
      const ageMs = latest ? now - new Date(latest.created_at).getTime() : Infinity;
      if (ageMs > 24 * 60 * 60 * 1000) {
        await backupService.create('auto', `Tự động hằng ngày ${formatDateKey(new Date())}`);
        await storage.setLastAutoBackupMs(now);
      } else if (latest) {
        await storage.setLastAutoBackupMs(new Date(latest.created_at).getTime());
      }
    } catch {
      // silent background backup
    } finally {
      backupInFlightRef.current = false;
    }
  };

  const syncPendingAndPull = async (
    uid: string,
    localEntries: LogEntry[],
    localDiaries: DiaryEntry[] = [],
    localStrength: StrengthSession[] = []
  ) => {
    // 1. Push any local entries, diaries, and strength sessions whose photo hasn't reached Supabase yet
    const localMap = new Map(localEntries.map((e) => [e.id, e]));
    for (const item of localEntries) {
      if (item.photoUri && !/^https?:\/\//i.test(item.photoUri)) {
        try {
          const res = await cloudSync.upsertEntry(uid, item);
          localMap.set(res.entry.id, res.entry);
        } catch {
          // keep local copy safe
        }
      }
    }
    const localDiaryMap = new Map(localDiaries.map((d) => [d.date, d]));
    for (const d of localDiaries) {
      if (d.photoUri && !/^https?:\/\//i.test(d.photoUri)) {
        try {
          const res = await cloudSync.upsertDiary(uid, d);
          localDiaryMap.set(res.diary.date, res.diary);
        } catch {
          // keep local copy safe
        }
      }
    }
    const localStrMap = new Map(localStrength.map((s) => [s.id, s]));
    for (const s of localStrength) {
      if (s.photoUri && !/^https?:\/\//i.test(s.photoUri)) {
        try {
          const res = await cloudSync.upsertStrengthSession(uid, s);
          localStrMap.set(res.session.id, res.session);
        } catch {
          // keep local copy safe
        }
      }
    }
    // 2. Fetch remote truth so expired local file:// URIs get replaced by https://
    const remote = await cloudSync.fetchAll(uid);
    if (remote.entries.length > 0) {
      const mergedMap = new Map<string, LogEntry>();
      for (const r of remote.entries) mergedMap.set(r.id, r);
      // Preserve any local-only entry or pending photo whose upload hasn't completed yet
      for (const [id, loc] of localMap.entries()) {
        const rem = mergedMap.get(id);
        if (
          (!rem && loc.photoUri && !/^https?:\/\//i.test(loc.photoUri)) ||
          (rem && !rem.photoUri && loc.photoUri && !/^https?:\/\//i.test(loc.photoUri))
        ) {
          mergedMap.set(id, rem ? { ...rem, photoUri: loc.photoUri } : loc);
        }
      }
      const merged = Array.from(mergedMap.values()).sort((a, b) =>
        b.createdAt.localeCompare(a.createdAt)
      );
      setEntries(merged);
      await storage.saveEntries(merged);
    }
    if (remote.diaries.length > 0) {
      const dMap = new Map<string, DiaryEntry>();
      for (const r of remote.diaries) dMap.set(r.date, r);
      for (const [dateKey, loc] of localDiaryMap.entries()) {
        const rem = dMap.get(dateKey);
        if (
          (!rem && loc.photoUri && !/^https?:\/\//i.test(loc.photoUri)) ||
          (rem && !rem.photoUri && loc.photoUri && !/^https?:\/\//i.test(loc.photoUri))
        ) {
          dMap.set(dateKey, rem ? { ...rem, photoUri: loc.photoUri } : loc);
        }
      }
      const mergedDiaries = Array.from(dMap.values()).sort((a, b) =>
        b.date.localeCompare(a.date)
      );
      setDiaries(mergedDiaries);
      await storage.saveDiaries(mergedDiaries);
    }
    if (remote.chats.length > 0) {
      setChats(remote.chats);
      await storage.saveChats(remote.chats);
    }
    if (remote.steps && Object.keys(remote.steps).length > 0) {
      setStepsMap(remote.steps);
      await storage.saveSteps(remote.steps);
    }
    if (remote.catalog && remote.catalog.length > 0) {
      const mergedCat = mergeExerciseCatalog(remote.catalog);
      setCatalog(mergedCat);
      await storage.saveExerciseCatalog(mergedCat);
    }
    if (remote.strengthSessions && remote.strengthSessions.length > 0) {
      const sMap = new Map<string, StrengthSession>();
      for (const r of remote.strengthSessions) sMap.set(r.id, r);
      for (const [id, loc] of localStrMap.entries()) {
        const rem = sMap.get(id);
        if (
          (!rem && loc.photoUri && !/^https?:\/\//i.test(loc.photoUri)) ||
          (rem && !rem.photoUri && loc.photoUri && !/^https?:\/\//i.test(loc.photoUri))
        ) {
          sMap.set(id, rem ? { ...rem, photoUri: loc.photoUri } : loc);
        }
      }
      const mergedStrength = Array.from(sMap.values()).sort((a, b) =>
        b.date.localeCompare(a.date)
      );
      setStrengthSessions(mergedStrength);
      await storage.saveStrengthSessions(mergedStrength);
    }
    if (remote.workoutPlan) {
      setWorkoutPlan(remote.workoutPlan);
      await storage.saveWorkoutPlan(remote.workoutPlan);
    }
    if (remote.weights && Object.keys(remote.weights).length > 0) {
      setWeightsMap(remote.weights);
      await storage.saveDailyWeights(remote.weights);
    }
  };

  const switchTab = (tab: ActiveTab) => {
    if (tab !== activeTab) {
      Haptics.selectionAsync();
      playSound('switch');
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

  const openTrainingLog = (subTab?: 'strength' | 'cardio', dateOverride?: string, loadSplit = false) => {
    if (dateOverride) setSelectedDate(dateOverride);
    const targetPlan = dateOverride
      ? workoutPlan.schedule[String(new Date(`${dateOverride}T12:00:00`).getDay()) as WeekdayKey]
      : todayPlan;
    const resolvedSub: 'strength' | 'cardio' =
      subTab ??
      (targetPlan && targetPlan.type !== 'rest' && targetPlan.type !== 'strength'
        ? 'cardio'
        : 'strength');
    setDiaryMode('strength');
    setTrainingSubTab(resolvedSub);
    setAutoLoadSplit(loadSplit);
    switchTab('diary');
  };

  const openCapture = (type: EntryType) => {
    if (type === 'workout') {
      openTrainingLog();
      return;
    }
    setEditingEntry(null);
    setCaptureOmni(false);
    setCaptureType(type);
    setCaptureOpen(true);
  };

  const openOmniCapture = () => {
    setEditingEntry(null);
    setCaptureOmni(true);
    setCaptureType('meal');
    setCaptureOpen(true);
  };

  const openEditEntry = (entry: LogEntry) => {
    if (entry.type === 'workout') {
      const sub: 'strength' | 'cardio' =
        entry.workout?.sport && entry.workout.sport !== 'gym' ? 'cardio' : 'strength';
      openTrainingLog(sub, entry.date, false);
      return;
    }
    setEditingEntry(entry);
    setCaptureOmni(false);
    setCaptureType(entry.type);
    setCaptureOpen(true);
  };

  const handleSaveCoachMemoryFact = async (fact: string) => {
    const nextMem = updateAdaptiveCoachMemory({
      current: settings.coachMemory,
      sessions: strengthRef.current,
      entries: entriesRef.current,
      plan: workoutPlan,
      catalog,
      newUserFact: fact,
    });
    await handleSaveSettings({ ...settings, coachMemory: nextMem });
  };

  const handleSaveCombo = async (combo: SavedMealCombo) => {
    const existingList = settings.savedCombos ?? [];
    const nextCombos = [
      combo,
      ...existingList.filter((c) => c.name.toLowerCase() !== combo.name.toLowerCase()),
    ].slice(0, 14);
    await handleSaveSettings({ ...settings, savedCombos: nextCombos });
  };

  const handleDeleteCombo = async (id: string) => {
    const nextCombos = (settings.savedCombos ?? []).filter((c) => c.id !== id);
    await handleSaveSettings({ ...settings, savedCombos: nextCombos });
  };

  const handleSaveOmniBatch = async (
    items: OmniParsedItem[],
    photoUri?: string,
    photoBase64?: string
  ) => {
    playSound('success');
    let usedPhoto = false;
    for (const item of items) {
      if (item.kind === 'weight') {
        await handleUpdateWeight(selectedDate, item.weightKg);
      } else if (item.kind === 'water') {
        await handleAddHydration(
          selectedDate,
          item.beverageType,
          item.volumeMl,
          item.label,
          item.caffeineMg
        );
      } else if (item.kind === 'meal') {
        const attachPhoto = !usedPhoto && photoUri ? photoUri : undefined;
        const attachB64 = attachPhoto ? photoBase64 : undefined;
        if (attachPhoto) usedPhoto = true;
        await handleSaveEntry(
          {
            id: `entry-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
            type: 'meal',
            date: selectedDate,
            createdAt: new Date().toISOString(),
            title: item.title,
            photoUri: attachPhoto,
            calories: item.calories,
            mealCategory: item.mealCategory,
            macros: {
              protein: item.protein,
              carbs: item.carbs,
              fat: item.fat,
            },
            aiEstimated: true,
          },
          attachB64
        );
        if (settings.autoBeverageHydration !== false) {
          const bev = detectBeverageFromMealTitle(item.title);
          if (bev) {
            await handleAddHydration(
              selectedDate,
              bev.type,
              bev.volumeMl,
              item.title,
              bev.caffeineMg
            );
          }
        }
      } else if (item.kind === 'workout') {
        const attachPhoto = !usedPhoto && photoUri ? photoUri : undefined;
        const attachB64 = attachPhoto ? photoBase64 : undefined;
        if (attachPhoto) usedPhoto = true;
        // Unified 2-way sync: Omni workouts write into StrengthSession + FIELD LOG + Daily Quest!
        const existingSess = strengthRef.current.find((s) => s.date === selectedDate);
        const { session } = buildUnifiedCardioSession({
          date: selectedDate,
          sport: item.sport,
          title: item.title,
          durationMin: item.durationMin,
          distanceKm: item.distanceKm,
          pace: item.pace,
          avgHr: item.avgHr,
          caloriesBurned: item.caloriesBurned,
          photoUri: attachPhoto,
          existingSession: existingSess,
        });
        await handleSaveStrengthSession(session, attachB64);
      } else if (item.kind === 'diary') {
        const existingDiary = diariesRef.current.find((d) => d.date === selectedDate);
        const mergedContent = existingDiary?.content
          ? `${existingDiary.content}\n• ${item.noteLine}`
          : item.noteLine;
        await handleSaveDiary({
          id: existingDiary?.id ?? `diary-${selectedDate}`,
          date: selectedDate,
          updatedAt: new Date().toISOString(),
          title: existingDiary?.title || `Nhật ký ${selectedDate}`,
          content: mergedContent,
          mood: item.mood,
          tag: existingDiary?.tag ?? 'Hằng ngày',
          highlight: existingDiary?.highlight,
          photoUri: existingDiary?.photoUri,
        });
      }
    }
  };

  const handleUpdateWeight = async (date: string, weightKg: number) => {
    const next = { ...weightsMap, [date]: weightKg };
    setWeightsMap(next);
    await storage.saveDailyWeights(next);
    if (userId) cloudSync.upsertDailyWeight(userId, date, weightKg).catch(() => {});
  };

  const handleAddHydration = async (
    date: string,
    type: BeverageType,
    volumeMl?: number,
    label?: string,
    caffeineMg?: number
  ) => {
    setHydrationMap((prev) => {
      const next = applyBeverageToHydrationMap(prev, date, {
        type,
        volumeMl,
        label,
        caffeineMg,
      });
      storage.saveHydration(next).catch(() => {});
      return next;
    });
  };

  const handleUndoHydration = async (date: string) => {
    setHydrationMap((prev) => {
      const next = undoLastHydrationLog(prev, date);
      storage.saveHydration(next).catch(() => {});
      return next;
    });
  };

  const handleApplyAdaptiveTDEE = async (tdee: number) => {
    const goal = settings.biometrics?.goal ?? 'maintain';
    const delta = goal === 'cut' ? -450 : goal === 'bulk' ? 250 : 0;
    const minSafe = settings.biometrics?.sex === 'female' ? 1200 : 1400;
    const nextBase = Math.max(minSafe, Math.round((tdee + delta) / 10) * 10);
    const nextSettings: UserSettings = { ...settings, dailyCalorieGoal: nextBase };
    await handleSaveSettings(nextSettings);
    Alert.alert(
      'Đã áp dụng Adaptive TDEE!',
      `Mục tiêu nền mới: ${nextBase.toLocaleString('vi-VN')} kcal/ngày (từ TDEE thực tế ${tdee.toLocaleString('vi-VN')} kcal).`
    );
  };

  const handleUpdateCatalog = async (next: ExerciseDef[]) => {
    setCatalog(next);
    await storage.saveExerciseCatalog(next);
    if (userId) {
      for (const ex of next) {
        if (ex.isCustom || ex.aliases.length > 0) {
          cloudSync.upsertExercise(userId, ex).catch(() => {});
        }
      }
    }
  };

  const handleSaveWorkoutPlan = async (plan: WeeklyWorkoutPlan) => {
    setWorkoutPlan(plan);
    await storage.saveWorkoutPlan(plan);
    if (userId) cloudSync.upsertWorkoutPlan(userId, plan).catch(() => {});
  };

  const handleSaveStrengthSession = async (
    session: StrengthSession,
    photoBase64?: string
  ) => {
    const nextSessions = [
      session,
      ...strengthRef.current.filter((s) => s.id !== session.id),
    ].sort((a, b) => b.date.localeCompare(a.date));
    setStrengthSessions(nextSessions);
    await storage.saveStrengthSessions(nextSessions);

    let effectiveSession: StrengthSession = session;
    if (userId) {
      try {
        const res = await cloudSync.upsertStrengthSession(userId, session, photoBase64);
        effectiveSession = res.session;
        if (res.session.photoUri !== session.photoUri) {
          const syncedList = [
            res.session,
            ...strengthRef.current.filter((s) => s.id !== res.session.id),
          ].sort((a, b) => b.date.localeCompare(a.date));
          setStrengthSessions(syncedList);
          await storage.saveStrengthSessions(syncedList);
        }
        if (!res.photoUploaded && session.photoUri) {
          Alert.alert(
            'Ảnh buổi tập đã lưu trên máy',
            'Mạng yếu nên chưa tải ảnh lên Cloud được. Vault sẽ tự upload lại lần sau.'
          );
        }
      } catch {
        // keep local session & photo safe
      }
    }

    // 2-way link to FIELD LOG & daily burn-adjusted calories/macros!
    const linkedId = effectiveSession.linkedEntryId ?? `entry-gym-${effectiveSession.date}`;
    const existingEntry = entriesRef.current.find((e) => e.id === linkedId);
    const cardioItems = effectiveSession.exercises.filter((ex) => Boolean(ex.cardio));
    const strengthItems = effectiveSession.exercises.filter((ex) => !ex.cardio);
    const totalCardioKm = Number(
      cardioItems
        .reduce((sum, ex) => sum + (ex.cardio?.distanceKm ?? 0), 0)
        .toFixed(2)
    );
    const pureCardio = strengthItems.length === 0 && cardioItems.length > 0;
    const firstCardio = cardioItems[0];
    const sport = pureCardio
      ? firstCardio.exerciseId === 'treadmill_run'
        ? 'run'
        : firstCardio.exerciseId === 'swimming'
        ? 'swim'
        : firstCardio.exerciseId === 'cycling'
        ? 'cycle'
        : 'other'
      : 'gym';
    const accentEmoji =
      sport === 'run'
        ? '🏃'
        : sport === 'swim'
        ? '🏊'
        : sport === 'cycle'
        ? '🚴'
        : sport === 'other'
        ? '⚡'
        : '🏋️';
    const note = pureCardio
      ? `${cardioItems.length} bài cardio${totalCardioKm > 0 ? ` · ${totalCardioKm} km` : ''} · ${effectiveSession.durationMin} phút`
      : cardioItems.length > 0
      ? `${strengthItems.length} bài tạ · ${cardioItems.length} cardio${totalCardioKm > 0 ? ` (${totalCardioKm} km)` : ''} · Volume ${effectiveSession.totalVolume.toLocaleString('vi-VN')} kg`
      : `${strengthItems.length} bài · Volume ${effectiveSession.totalVolume.toLocaleString('vi-VN')} kg`;

    const linkedEntry: LogEntry = {
      id: linkedId,
      type: 'workout',
      date: effectiveSession.date,
      createdAt: existingEntry?.createdAt ?? new Date().toISOString(),
      title: effectiveSession.title,
      note,
      photoUri: effectiveSession.photoUri,
      accentEmoji,
      accentBg1: pureCardio ? '#E6FAFC' : '#EBF3FF',
      accentBg2: pureCardio ? '#CEF3F8' : '#D9E8FF',
      calories: effectiveSession.estimatedCalories,
      workout: {
        sport,
        durationMin: effectiveSession.durationMin,
        distanceKm: totalCardioKm > 0 ? totalCardioKm : undefined,
        pace: pureCardio && firstCardio.cardio?.pace ? firstCardio.cardio.pace : undefined,
        avgHr: pureCardio ? firstCardio.cardio?.avgHr : undefined,
        maxHr: pureCardio ? firstCardio.cardio?.maxHr : undefined,
        caloriesBurned: effectiveSession.estimatedCalories,
        source: 'manual',
      },
    };
    const passB64 =
      effectiveSession.photoUri && /^https?:\/\//i.test(effectiveSession.photoUri)
        ? undefined
        : photoBase64;
    await handleSaveEntry(linkedEntry, passB64);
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
      if (remote.catalog && remote.catalog.length > 0) {
        const mergedCat = mergeExerciseCatalog(remote.catalog);
        setCatalog(mergedCat);
        await storage.saveExerciseCatalog(mergedCat);
      }
      if (remote.strengthSessions && remote.strengthSessions.length > 0) {
        setStrengthSessions(remote.strengthSessions);
        await storage.saveStrengthSessions(remote.strengthSessions);
      }
      if (remote.workoutPlan) {
        setWorkoutPlan(remote.workoutPlan);
        await storage.saveWorkoutPlan(remote.workoutPlan);
      }
      if (remote.weights && Object.keys(remote.weights).length > 0) {
        const mergedW = { ...weightsMap, ...remote.weights };
        setWeightsMap(mergedW);
        await storage.saveDailyWeights(mergedW);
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
      const res = await cloudSync.pushAllLocal(uid, {
        entries,
        diaries,
        chats,
        steps: stepsMap,
        catalog,
        strengthSessions,
        workoutPlan,
        weights: weightsMap,
        settings,
      });
      setEntries(res.updatedEntries);
      setDiaries(res.updatedDiaries);
      setStrengthSessions(res.updatedStrengthSessions);
      await Promise.all([
        storage.saveEntries(res.updatedEntries),
        storage.saveDiaries(res.updatedDiaries),
        storage.saveStrengthSessions(res.updatedStrengthSessions),
      ]);
      if (res.failedPhotos > 0) {
        Alert.alert(
          'Đồng bộ gần hoàn tất',
          `Đã đồng bộ dữ liệu nhưng còn ${res.failedPhotos} ảnh chưa upload được. Ảnh vẫn nằm an toàn trên máy và sẽ tự thử lại khi mở app.`
        );
      }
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

  const handleSaveEntry = async (entry: LogEntry, photoBase64?: string) => {
    playSound('success');
    const next = [entry, ...entriesRef.current.filter((i) => i.id !== entry.id)];
    setEntries(next);
    await storage.saveEntries(next);
    if (userId) {
      cloudSync
        .upsertEntry(userId, entry, photoBase64)
        .then(async ({ entry: synced, photoUploaded }) => {
          if (synced.photoUri !== entry.photoUri) {
            // CRITICAL: persist permanent https:// Supabase URL back to AsyncStorage!
            const updatedList = [
              synced,
              ...entriesRef.current.filter((p) => p.id !== synced.id),
            ].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
            setEntries(updatedList);
            await storage.saveEntries(updatedList);
          }
          if (!photoUploaded && entry.photoUri) {
            Alert.alert(
              'Ảnh đã lưu trên máy',
              'Mạng yếu nên chưa tải ảnh lên Cloud được. Vault sẽ tự động upload lại lần sau khi mở app.'
            );
          }
        })
        .catch(() => {
          if (entry.photoUri) {
            Alert.alert(
              'Lưu tạm trên máy',
              'Chưa đồng bộ được bản ghi lên Cloud lúc này — dữ liệu & ảnh vẫn an toàn trong bộ nhớ app.'
            );
          }
        });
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
    if (userId && updated) {
      cloudSync
        .upsertEntry(userId, updated)
        .then(async ({ entry: synced }) => {
          if (synced.photoUri !== updated!.photoUri) {
            const list = entriesRef.current.map((p) => (p.id === synced.id ? synced : p));
            setEntries(list);
            await storage.saveEntries(list);
          }
        })
        .catch(() => {});
    }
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

  const handleSaveDiary = async (diary: DiaryEntry, photoBase64?: string) => {
    playSound('success');
    const next = [
      diary,
      ...diariesRef.current.filter((i) => i.date !== diary.date && i.id !== diary.id),
    ].sort((a, b) => b.date.localeCompare(a.date));
    setDiaries(next);
    await storage.saveDiaries(next);
    if (userId) {
      cloudSync
        .upsertDiary(userId, diary, photoBase64)
        .then(async ({ diary: synced, photoUploaded }) => {
          if (synced.photoUri !== diary.photoUri) {
            const updatedList = [
              synced,
              ...diariesRef.current.filter((p) => p.date !== synced.date && p.id !== synced.id),
            ].sort((a, b) => b.date.localeCompare(a.date));
            setDiaries(updatedList);
            await storage.saveDiaries(updatedList);
          }
          if (!photoUploaded && diary.photoUri) {
            Alert.alert(
              'Ảnh nhật ký đã lưu trên máy',
              'Mạng yếu nên chưa tải ảnh lên Cloud được. Vault sẽ tự upload lại lần sau.'
            );
          }
        })
        .catch(() => {});
    }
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

  const handleSaveCustomHero = async (
    slot: AnimeLayoutId,
    hero: CustomHeroConfig | null,
    options: { applyToAllSlots: boolean }
  ) => {
    const nextMap: Partial<Record<AnimeLayoutId, CustomHeroConfig>> = {
      ...(settings.customHeroes ?? {}),
    };
    const targets: AnimeLayoutId[] = options.applyToAllSlots
      ? ['jujutsu', 'clover', 'slayer']
      : [slot];
    for (const t of targets) {
      if (hero) nextMap[t] = hero;
      else delete nextMap[t];
    }
    const next: UserSettings = { ...settings, customHeroes: nextMap };
    setSettings(next);
    await storage.saveSettings(next);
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

  const baseTheme = getThemePreset(settings.themeId);
  const activeLayout = getLayoutPreset(settings.layoutMode);
  const layoutSpec = getLayoutSpec(activeLayout.id);
  // Guarantee 100% crisp readable contrast across ALL secondary tabs (STAT, CFG, JRN, CAM, AI):
  // - #4 Metro & #5 Darkroom use dark smoked-glass cards -> pair with dark `obsidian` theme tokens.
  // - #7 Thermal Receipt renders an elevated LIGHT paper roll (#FAFBF8) over a dark table canvas ->
  //   pair inner card/text theme tokens with a crisp light preset (`minimal`) so text is ALWAYS dark on paper!
  const isDarkCards =
    activeLayout.id === 'metro' ||
    activeLayout.id === 'darkroom' ||
    activeLayout.id === 'jujutsu' ||
    activeLayout.id === 'clover' ||
    activeLayout.id === 'slayer';
  const activeTheme =
    isDarkCards && !baseTheme.isDark
      ? getThemePreset('obsidian')
      : activeLayout.id === 'receipt' && baseTheme.isDark
        ? getThemePreset('minimal')
        : baseTheme;
  applyThemeToColors(activeTheme);
  // Sync live COLORS helper for any nested child using static defaults
  COLORS.bg = layoutSpec.isPaperRoll ? '#FAFBF8' : layoutSpec.canvasBg;
  COLORS.ink = layoutSpec.ink;
  COLORS.inkSecondary = layoutSpec.muted;
  COLORS.inkTertiary = layoutSpec.tertiary;
  COLORS.surface = layoutSpec.isPaperRoll ? '#FAFBF8' : layoutSpec.cardBg;
  COLORS.surfaceAlt = layoutSpec.surfaceAlt;
  COLORS.darkPlate = layoutSpec.oledBg;
  COLORS.signal = layoutSpec.accent;
  COLORS.volt = layoutSpec.accent2;
  COLORS.cobalt = layoutSpec.accent3;
  COLORS.line = layoutSpec.border;
  const tc = activeTheme.colors;
  const isDarkLayout = activeLayout.isDarkDefault || activeTheme.isDark;
  const pendingPhotoCount = useMemo(
    () =>
      entries.filter((e) => e.photoUri && !/^https?:\/\//i.test(e.photoUri)).length +
      diaries.filter((d) => d.photoUri && !/^https?:\/\//i.test(d.photoUri)).length +
      strengthSessions.filter((s) => s.photoUri && !/^https?:\/\//i.test(s.photoUri)).length,
    [entries, diaries, strengthSessions]
  );
  const displayAppName = (settings.appDisplayName || 'VAULT').toUpperCase();
  useEffect(() => {
    configureSoundEngine({
      layoutMode: activeLayout.id,
      enabled: settings.soundEnabled !== false,
      volume: settings.soundVolume ?? 0.72,
    });
  }, [activeLayout.id, settings.soundEnabled, settings.soundVolume]);
  useEffect(() => {
    configureAIService({ profile: settings.aiModelProfile ?? 'auto' });
  }, [settings.aiModelProfile]);
  const todayPlan = useMemo(() => {
    const key = String(new Date(`${selectedDate}T12:00:00`).getDay()) as WeekdayKey;
    return workoutPlan.schedule[key];
  }, [selectedDate, workoutPlan.schedule]);

  const todayDiary = useMemo(
    () => diaries.find((d) => d.date === selectedDate),
    [diaries, selectedDate]
  );

  const hasDiaryToday = useMemo(
    () => diaries.some((d) => d.date === todayKey && Boolean(d.content?.trim() || d.title?.trim())),
    [diaries, todayKey]
  );

  const sideloadShield = useMemo(
    () => computeSideloadStatus(settings.sideloadRefreshedAt),
    [settings.sideloadRefreshedAt, todayKey]
  );

  const reactiveAtmosphere = useMemo(
    () =>
      computeReactiveAtmosphere({
        entries,
        diaries,
        strengthSessions,
        todayKey,
        selectedDate,
      }),
    [entries, diaries, strengthSessions, todayKey, selectedDate]
  );

  const todayHydrationRatio = useMemo(
    () =>
      computeDailyHydrationSummary({
        date: todayKey,
        hydrationMap,
        entries,
        strengthSessions,
        settings,
      }).ratio,
    [todayKey, hydrationMap, entries, strengthSessions, settings]
  );

  useEffect(() => {
    if (!ready) return;
    syncStandingLocalReminders({
      enabled: Boolean(settings.notificationsEnabled),
      diaryReminderEnabled: Boolean(settings.diaryReminderEnabled),
      hasDiaryToday,
      workoutPlan,
      sideloadRefreshedAt: settings.sideloadRefreshedAt,
      waterReminderEnabled: Boolean(settings.waterReminderEnabled),
      hydrationRatioToday: todayHydrationRatio,
    }).catch(() => {});
  }, [
    ready,
    settings.notificationsEnabled,
    settings.diaryReminderEnabled,
    hasDiaryToday,
    workoutPlan,
    settings.sideloadRefreshedAt,
    settings.waterReminderEnabled,
    todayHydrationRatio,
  ]);

  const homeBackdropPaused = activeTab !== 'today' || captureOpen || authOpen;

  if (!ready || !fontsLoaded) {
    return (
      <View style={[styles.loading, { backgroundColor: activeLayout.canvasBg }]}>
        <LumiBrandMark size={52} />
        <Text
          style={{
            marginTop: 18,
            fontSize: 10,
            letterSpacing: 1.2,
            color: isDarkLayout ? 'rgba(255,255,255,0.68)' : 'rgba(21,21,19,0.58)',
          }}
        >
          {formatVersionStamp('full')}
        </Text>
      </View>
    );
  }

  return (
    <LayoutContext.Provider value={layoutSpec}>
    <ThemeContext.Provider value={{ theme: activeTheme, setThemeId: handleSetThemeId }}>
    <SafeAreaView style={[styles.safeRoot, { backgroundColor: activeLayout.canvasBg }]} edges={['top']}>
      <StatusBar style={isDarkLayout ? 'light' : 'dark'} />
      <LayoutMeshBackdrop
        layoutMode={activeLayout.id}
        overrideBg={tc.bg}
        useThemeBg={activeLayout.id === 'field'}
        paused={homeBackdropPaused}
        atmosphere={reactiveAtmosphere}
      />

      {/* Cold-launch Layout-Specific Boot Intro (Phương án B, ~580ms, tap-to-skip 0ms) */}
      <BootIntroOverlay
        layoutMode={activeLayout.id}
        appDisplayName={settings.appDisplayName}
        customHeroes={settings.customHeroes}
        replayNonce={introReplayNonce}
      />

      {/* Dynamic Island Floating Rest Timer (only appears when actively resting!) */}
      <RestTimerIsland />

      {/* Refined Soft Glass Top Rail */}
      <View
        style={[
          styles.topBar,
          {
            backgroundColor: isDarkLayout ? 'rgba(20,22,28,0.68)' : 'rgba(255,255,255,0.68)',
            borderBottomColor: isDarkLayout ? 'rgba(255,255,255,0.12)' : 'rgba(17,17,17,0.08)',
          },
        ]}
      >
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <LumiBrandMark size={28} />
          <View>
            <Text style={[styles.brandText, { color: isDarkLayout ? '#FFFFFF' : '#151513' }]}>
              {displayAppName}
            </Text>
            <Text style={[styles.brandSub, { color: isDarkLayout ? 'rgba(255,255,255,0.78)' : '#52504A' }]}>
              {activeLayout.index} {activeLayout.name.toUpperCase()}
            </Text>
          </View>
        </View>

        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          {/* Day 6-7 Sideload Shield Warning Badge (invisible on Days 1-5!) */}
          {sideloadShield.showWarningBadge && (
            <Pressable
              onPress={() => switchTab('settings')}
              style={[
                styles.syncPill,
                {
                  borderColor: sideloadShield.isUrgent ? '#EF4444' : '#F59E0B',
                  backgroundColor: sideloadShield.isUrgent
                    ? 'rgba(239,68,68,0.2)'
                    : 'rgba(245,158,11,0.2)',
                },
              ]}
            >
              <Ionicons
                name="shield-outline"
                size={10}
                color={sideloadShield.isUrgent ? '#EF4444' : '#F59E0B'}
              />
              <Text
                style={{
                  fontFamily: MONO,
                  fontSize: 8.5,
                  color: isDarkLayout ? '#FFFFFF' : '#151513',
                }}
              >
                {sideloadShield.badgeText}
              </Text>
            </Pressable>
          )}

          {/* Cloud Sync Status Dot (tap to retry pending local photos) */}
          <Pressable
            onPress={() => {
              if (!userId) {
                setAuthOpen(true);
                return;
              }
              if (pendingPhotoCount > 0) {
                Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                retryPendingLocalPhotos(userId);
              } else {
                Haptics.selectionAsync();
                Alert.alert('Cloud Sync', `Đã đồng bộ hoàn toàn (${userEmail ?? 'Cloud'}).`);
              }
            }}
            style={[
              styles.syncPill,
              {
                borderColor: isDarkLayout ? 'rgba(255,255,255,0.18)' : 'rgba(0,0,0,0.12)',
                backgroundColor: isDarkLayout ? 'rgba(255,255,255,0.08)' : 'rgba(255,255,255,0.72)',
              },
            ]}
          >
            <View
              style={{
                width: 7,
                height: 7,
                borderRadius: 3.5,
                backgroundColor: !userId
                  ? '#8E8E93'
                  : pendingPhotoCount > 0
                    ? '#F59E0B'
                    : '#22C55E',
              }}
            />
            <Text
              style={{
                fontFamily: MONO,
                fontSize: 8.5,
                color: isDarkLayout ? '#FFFFFF' : '#151513',
              }}
            >
              {!userId ? 'LOCAL' : pendingPhotoCount > 0 ? `${pendingPhotoCount} WAIT` : 'SYNC'}
            </Text>
          </Pressable>

          <Pressable
            onPress={() => switchTab('progress')}
            style={[
              styles.cfgBtn,
              {
                borderColor: isDarkLayout ? 'rgba(255,255,255,0.2)' : 'rgba(0,0,0,0.14)',
                backgroundColor:
                  activeTab === 'progress'
                    ? tc.cobalt
                    : isDarkLayout
                      ? 'rgba(255,255,255,0.08)'
                      : 'rgba(255,255,255,0.78)',
              },
            ]}
          >
            <Text
              style={[
                styles.cfgTxt,
                { color: activeTab === 'progress' ? '#FFFFFF' : isDarkLayout ? '#FFFFFF' : '#151513' },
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
                borderColor: isDarkLayout ? 'rgba(255,255,255,0.2)' : 'rgba(0,0,0,0.14)',
                backgroundColor:
                  activeTab === 'settings'
                    ? tc.volt
                    : isDarkLayout
                      ? 'rgba(255,255,255,0.08)'
                      : 'rgba(255,255,255,0.78)',
              },
            ]}
          >
            <Text style={[styles.cfgTxt, { color: activeTab === 'settings' ? tc.onVolt : isDarkLayout ? '#FFFFFF' : '#151513' }]}>
              CFG
            </Text>
          </Pressable>
        </View>
      </View>

      {/* #7 Thermal Receipt renders its smoked-glass stamp bar right below the header */}
      <LiquidDock
        layoutMode={activeLayout.id}
        activeTab={activeTab}
        onSwitchTab={switchTab}
        onOpenCapture={openCapture}
        onOpenOmni={openOmniCapture}
        position="top"
      />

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
            layoutMode={activeLayout.id}
            selectedDate={selectedDate}
            onChangeDate={setSelectedDate}
            entries={entries}
            diary={todayDiary}
            diaries={diaries}
            diariesCount={diaries.length}
            strengthSessions={strengthSessions}
            workoutPlan={workoutPlan}
            stepsMap={stepsMap}
            weightsMap={weightsMap}
            hydrationMap={hydrationMap}
            todayPlan={todayPlan}
            settings={settings}
            onAddHydration={handleAddHydration}
            onUndoHydration={handleUndoHydration}
            onOpenCapture={openCapture}
            onEditEntry={openEditEntry}
            onDeleteEntry={handleDeleteEntry}
            onToggleFavorite={handleToggleFavorite}
            onQuickAddFavorite={handleQuickAddFavorite}
            onSaveSettings={handleSaveSettings}
            onGoToDiary={() => {
              setDiaryMode('write');
              setAutoLoadSplit(false);
              switchTab('diary');
            }}
            onOpenStrengthToday={(subTab) => openTrainingLog(subTab, undefined, true)}
            onGoToAI={() => switchTab('ai')}
            onGoToMoments={() => switchTab('moments')}
            paused={homeBackdropPaused}
            atmosphere={reactiveAtmosphere}
            onSaveCustomHero={handleSaveCustomHero}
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
            todayKey={todayKey}
            onChangeDate={setSelectedDate}
            diaries={diaries}
            entries={entries}
            catalog={catalog}
            strengthSessions={strengthSessions}
            workoutPlan={workoutPlan}
            weightsMap={weightsMap}
            settings={settings}
            apiKey={settings.geminiApiKey}
            initialMode={diaryMode}
            initialTrainingSubTab={trainingSubTab}
            autoLoadTodaySplit={autoLoadSplit}
            onSaveDiary={handleSaveDiary}
            onDeleteDiary={handleDeleteDiary}
            onSaveStrengthSession={handleSaveStrengthSession}
            onUpdateCatalog={handleUpdateCatalog}
            onSaveWorkoutPlan={handleSaveWorkoutPlan}
            onSaveSettings={handleSaveSettings}
            onSaveCoachMemoryFact={handleSaveCoachMemoryFact}
            onEditEntry={openEditEntry}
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
            diaries={diaries}
            catalog={catalog}
            stepsMap={stepsMap}
            weightsMap={weightsMap}
            hydrationMap={hydrationMap}
            strengthSessions={strengthSessions}
            settings={settings}
            userEmail={userEmail}
            syncingStrava={syncingStrava}
            onUpdateSteps={handleUpdateSteps}
            onUpdateWeight={handleUpdateWeight}
            onApplyAdaptiveTDEE={handleApplyAdaptiveTDEE}
            onSaveSettings={handleSaveSettings}
            onSyncStrava={handleSyncStrava}
            onOpenCapture={openCapture}
            onEditEntry={openEditEntry}
            onJumpToDiaryDate={(dKey) => {
              setSelectedDate(dKey);
              setDiaryMode('write');
              setAutoLoadSplit(false);
              switchTab('diary');
            }}
            onJumpToStrengthDate={(dKey) => {
              setSelectedDate(dKey);
              setDiaryMode('strength');
              setAutoLoadSplit(false);
              switchTab('diary');
            }}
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
            onReplayBootIntro={() => setIntroReplayNonce((n) => n + 1)}
            onPushCloud={async () => {
              if (userId) await pushAllToCloud(userId);
            }}
            onPullCloud={async () => {
              if (userId) await pullFromCloud(userId);
            }}
            onRestoredBackup={async () => {
              if (userId) await pullFromCloud(userId);
            }}
          />
        )}
      </Animated.View>

      {/* Always-on mini Instant Photo Stack on core journal tabs (hidden on AI, STAT, CFG, and #5 Darkroom hero) */}
      <FloatingInstantStack
        visible={activeTab === 'today' && activeLayout.id !== 'darkroom'}
        entries={entries}
        onPress={() => switchTab('moments')}
      />

      {/* Active Liquid Glass Dock (#1 Field -> #6 Transit) */}
      <LiquidDock
        layoutMode={activeLayout.id}
        activeTab={activeTab}
        onSwitchTab={switchTab}
        onOpenCapture={openCapture}
        onOpenOmni={openOmniCapture}
        position="bottom"
      />

      <CaptureModal
        visible={captureOpen}
        initialType={captureType}
        initialOmni={captureOmni}
        editingEntry={editingEntry}
        dateKey={selectedDate}
        apiKey={settings.geminiApiKey}
        catalog={catalog}
        savedCombos={settings.savedCombos}
        onSaveCombo={handleSaveCombo}
        onDeleteCombo={handleDeleteCombo}
        onSaveOmniBatch={handleSaveOmniBatch}
        autoBeverageHydration={settings.autoBeverageHydration !== false}
        onAddHydration={handleAddHydration}
        onClose={() => {
          setCaptureOpen(false);
          setEditingEntry(null);
          setCaptureOmni(false);
        }}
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
    </LayoutContext.Provider>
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
    letterSpacing: 1.2,
    color: COLORS.ink,
    lineHeight: 20,
  },
  brandSub: {
    fontFamily: MONO,
    fontSize: 8.5,
    letterSpacing: 1,
    color: COLORS.inkSecondary,
    fontWeight: '700',
  },
  cfgBtn: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: COLORS.ink,
    backgroundColor: COLORS.bg,
  },
  syncPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 8,
    paddingVertical: 5,
    borderRadius: 999,
    borderWidth: 1,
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
