import AsyncStorage from '@react-native-async-storage/async-storage';
import type { AppSettings, EarStats, SongItem } from '../types';
import { SEED_SONGS } from './seedSongs';

const KEYS = {
  settings: 'tonelab.settings.v1',
  songs: 'tonelab.songs.v1',
  earStats: 'tonelab.ear_stats.v1',
  completedLessons: 'tonelab.lessons_done.v1',
};

export const DEFAULT_SETTINGS: AppSettings = {
  a4Hz: 440,
  noiseGateRms: 0.015,
  minClarity: 0.72,
  useSolfege: false,
  defaultInstrument: 'guitar',
  hapticsEnabled: true,
  showPitchTrace: true,
};

export const DEFAULT_EAR_STATS: EarStats = {
  totalAnswered: 0,
  totalCorrect: 0,
  currentStreak: 0,
  bestStreak: 0,
  byMode: {
    note: { answered: 0, correct: 0 },
    interval: { answered: 0, correct: 0 },
    chord: { answered: 0, correct: 0 },
    melody: { answered: 0, correct: 0 },
  },
};

export const storage = {
  async getSettings(): Promise<AppSettings> {
    try {
      const raw = await AsyncStorage.getItem(KEYS.settings);
      if (!raw) return DEFAULT_SETTINGS;
      return { ...DEFAULT_SETTINGS, ...JSON.parse(raw) };
    } catch {
      return DEFAULT_SETTINGS;
    }
  },
  async saveSettings(settings: AppSettings): Promise<void> {
    await AsyncStorage.setItem(KEYS.settings, JSON.stringify(settings));
  },

  async getSongs(): Promise<SongItem[]> {
    try {
      const raw = await AsyncStorage.getItem(KEYS.songs);
      if (!raw) return SEED_SONGS;
      const parsed = JSON.parse(raw) as SongItem[];
      return Array.isArray(parsed) && parsed.length > 0 ? parsed : SEED_SONGS;
    } catch {
      return SEED_SONGS;
    }
  },
  async saveSongs(songs: SongItem[]): Promise<void> {
    await AsyncStorage.setItem(KEYS.songs, JSON.stringify(songs));
  },

  async getEarStats(): Promise<EarStats> {
    try {
      const raw = await AsyncStorage.getItem(KEYS.earStats);
      if (!raw) return DEFAULT_EAR_STATS;
      return {
        ...DEFAULT_EAR_STATS,
        ...JSON.parse(raw),
      };
    } catch {
      return DEFAULT_EAR_STATS;
    }
  },
  async saveEarStats(stats: EarStats): Promise<void> {
    await AsyncStorage.setItem(KEYS.earStats, JSON.stringify(stats));
  },

  async getCompletedLessons(): Promise<string[]> {
    try {
      const raw = await AsyncStorage.getItem(KEYS.completedLessons);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  },
  async saveCompletedLessons(ids: string[]): Promise<void> {
    await AsyncStorage.setItem(KEYS.completedLessons, JSON.stringify(ids));
  },
};
