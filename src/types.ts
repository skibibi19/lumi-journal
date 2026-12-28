export type EntryType = 'meal' | 'moment';

export type MealCategory = 'breakfast' | 'lunch' | 'dinner' | 'snack';

export type MoodType = 'happy' | 'calm' | 'focused' | 'tired' | 'grateful';

export interface MacroInfo {
  protein: number; // g
  carbs: number; // g
  fat: number; // g
}

export interface LogEntry {
  id: string;
  type: EntryType;
  date: string; // YYYY-MM-DD
  createdAt: string; // ISO string
  title: string;
  note?: string;
  photoDataUrl?: string; // compressed JPEG data URL
  location?: string;
  mood?: MoodType;
  // Meal fields
  calories?: number;
  mealCategory?: MealCategory;
  macros?: MacroInfo;
  aiEstimated?: boolean;
}

export interface DiaryEntry {
  id: string;
  date: string; // YYYY-MM-DD
  updatedAt: string; // ISO string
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

export interface UserSettings {
  name: string;
  dailyCalorieGoal: number;
  proteinGoal: number;
  carbsGoal: number;
  fatGoal: number;
  geminiApiKey: string;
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
    bg: 'rgba(245, 158, 11, 0.12)',
  },
  calm: {
    label: 'Thư thả',
    emoji: '🍃',
    color: '#16A34A',
    bg: 'rgba(34, 197, 94, 0.12)',
  },
  focused: {
    label: 'Tập trung',
    emoji: '✨',
    color: '#2563EB',
    bg: 'rgba(37, 99, 235, 0.12)',
  },
  grateful: {
    label: 'Biết ơn',
    emoji: '🧡',
    color: '#EA580C',
    bg: 'rgba(234, 88, 12, 0.12)',
  },
  tired: {
    label: 'Hơi mệt',
    emoji: '🌙',
    color: '#5E5CE6',
    bg: 'rgba(94, 92, 230, 0.12)',
  },
};

export const MEAL_META: Record<MealCategory, { label: string; icon: string }> = {
  breakfast: { label: 'Bữa sáng', icon: '🌅' },
  lunch: { label: 'Bữa trưa', icon: '🌤️' },
  dinner: { label: 'Bữa tối', icon: '🌙' },
  snack: { label: 'Ăn nhẹ', icon: '☕' },
};

export const DIARY_TAGS = ['Hằng ngày', 'Du lịch', 'Sức khỏe', 'Công việc', 'Gia đình'];
