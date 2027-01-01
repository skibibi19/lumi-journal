export type EntryType = 'meal' | 'moment' | 'workout';

export type MealCategory = 'breakfast' | 'lunch' | 'dinner' | 'snack';

export type SportType = 'run' | 'swim' | 'cycle' | 'gym' | 'other';

export type MoodType = 'happy' | 'calm' | 'focused' | 'tired' | 'grateful';

export type SexType = 'male' | 'female';

export type ActivityLevel = 'sedentary' | 'light' | 'moderate' | 'very' | 'extra';

export type GoalType = 'cut' | 'maintain' | 'bulk';

export type LayoutMode =
  | 'field'
  | 'kinfolk'
  | 'apple'
  | 'metro'
  | 'darkroom'
  | 'transit'
  | 'receipt'
  | 'jujutsu'
  | 'clover'
  | 'slayer';

export type AnimeLayoutId = 'jujutsu' | 'clover' | 'slayer';

export type HeroAuraPreset =
  | 'auto'
  | 'cursed'
  | 'monarch'
  | 'gotham'
  | 'solar'
  | 'emerald'
  | 'noir';

export type HeroMotionStyle = 'embers' | 'rain' | 'runes' | 'aura' | 'pulse';

export type HeroBlendMode = 'fade' | 'full' | 'cutout';

export type HeroIntensity = 'soft' | 'medium' | 'high';

export interface CustomHeroConfig {
  photoUri: string;
  auraPreset: HeroAuraPreset;
  motionStyle: HeroMotionStyle;
  blendMode: HeroBlendMode;
  intensity: HeroIntensity;
  scale: number; // 0.85 .. 1.3
  focusY: number; // -20 .. 20 vertical nudge
  showRuneRing: boolean;
  showLightning: boolean;
  tagline?: string;
  updatedAt: string;
}

export interface MacroInfo {
  protein: number;
  carbs: number;
  fat: number;
}

export interface MacroSplit {
  proteinPct: number;
  carbsPct: number;
  fatPct: number;
}

export interface Biometrics {
  sex: SexType;
  age: number;
  heightCm: number;
  weightKg: number;
  bodyFatPct?: number; // optional -> triggers Katch-McArdle formula
  activityLevel: ActivityLevel;
  goal: GoalType;
  dailyStepsGoal?: number;
}

export interface WorkoutMetrics {
  sport: SportType;
  durationMin?: number;
  distanceKm?: number;
  pace?: string;
  avgHr?: number;
  maxHr?: number;
  caloriesBurned: number;
  stravaActivityId?: string;
  source?: 'manual' | 'ai' | 'strava';
}

export interface LogEntry {
  id: string;
  type: EntryType;
  date: string; // YYYY-MM-DD
  createdAt: string; // ISO string
  title: string;
  portionDescription?: string;
  note?: string;
  photoUri?: string;
  location?: string;
  mood?: MoodType;
  isFavorite?: boolean;
  accentBg1?: string;
  accentBg2?: string;
  accentEmoji?: string;
  calories?: number;
  mealCategory?: MealCategory;
  macros?: MacroInfo;
  aiEstimated?: boolean;
  workout?: WorkoutMetrics;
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
  photoUri?: string;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  createdAt: string;
  mode?: 'standard' | 'thinking' | 'research';
  modelUsed?: string;
  sources?: Array<{ title: string; uri: string }>;
}

// ===== STRENGTH LOG, EXERCISE CATALOG & WEEKLY SPLIT =====
export type MuscleGroup = 'chest' | 'back' | 'legs' | 'shoulders' | 'arms' | 'core' | 'cardio' | 'other';
export type EquipmentType = 'barbell' | 'dumbbell' | 'machine' | 'cable' | 'bodyweight' | 'other';

export interface ExerciseDef {
  id: string;
  canonicalName: string;
  muscleGroup: MuscleGroup;
  equipment: EquipmentType;
  aliases: string[];
  isCustom?: boolean;
}

export interface StrengthSet {
  id: string;
  weightKg: number;
  reps: number;
  rpe?: number;
  completed?: boolean;
  isPR?: boolean;
}

export interface CardioMetrics {
  durationMin?: number;
  distanceKm?: number;
  pace?: string;
  avgHr?: number;
  maxHr?: number;
  caloriesBurned?: number;
  completed?: boolean;
}

export interface StrengthExercise {
  exerciseId: string;
  name: string; // canonicalName at time of log
  rawInput?: string; // original user input for alias learning
  sets: StrengthSet[];
  cardio?: CardioMetrics; // populated for muscleGroup === 'cardio' items (instead of sets/reps)
  note?: string;
}

export interface StrengthSession {
  id: string;
  date: string; // YYYY-MM-DD
  title: string;
  splitDay?: string;
  exercises: StrengthExercise[];
  totalVolume: number; // sum(weightKg * reps)
  estimatedCalories: number;
  durationMin: number;
  linkedEntryId?: string;
  photoUri?: string;
  updatedAt: string;
}

export type WeekdayKey = '1' | '2' | '3' | '4' | '5' | '6' | '0'; // JS getDay(): 1=T2 ... 0=CN

export interface DaySplitPlan {
  label: string; // e.g. "Push Day", "Bơi tự do 1000m", "Chạy bộ 5km", "Nghỉ"
  type: 'strength' | 'run' | 'swim' | 'cycle' | 'rest';
  exerciseIds: string[];
  targetNote?: string;
  /** v3.3.0: Optional structured cardio goal so Daily Quest auto-verifies distance/duration cleanly */
  targetDistanceKm?: number;
  targetDurationMin?: number;
}

export interface WeeklyWorkoutPlan {
  schedule: Record<WeekdayKey, DaySplitPlan>;
  reminderTime: string; // "17:30"
}

export type BossQuestMetric = 'pr_count' | 'cardio_km' | 'streak_days' | 'strength_sessions' | 'custom';

export interface BossQuest {
  id: string;
  title: string;
  subtitle: string;
  metric: BossQuestMetric;
  targetValue: number;
  unit: string;
  rewardTitle: string; // e.g. "SHADOW MONARCH"
  xpReward: number;
  createdAt: string;
}

export interface CoachMemory {
  goalSummary?: string;
  injuryNotes?: string[];
  preferredDaysOff?: WeekdayKey[];
  learnedFacts: string[]; // concise memory bullets updated automatically from coach chats & workout logs
  updatedAt: string;
}

export interface TimeCapsule {
  id: string;
  title: string;
  message: string;
  createdDate: string; // YYYY-MM-DD
  unlockDate: string; // YYYY-MM-DD
  lockDays: 30 | 90 | 180 | 365;
  photoUri?: string;
  snapshotWeightKg?: number;
  snapshotBest1RM?: number;
  snapshotStreak?: number;
  openedAt?: string;
}

export interface LifeArc {
  id: string;
  title: string; // e.g. "Chương 1 · Cut 68kg → 64kg"
  startDate: string; // YYYY-MM-DD
  endDate?: string;
  accentColor: string;
  goalNote?: string;
}

export type DailyStepsMap = Record<string, number>;
export type DailyWeightMap = Record<string, number>;

export type BeverageType =
  | 'water'
  | 'electrolyte'
  | 'dairy'
  | 'tea'
  | 'coffee'
  | 'sweet'
  | 'alcohol';

export interface HydrationLogEntry {
  id: string;
  type: BeverageType;
  label: string;
  volumeMl: number;
  effectiveMl: number;
  caffeineMg?: number;
  hasElectrolytes?: boolean;
  alcoholOffsetMl?: number;
  createdAt: string;
  hour?: number;
}

export interface DailyHydrationRecord {
  totalMl: number;
  caffeineMg: number;
  hasElectrolytes: boolean;
  alcoholOffsetMl: number;
  logs: HydrationLogEntry[];
}

export type DailyHydrationMap = Record<string, DailyHydrationRecord>;

import type { ThemeId } from './lib/themePresets';

export interface SavedMealCombo {
  id: string;
  name: string;
  mealCategory: MealCategory;
  calories: number;
  macros: MacroInfo;
  createdAt: string;
}

export type AIModelProfile = 'auto' | 'fast' | 'deep';

export interface UserSettings {
  name: string;
  dailyCalorieGoal: number;
  proteinGoal: number;
  carbsGoal: number;
  fatGoal: number;
  macroSplit?: MacroSplit;
  biometrics?: Biometrics;
  geminiApiKey: string;
  themeId?: ThemeId;
  layoutMode?: LayoutMode;
  appDisplayName?: string; // optional custom name picked by user
  soundEnabled?: boolean;
  soundVolume?: number; // 0.0 -> 1.0
  customHeroes?: Partial<Record<AnimeLayoutId, CustomHeroConfig>>;
  /** v3.1.0: Saved 1-tap meal combos, local notification reminders, 7-day sideload tracker, Face ID diary lock */
  savedCombos?: SavedMealCombo[];
  notificationsEnabled?: boolean;
  diaryReminderEnabled?: boolean;
  sideloadRefreshedAt?: string; // ISO date when user installed/refreshed IPA via iloader/SideStore
  diaryLockEnabled?: boolean;
  /** v3.2.0: Gentle weekly calorie rebalance (Cheat Day Shield) */
  calorieShieldEnabled?: boolean;
  /** v3.3.0: Solo Leveling System Quest settings, DAY/N customization, AI Coach Memory & Legacy */
  dayCounterGoal?: number; // 7 .. 365 (default 66)
  showDayCounterGoal?: boolean; // default true; false shows clean "DAY 12"
  penaltyQuestEnabled?: boolean; // default true (toggleable Penalty/Redemption quest)
  lastSeenBuildNumber?: string; // auto-resets 7-day sideload shield when user installs a new IPA build
  bossQuests?: BossQuest[];
  coachMemory?: CoachMemory;
  timeCapsules?: TimeCapsule[];
  lifeArcs?: LifeArc[];
  /** v3.3.1: AI Engine v2 speed/intelligence router preference */
  aiModelProfile?: AIModelProfile;
  /** v3.5.0: Smart Hydration Pro (B + C Hybrid) settings */
  dailyWaterGoalMl?: number; // optional manual override; unset = auto 35ml/kg
  showHydrationStrip?: boolean; // default true
  autoBeverageHydration?: boolean; // default true (BHI auto-credit in CaptureModal & Omni)
  caffeineAlertEnabled?: boolean; // default true (warns >300mg or after 15:00)
  waterReminderEnabled?: boolean; // default false (local 09:00-21:00 smart nudges)
}

export type ActiveTab = 'today' | 'moments' | 'diary' | 'ai' | 'progress' | 'settings';

export const MOOD_META: Record<
  MoodType,
  { label: string; emoji: string; color: string; bg: string }
> = {
  happy: { label: 'Vui vẻ', emoji: '☀️', color: '#D97706', bg: 'rgba(245, 158, 11, 0.14)' },
  calm: { label: 'Thư thả', emoji: '🍃', color: '#16A34A', bg: 'rgba(34, 197, 94, 0.14)' },
  focused: { label: 'Tập trung', emoji: '✨', color: '#2563EB', bg: 'rgba(37, 99, 235, 0.14)' },
  grateful: { label: 'Biết ơn', emoji: '🧡', color: '#EA580C', bg: 'rgba(234, 88, 12, 0.14)' },
  tired: { label: 'Hơi mệt', emoji: '🌙', color: '#5E5CE6', bg: 'rgba(94, 92, 230, 0.14)' },
};

export const MEAL_META: Record<MealCategory, { label: string; short: string; icon: string }> = {
  breakfast: { label: 'Bữa sáng', short: 'Sáng', icon: '🌅' },
  lunch: { label: 'Bữa trưa', short: 'Trưa', icon: '🌤️' },
  dinner: { label: 'Bữa tối', short: 'Tối', icon: '🌙' },
  snack: { label: 'Ăn nhẹ', short: 'Ăn nhẹ', icon: '☕' },
};

export const SPORT_META: Record<
  SportType,
  { label: string; short: string; icon: string; paceHint: string; distUnit: string }
> = {
  run: { label: 'Chạy bộ', short: 'RUN', icon: '🏃', paceHint: '5:25 /km', distUnit: 'km' },
  swim: { label: 'Bơi lội', short: 'SWIM', icon: '🏊', paceHint: '1:55 /100m', distUnit: 'km' },
  cycle: { label: 'Đạp xe', short: 'RIDE', icon: '🚴', paceHint: '28.5 km/h', distUnit: 'km' },
  gym: { label: 'Gym / Tạ', short: 'GYM', icon: '🏋️', paceHint: 'Volume', distUnit: 'km' },
  other: { label: 'Hoạt động khác', short: 'MOVE', icon: '⚡', paceHint: 'Nhịp độ', distUnit: 'km' },
};

export const MUSCLE_META: Record<MuscleGroup, { label: string; color: string }> = {
  chest: { label: 'Ngực', color: '#FF4D4F' },
  back: { label: 'Lưng', color: '#2563EB' },
  legs: { label: 'Chân', color: '#16A34A' },
  shoulders: { label: 'Vai', color: '#F59E0B' },
  arms: { label: 'Tay', color: '#8B5CF6' },
  core: { label: 'Bụng / Core', color: '#EC4899' },
  cardio: { label: 'Cardio', color: '#06B6D4' },
  other: { label: 'Khác', color: '#6B7280' },
};

export const WEEKDAY_ORDER: Array<{ key: WeekdayKey; short: string; full: string }> = [
  { key: '1', short: 'T2', full: 'Thứ hai' },
  { key: '2', short: 'T3', full: 'Thứ ba' },
  { key: '3', short: 'T4', full: 'Thứ tư' },
  { key: '4', short: 'T5', full: 'Thứ năm' },
  { key: '5', short: 'T6', full: 'Thứ sáu' },
  { key: '6', short: 'T7', full: 'Thứ bảy' },
  { key: '0', short: 'CN', full: 'Chủ nhật' },
];

export const DIARY_TAGS = ['Hằng ngày', 'Du lịch', 'Sức khỏe', 'Công việc', 'Gia đình'];
