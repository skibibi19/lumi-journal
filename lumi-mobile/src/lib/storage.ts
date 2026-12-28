import { Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SecureStore from 'expo-secure-store';
import type { ChatMessage, DiaryEntry, LogEntry, UserSettings } from '../types';

const KEYS = {
  entries: 'lumi_entries_v1',
  diaries: 'lumi_diaries_v1',
  chats: 'lumi_chats_v1',
  settings: 'lumi_settings_v1',
  seeded: 'lumi_seeded_v1',
  apiKey: 'lumi_gemini_api_key',
} as const;

export const DEFAULT_SETTINGS: UserSettings = {
  name: 'Bạn',
  dailyCalorieGoal: 2000,
  proteinGoal: 110,
  carbsGoal: 230,
  fatGoal: 65,
  geminiApiKey: '',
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

  getSettings: async (): Promise<UserSettings> => {
    const saved = await readJson<Partial<UserSettings>>(KEYS.settings, {});
    const apiKey = await readApiKey();
    return {
      ...DEFAULT_SETTINGS,
      ...saved,
      geminiApiKey: apiKey,
    };
  },

  saveSettings: async (settings: UserSettings): Promise<void> => {
    const { geminiApiKey, ...rest } = settings;
    await Promise.all([writeJson(KEYS.settings, rest), writeApiKey(geminiApiKey)]);
  },

  exportPayload: async () => {
    const [entries, diaries, chats, settings] = await Promise.all([
      storage.getEntries(),
      storage.getDiaries(),
      storage.getChats(),
      storage.getSettings(),
    ]);
    return {
      version: 1,
      exportedAt: new Date().toISOString(),
      entries,
      diaries,
      chats,
      settings: { ...settings, geminiApiKey: '' },
    };
  },
};
