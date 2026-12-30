import { Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SecureStore from 'expo-secure-store';
import type {
  ChatMessage,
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
  seeded: 'lumi_seeded_v1',
  apiKey: 'lumi_gemini_api_key',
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

async function readJson<T>(key: string, fallback: T): Promise<T> {
  try {
    const raw = await AsyncStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

async function writeJson<T>(key: string, value: T): Promise<void> {
  await AsyncStorage.setItem(key, JSON.stringify(value));
}

async function readApiKey(): Promise<string> {
  if (Platform.OS === 'web') {
    return (await AsyncStorage.getItem(KEYS.apiKey)) ?? '';
  }
  try {
    const v = await SecureStore.getItemAsync(KEYS.apiKey);
    return v ?? '';
  } catch {
    return (await AsyncStorage.getItem(KEYS.apiKey)) ?? '';
  }
}

async function writeApiKey(value: string): Promise<void> {
  const clean = value.trim();
  if (Platform.OS === 'web') {
    if (!clean) await AsyncStorage.removeItem(KEYS.apiKey);
    else await AsyncStorage.setItem(KEYS.apiKey, clean);
    return;
  }
  try {
    if (!clean) {
      await SecureStore.deleteItemAsync(KEYS.apiKey);
    } else {
      await SecureStore.setItemAsync(KEYS.apiKey, clean);
    }
  } catch {
    if (!clean) await AsyncStorage.removeItem(KEYS.apiKey);
    else await AsyncStorage.setItem(KEYS.apiKey, clean);
  }
}

export const storage = {
  isSeeded: async () => (await AsyncStorage.getItem(KEYS.seeded)) === '1',
  markSeeded: () => AsyncStorage.setItem(KEYS.seeded, '1'),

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
      storage.getSettings(),
    ]);
    return {
      version: 3,
      exportedAt: new Date().toISOString(),
      entries,
      diaries,
      chats,
      steps,
      exerciseCatalog: catalog,
      strengthSessions,
      workoutPlan,
      dailyWeights,
      settings: { ...settings, geminiApiKey: '' },
    };
  },
};
