import { Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SecureStore from 'expo-secure-store';
import type {
  ChatMessage,
  DailyHydrationMap,
  DailyStepsMap,
  DailyWeightMap,
  DiaryEntry,
  ExerciseDef,
  LogEntry,
  StrengthSession,
  UserSettings,
  WeeklyWorkoutPlan,
} from '../types';
import { DEFAULT_BIOMETRICS } from './tdee';
import { DEFAULT_EXERCISES, DEFAULT_WEEKLY_PLAN, mergeExerciseCatalog } from './exerciseCatalog';

const KEYS = {
  entries: 'lumi_entries_v1',
  diaries: 'lumi_diaries_v1',
  chats: 'lumi_chats_v1',
  settings: 'lumi_settings_v1',
  steps: 'lumi_steps_v2',
  catalog: 'lumi_exercise_catalog_v22',
  strength: 'lumi_strength_sessions_v22',
  workoutPlan: 'lumi_workout_plan_v22',
  weights: 'lumi_daily_weights_v22',
  hydration: 'vault_daily_hydration_v35',
  seeded: 'lumi_seeded_v1',
  apiKey: 'lumi_gemini_api_key',
  lastAutoBackup: 'vault_last_auto_backup_ms',
} as const;

export const DEFAULT_SETTINGS: UserSettings = {
  name: 'Bạn',
  dailyCalorieGoal: 2000,
  proteinGoal: 150,
  carbsGoal: 225,
  fatGoal: 56,
  macroSplit: { proteinPct: 30, carbsPct: 45, fatPct: 25 },
  biometrics: DEFAULT_BIOMETRICS,
  geminiApiKey: '',
  layoutMode: 'field',
  appDisplayName: 'Vault',
  soundEnabled: true,
  soundVolume: 0.72,
};

/**
 * Vault v3.0.0 High-Speed Storage Engine:
 * - Single batched `AsyncStorage.multiGet()` on cold boot (9 round-trips -> 1!).
 * - Instant in-memory cache updated synchronously before persisting (0ms reads).
 * - Per-key serialized write queue prevents rapid saves from racing & overwriting newer data.
 * - Safe JSON recovery so a malformed record never bricks startup.
 */
const memCache = new Map<string, unknown>();
const writeQueue = new Map<string, Promise<void>>();

function safeParseJson<T>(raw: string | null | undefined, fallback: T): T {
  if (!raw) return fallback;
  try {
    const parsed = JSON.parse(raw) as T;
    if (Array.isArray(fallback) && !Array.isArray(parsed)) return fallback;
    return parsed ?? fallback;
  } catch {
    return fallback;
  }
}

function enqueueWrite(key: string, fn: () => Promise<void>): Promise<void> {
  const prev = writeQueue.get(key) ?? Promise.resolve();
  const next = prev.catch(() => {}).then(fn);
  writeQueue.set(key, next);
  return next.finally(() => {
    if (writeQueue.get(key) === next) {
      writeQueue.delete(key);
    }
  });
}

async function readJson<T>(key: string, fallback: T): Promise<T> {
  if (memCache.has(key)) {
    return memCache.get(key) as T;
  }
  try {
    const raw = await AsyncStorage.getItem(key);
    const val = safeParseJson<T>(raw, fallback);
    memCache.set(key, val);
    return val;
  } catch {
    return fallback;
  }
}

function writeJson<T>(key: string, value: T): Promise<void> {
  memCache.set(key, value);
  return enqueueWrite(key, async () => {
    await AsyncStorage.setItem(key, JSON.stringify(value));
  });
}

async function readApiKey(): Promise<string> {
  if (memCache.has(KEYS.apiKey)) {
    return memCache.get(KEYS.apiKey) as string;
  }
  let val = '';
  if (Platform.OS === 'web') {
    val = (await AsyncStorage.getItem(KEYS.apiKey)) ?? '';
  } else {
    try {
      val = (await SecureStore.getItemAsync(KEYS.apiKey)) ?? '';
    } catch {
      val = (await AsyncStorage.getItem(KEYS.apiKey)) ?? '';
    }
  }
  memCache.set(KEYS.apiKey, val);
  return val;
}

function writeApiKey(value: string): Promise<void> {
  const clean = value.trim();
  memCache.set(KEYS.apiKey, clean);
  return enqueueWrite(KEYS.apiKey, async () => {
    if (Platform.OS === 'web') {
      if (!clean) await AsyncStorage.removeItem(KEYS.apiKey);
      else await AsyncStorage.setItem(KEYS.apiKey, clean);
      return;
    }
    try {
      if (!clean) await SecureStore.deleteItemAsync(KEYS.apiKey);
      else await SecureStore.setItemAsync(KEYS.apiKey, clean);
    } catch {
      if (!clean) await AsyncStorage.removeItem(KEYS.apiKey);
      else await AsyncStorage.setItem(KEYS.apiKey, clean);
    }
  });
}

export interface BootStateSnapshot {
  seeded: boolean;
  entries: LogEntry[];
  diaries: DiaryEntry[];
  chats: ChatMessage[];
  steps: DailyStepsMap;
  catalog: ExerciseDef[];
  strengthSessions: StrengthSession[];
  workoutPlan: WeeklyWorkoutPlan;
  dailyWeights: DailyWeightMap;
  hydrationMap: DailyHydrationMap;
  settings: UserSettings;
}

export const storage = {
  /** Single native bridge round-trip to hydrate the entire app & warm memCache. */
  loadAllBootState: async (): Promise<BootStateSnapshot> => {
    const batchKeys = [
      KEYS.seeded,
      KEYS.entries,
      KEYS.diaries,
      KEYS.chats,
      KEYS.steps,
      KEYS.catalog,
      KEYS.strength,
      KEYS.workoutPlan,
      KEYS.weights,
      KEYS.hydration,
      KEYS.settings,
    ];
    const [pairs, apiKey] = await Promise.all([
      AsyncStorage.multiGet(batchKeys),
      readApiKey(),
    ]);
    const rawMap = new Map<string, string | null>(pairs);

    const seeded = rawMap.get(KEYS.seeded) === '1';
    const entries = safeParseJson<LogEntry[]>(rawMap.get(KEYS.entries), []);
    const diaries = safeParseJson<DiaryEntry[]>(rawMap.get(KEYS.diaries), []);
    const chats = safeParseJson<ChatMessage[]>(rawMap.get(KEYS.chats), []).sort((a, b) =>
      String(a.createdAt ?? '').localeCompare(String(b.createdAt ?? ''))
    );
    const steps = safeParseJson<DailyStepsMap>(rawMap.get(KEYS.steps), {});
    const savedCatalog = safeParseJson<ExerciseDef[]>(rawMap.get(KEYS.catalog), []);
    const catalog = savedCatalog.length > 0 ? mergeExerciseCatalog(savedCatalog) : DEFAULT_EXERCISES;
    const strengthSessions = safeParseJson<StrengthSession[]>(rawMap.get(KEYS.strength), []);
    const savedPlan = safeParseJson<Partial<WeeklyWorkoutPlan> | null>(rawMap.get(KEYS.workoutPlan), null);
    const workoutPlan: WeeklyWorkoutPlan =
      savedPlan && savedPlan.schedule
        ? {
            reminderTime: savedPlan.reminderTime || DEFAULT_WEEKLY_PLAN.reminderTime,
            schedule: { ...DEFAULT_WEEKLY_PLAN.schedule, ...savedPlan.schedule },
          }
        : DEFAULT_WEEKLY_PLAN;
    const dailyWeights = safeParseJson<DailyWeightMap>(rawMap.get(KEYS.weights), {});
    const hydrationMap = safeParseJson<DailyHydrationMap>(rawMap.get(KEYS.hydration), {});
    const savedSettings = safeParseJson<Partial<UserSettings>>(rawMap.get(KEYS.settings), {});
    const settings: UserSettings = {
      ...DEFAULT_SETTINGS,
      ...savedSettings,
      biometrics: { ...DEFAULT_BIOMETRICS, ...(savedSettings.biometrics ?? {}) },
      geminiApiKey: apiKey,
      layoutMode: savedSettings.layoutMode ?? 'field',
      soundEnabled: savedSettings.soundEnabled ?? true,
      soundVolume: savedSettings.soundVolume ?? 0.72,
    };

    memCache.set(KEYS.entries, entries);
    memCache.set(KEYS.diaries, diaries);
    memCache.set(KEYS.chats, chats);
    memCache.set(KEYS.steps, steps);
    memCache.set(KEYS.catalog, catalog);
    memCache.set(KEYS.strength, strengthSessions);
    memCache.set(KEYS.workoutPlan, workoutPlan);
    memCache.set(KEYS.weights, dailyWeights);
    memCache.set(KEYS.hydration, hydrationMap);
    memCache.set(KEYS.settings, savedSettings);

    return {
      seeded,
      entries,
      diaries,
      chats,
      steps,
      catalog,
      strengthSessions,
      workoutPlan,
      dailyWeights,
      hydrationMap,
      settings,
    };
  },

  isSeeded: async () => (await AsyncStorage.getItem(KEYS.seeded)) === '1',
  markSeeded: () => enqueueWrite(KEYS.seeded, () => AsyncStorage.setItem(KEYS.seeded, '1')),

  getLastAutoBackupMs: async (): Promise<number> => {
    const v = await AsyncStorage.getItem(KEYS.lastAutoBackup);
    const n = Number(v ?? 0);
    return Number.isFinite(n) && n > 0 ? n : 0;
  },
  setLastAutoBackupMs: (ts: number) =>
    enqueueWrite(KEYS.lastAutoBackup, () => AsyncStorage.setItem(KEYS.lastAutoBackup, String(ts))),

  getEntries: () => readJson<LogEntry[]>(KEYS.entries, []),
  saveEntries: (items: LogEntry[]) => writeJson(KEYS.entries, items),

  getDiaries: () => readJson<DiaryEntry[]>(KEYS.diaries, []),
  saveDiaries: (items: DiaryEntry[]) => writeJson(KEYS.diaries, items),

  getChats: () => readJson<ChatMessage[]>(KEYS.chats, []),
  saveChats: (items: ChatMessage[]) => writeJson(KEYS.chats, items),

  getSteps: () => readJson<DailyStepsMap>(KEYS.steps, {}),
  saveSteps: (items: DailyStepsMap) => writeJson(KEYS.steps, items),

  getExerciseCatalog: async (): Promise<ExerciseDef[]> => {
    const saved = await readJson<ExerciseDef[]>(KEYS.catalog, []);
    return saved.length > 0 ? mergeExerciseCatalog(saved) : DEFAULT_EXERCISES;
  },
  saveExerciseCatalog: (items: ExerciseDef[]) => writeJson(KEYS.catalog, items),

  getStrengthSessions: () => readJson<StrengthSession[]>(KEYS.strength, []),
  saveStrengthSessions: (items: StrengthSession[]) => writeJson(KEYS.strength, items),

  getWorkoutPlan: async (): Promise<WeeklyWorkoutPlan> => {
    const saved = await readJson<Partial<WeeklyWorkoutPlan> | null>(KEYS.workoutPlan, null);
    if (!saved || !saved.schedule) return DEFAULT_WEEKLY_PLAN;
    return {
      reminderTime: saved.reminderTime || DEFAULT_WEEKLY_PLAN.reminderTime,
      schedule: { ...DEFAULT_WEEKLY_PLAN.schedule, ...saved.schedule },
    };
  },
  saveWorkoutPlan: (plan: WeeklyWorkoutPlan) => writeJson(KEYS.workoutPlan, plan),

  getDailyWeights: () => readJson<DailyWeightMap>(KEYS.weights, {}),
  saveDailyWeights: (items: DailyWeightMap) => writeJson(KEYS.weights, items),

  getHydration: () => readJson<DailyHydrationMap>(KEYS.hydration, {}),
  saveHydration: (items: DailyHydrationMap) => writeJson(KEYS.hydration, items),

  getSettings: async (): Promise<UserSettings> => {
    const saved = await readJson<Partial<UserSettings>>(KEYS.settings, {});
    const apiKey = await readApiKey();
    return {
      ...DEFAULT_SETTINGS,
      ...saved,
      biometrics: { ...DEFAULT_BIOMETRICS, ...(saved.biometrics ?? {}) },
      geminiApiKey: apiKey,
      layoutMode: saved.layoutMode ?? 'field',
      soundEnabled: saved.soundEnabled ?? true,
      soundVolume: saved.soundVolume ?? 0.72,
    };
  },

  saveSettings: async (settings: UserSettings): Promise<void> => {
    const { geminiApiKey, ...rest } = settings;
    await Promise.all([writeJson(KEYS.settings, rest), writeApiKey(geminiApiKey)]);
  },

  exportPayload: async () => {
    const [
      entries,
      diaries,
      chats,
      steps,
      catalog,
      strengthSessions,
      workoutPlan,
      dailyWeights,
      hydrationMap,
      settings,
    ] = await Promise.all([
      storage.getEntries(),
      storage.getDiaries(),
      storage.getChats(),
      storage.getSteps(),
      storage.getExerciseCatalog(),
      storage.getStrengthSessions(),
      storage.getWorkoutPlan(),
      storage.getDailyWeights(),
      storage.getHydration(),
      storage.getSettings(),
    ]);
    return {
      version: 5,
      exportedAt: new Date().toISOString(),
      entries,
      diaries,
      chats,
      steps,
      exerciseCatalog: catalog,
      strengthSessions,
      workoutPlan,
      dailyWeights,
      hydrationMap,
      settings: { ...settings, geminiApiKey: '' },
    };
  },
};
