export type EntryType = 'meal' | 'moment';

export type MealCategory = 'breakfast' | 'lunch' | 'dinner' | 'snack';

export type MoodType = 'happy' | 'calm' | 'focused' | 'tired' | 'grateful';

export interface MacroInfo {
  protein: number;
  carbs: number;
  fat: number;
}

export interface LogEntry {
  id: string;
  type: EntryType;
  date: string; // YYYY-MM-DD
  createdAt: string; // ISO string
  title: string;
  portionDescription?: string; // e.g. "300g cơm trắng và 350g thịt bò kho"
  note?: string;
  photoUri?: string; // local file URI or data URI
  location?: string;
  mood?: MoodType;
  isFavorite?: boolean;
  // Seed placeholder visual when no camera photo yet
  accentBg1?: string;
  accentBg2?: string;
  accentEmoji?: string;
  // Meal fields
  calories?: number;
  mealCategory?: MealCategory;
  macros?: MacroInfo;
  aiEstimated?: boolean;
}

export interface DiaryEntry {
  id: string;
  date: string;
  updatedAt: string;
  title: string;
  content: string;
  mood: MoodType;
  tag: string;
  highlight?: string;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  createdAt: string;
  mode?: 'standard' | 'thinking' | 'research';
  sources?: Array<{ title: string; uri: string }>;
}

import type { ThemeId } from './lib/themePresets';

export interface UserSettings {
  name: string;
  dailyCalorieGoal: number;
  proteinGoal: number;
  carbsGoal: number;
  fatGoal: number;
  geminiApiKey: string;
  themeId?: ThemeId;
}

export type ActiveTab = 'today' | 'moments' | 'diary' | 'ai' | 'settings';

export const MOOD_META: Record<
  MoodType,
  { label: string; emoji: string; color: string; bg: string }
> = {
  happy: {
    label: 'Vui vẻ',
    emoji: '☀️',
    color: '#D97706',
    bg: 'rgba(245, 158, 11, 0.14)',
  },
  calm: {
    label: 'Thư thả',
    emoji: '🍃',
    color: '#16A34A',
    bg: 'rgba(34, 197, 94, 0.14)',
  },
  focused: {
    label: 'Tập trung',
    emoji: '✨',
    color: '#2563EB',
    bg: 'rgba(37, 99, 235, 0.14)',
  },
  grateful: {
    label: 'Biết ơn',
    emoji: '🧡',
    color: '#EA580C',
    bg: 'rgba(234, 88, 12, 0.14)',
  },
  tired: {
    label: 'Hơi mệt',
    emoji: '🌙',
    color: '#5E5CE6',
    bg: 'rgba(94, 92, 230, 0.14)',
  },
};

export const MEAL_META: Record<MealCategory, { label: string; short: string; icon: string }> = {
  breakfast: { label: 'Bữa sáng', short: 'Sáng', icon: '🌅' },
  lunch: { label: 'Bữa trưa', short: 'Trưa', icon: '🌤️' },
  dinner: { label: 'Bữa tối', short: 'Tối', icon: '🌙' },
  snack: { label: 'Ăn nhẹ', short: 'Ăn nhẹ', icon: '☕' },
};

export const DIARY_TAGS = ['Hằng ngày', 'Du lịch', 'Sức khỏe', 'Công việc', 'Gia đình'];
