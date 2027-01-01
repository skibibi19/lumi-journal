import type {
  BeverageType,
  DailyHydrationMap,
  DailyHydrationRecord,
  HydrationLogEntry,
  LogEntry,
  StrengthSession,
  UserSettings,
} from '../types';
import { isValidDateKey, shiftDateKey } from './dateUtils';

export interface BeverageBhiMeta {
  type: BeverageType;
  label: string;
  shortLabel: string;
  emoji: string;
  bhiFactor: number; // 1.0 = 100%, -0.5 = alcohol offset (+50% extra water needed)
  defaultMl: number;
  defaultCaffeineMg: number;
  hasElectrolytes?: boolean;
  color: string;
}

export const BEVERAGE_BHI_META: Record<BeverageType, BeverageBhiMeta> = {
  water: {
    type: 'water',
    label: 'Nước lọc',
    shortLabel: 'Nước lọc',
    emoji: '💧',
    bhiFactor: 1.0,
    defaultMl: 250,
    defaultCaffeineMg: 0,
    color: '#0EA5E9',
  },
  electrolyte: {
    type: 'electrolyte',
    label: 'Điện giải / Nước dừa',
    shortLabel: 'Điện giải',
    emoji: '⚡',
    bhiFactor: 1.0,
    defaultMl: 330,
    defaultCaffeineMg: 0,
    hasElectrolytes: true,
    color: '#10B981',
  },
  dairy: {
    type: 'dairy',
    label: 'Sữa / Whey Shake',
    shortLabel: 'Sữa/Whey',
    emoji: '🥛',
    bhiFactor: 1.0,
    defaultMl: 350,
    defaultCaffeineMg: 0,
    color: '#6366F1',
  },
  tea: {
    type: 'tea',
    label: 'Trà / Nước ép',
    shortLabel: 'Trà/Ép',
    emoji: '🍵',
    bhiFactor: 0.9,
    defaultMl: 300,
    defaultCaffeineMg: 35,
    color: '#16A34A',
  },
  coffee: {
    type: 'coffee',
    label: 'Cà phê / Matcha',
    shortLabel: 'Cà phê',
    emoji: '☕',
    bhiFactor: 0.8,
    defaultMl: 250,
    defaultCaffeineMg: 95,
    color: '#B45309',
  },
  sweet: {
    type: 'sweet',
    label: 'Trà sữa / Nước ngọt',
    shortLabel: 'Ngọt/Gas',
    emoji: '🧋',
    bhiFactor: 0.7,
    defaultMl: 330,
    defaultCaffeineMg: 25,
    color: '#EC4899',
  },
  alcohol: {
    type: 'alcohol',
    label: 'Bia / Rượu',
    shortLabel: 'Bia/Rượu',
    emoji: '🍺',
    bhiFactor: -0.5,
    defaultMl: 330,
    defaultCaffeineMg: 0,
    color: '#EF4444',
  },
};

export const QUICK_BEVERAGE_CHOICES: BeverageType[] = [
  'electrolyte',
  'coffee',
  'tea',
  'dairy',
  'sweet',
  'alcohol',
];

export interface DetectedBeverageCredit {
  type: BeverageType;
  label: string;
  volumeMl: number;
  effectiveMl: number;
  alcoholOffsetMl: number;
  caffeineMg: number;
  hasElectrolytes: boolean;
  bhiPercent: number;
  summaryText: string;
}

export interface DailyHydrationSummary {
  date: string;
  totalMl: number;
  baseGoalMl: number;
  workoutBonusMl: number;
  alcoholOffsetMl: number;
  effectiveGoalMl: number;
  ratio: number; // 0 .. 1+
  percent: number; // 0 .. 100+
  remainingMl: number;
  caffeineMg: number;
  lateCaffeine: boolean;
  caffeineStatus: 'none' | 'ok' | 'late' | 'high';
  caffeineNotice: string | null;
  hasElectrolytes: boolean;
  needsElectrolytes: boolean;
  electrolyteStatus: 'none' | 'needed' | 'replenished';
  logs: HydrationLogEntry[];
}

export function createEmptyHydrationRecord(): DailyHydrationRecord {
  return {
    totalMl: 0,
    caffeineMg: 0,
    hasElectrolytes: false,
    alcoholOffsetMl: 0,
    logs: [],
  };
}

function clamp(v: number, lo: number, hi: number): number {
  return Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : lo;
}

/**
 * Compute dynamic base hydration goal:
 * - Uses manual override if configured (1000..7000 ml).
 * - Otherwise auto-scales at 35 ml / kg body weight (rounded to nearest 50 ml, clamped 1500..4500 ml).
 */
export function computeBaseWaterGoalMl(settings?: Partial<UserSettings>): number {
  const override = Number(settings?.dailyWaterGoalMl);
  if (Number.isFinite(override) && override >= 1000 && override <= 7000) {
    return Math.round(override / 50) * 50;
  }
  const weight = Number(settings?.biometrics?.weightKg);
  const safeWeight = Number.isFinite(weight) && weight >= 35 && weight <= 200 ? weight : 68;
  return Math.round(clamp(safeWeight * 35, 1500, 4500) / 50) * 50;
}

/**
 * Compute dynamic daily hydration target, sweat compensation (+15 ml/min cardio, +8 ml/min strength),
 * alcohol offset (+50% extra water needed), Electrolyte Shield (cardio >= 45m or burn >= 450 kcal),
 * and Caffeine Watch (> 300 mg or after 15:00).
 */
export function computeDailyHydrationSummary(params: {
  date: string;
  hydrationMap?: DailyHydrationMap;
  entries?: LogEntry[];
  strengthSessions?: StrengthSession[];
  settings?: Partial<UserSettings>;
}): DailyHydrationSummary {
  const date = isValidDateKey(params.date) ? params.date : '2027-01-01';
  const rec = params.hydrationMap?.[date] ?? createEmptyHydrationRecord();
  const entries = Array.isArray(params.entries) ? params.entries : [];
  const sessions = Array.isArray(params.strengthSessions) ? params.strengthSessions : [];
  const settings = params.settings;

  const baseGoalMl = computeBaseWaterGoalMl(settings);

  // Deduplicated workout sweat calculation for this date
  const daySessions = sessions.filter((s) => s && s.date === date);
  const linkedIds = new Set(
    daySessions.map((s) => s.linkedEntryId).filter((x): x is string => Boolean(x))
  );
  const dayWorkouts = entries.filter((e) => e && e.date === date && e.type === 'workout');

  let cardioMin = 0;
  let strengthMin = 0;
  let totalBurned = 0;

  for (const s of daySessions) {
    const dur = Math.max(0, Number(s.durationMin) || 0);
    const exList = Array.isArray(s.exercises) ? s.exercises : [];
    const cardioExMin = exList.reduce(
      (acc, ex) => acc + Math.max(0, Number(ex.cardio?.durationMin) || 0),
      0
    );
    const hasStrengthSets = exList.some((ex) => Array.isArray(ex.sets) && ex.sets.length > 0);
    if (cardioExMin > 0) {
      cardioMin += cardioExMin;
      if (hasStrengthSets && dur > cardioExMin) {
        strengthMin += dur - cardioExMin;
      }
    } else if (hasStrengthSets) {
      strengthMin += dur;
    } else {
      cardioMin += dur;
    }
    totalBurned += Math.max(0, Number(s.estimatedCalories) || 0);
  }

  for (const w of dayWorkouts) {
    if (linkedIds.has(w.id) || w.id === `entry-gym-${date}`) continue;
    const dur = Math.max(0, Number(w.workout?.durationMin) || 0);
    const sport = w.workout?.sport ?? 'other';
    if (sport === 'gym') strengthMin += dur;
    else cardioMin += dur;
    totalBurned += Math.max(0, Number(w.workout?.caloriesBurned ?? w.calories) || 0);
  }

  const rawWorkoutBonus = cardioMin * 15 + strengthMin * 8;
  const workoutBonusMl =
    rawWorkoutBonus > 0
      ? Math.round(clamp(rawWorkoutBonus, 0, 2500) / 50) * 50
      : 0;

  const alcoholOffsetMl = Math.max(0, Math.round(Number(rec.alcoholOffsetMl) || 0));
  const effectiveGoalMl = Math.max(1000, baseGoalMl + workoutBonusMl + alcoholOffsetMl);
  const totalMl = Math.max(0, Math.round(Number(rec.totalMl) || 0));
  const ratio = effectiveGoalMl > 0 ? totalMl / effectiveGoalMl : 0;
  const percent = Math.round(ratio * 100);
  const remainingMl = Math.max(0, effectiveGoalMl - totalMl);

  const logs = Array.isArray(rec.logs) ? rec.logs : [];
  const caffeineMg = Math.max(0, Math.round(Number(rec.caffeineMg) || 0));
  const lateCaffeine = logs.some(
    (l) => (Number(l.caffeineMg) || 0) > 0 && typeof l.hour === 'number' && l.hour >= 15
  );

  const caffeineAlertEnabled = settings?.caffeineAlertEnabled !== false;
  let caffeineStatus: DailyHydrationSummary['caffeineStatus'] = 'none';
  let caffeineNotice: string | null = null;
  if (caffeineMg > 0) {
    if (caffeineAlertEnabled && caffeineMg > 300) {
      caffeineStatus = 'high';
      caffeineNotice = `Đã nạp ${caffeineMg}mg Caffeine (>300mg) — hạn chế thêm cà phê để bảo vệ nhịp tim & giấc ngủ sâu.`;
    } else if (caffeineAlertEnabled && lateCaffeine) {
      caffeineStatus = 'late';
      caffeineNotice = `Có Caffeine sau 15:00 (${caffeineMg}mg) — tránh uống thêm buổi tối để ngủ sâu hồi cơ.`;
    } else {
      caffeineStatus = 'ok';
    }
  }

  const hasElectrolytes = Boolean(rec.hasElectrolytes);
  const needsElectrolytes = cardioMin >= 45 || totalBurned >= 450;
  const electrolyteStatus: DailyHydrationSummary['electrolyteStatus'] = hasElectrolytes
    ? 'replenished'
    : needsElectrolytes
      ? 'needed'
      : 'none';

  return {
    date,
    totalMl,
    baseGoalMl,
    workoutBonusMl,
    alcoholOffsetMl,
    effectiveGoalMl,
    ratio,
    percent,
    remainingMl,
    caffeineMg,
    lateCaffeine,
    caffeineStatus,
    caffeineNotice,
    hasElectrolytes,
    needsElectrolytes,
    electrolyteStatus,
    logs,
  };
}

/**
 * Pure immutable reducer adding a beverage log with BHI hydration factor, caffeine & electrolyte tracking.
 */
export function applyBeverageToHydrationMap(
  map: DailyHydrationMap,
  date: string,
  input: {
    type: BeverageType;
    volumeMl?: number;
    label?: string;
    caffeineMg?: number;
    hasElectrolytes?: boolean;
    hour?: number;
  }
): DailyHydrationMap {
  const safeDate = isValidDateKey(date) ? date : '2027-01-01';
  const meta = BEVERAGE_BHI_META[input.type] ?? BEVERAGE_BHI_META.water;
  const volumeMl = Math.round(clamp(Number(input.volumeMl ?? meta.defaultMl) || meta.defaultMl, 20, 3000));
  const isAlcohol = input.type === 'alcohol';
  const effectiveMl = isAlcohol ? 0 : Math.round(volumeMl * meta.bhiFactor);
  const alcoholOffsetMl = isAlcohol ? Math.round(volumeMl * Math.abs(meta.bhiFactor)) : 0;
  const caffeineMg =
    typeof input.caffeineMg === 'number' && Number.isFinite(input.caffeineMg)
      ? Math.max(0, Math.round(input.caffeineMg))
      : meta.defaultCaffeineMg;
  const hasElectrolytes = Boolean(input.hasElectrolytes ?? meta.hasElectrolytes);
  const hour =
    typeof input.hour === 'number' && Number.isFinite(input.hour)
      ? Math.floor(clamp(input.hour, 0, 23))
      : new Date().getHours();

  const entry: HydrationLogEntry = {
    id: `h2o-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    type: input.type,
    label: input.label?.trim() || meta.label,
    volumeMl,
    effectiveMl,
    caffeineMg: caffeineMg > 0 ? caffeineMg : undefined,
    hasElectrolytes: hasElectrolytes || undefined,
    alcoholOffsetMl: alcoholOffsetMl > 0 ? alcoholOffsetMl : undefined,
    createdAt: new Date().toISOString(),
    hour,
  };

  const prev = map[safeDate] ?? createEmptyHydrationRecord();
  const nextLogs = [...(Array.isArray(prev.logs) ? prev.logs : []), entry].slice(-40);
  const nextRecord: DailyHydrationRecord = {
    totalMl: Math.max(0, Math.round((Number(prev.totalMl) || 0) + effectiveMl)),
    caffeineMg: Math.max(0, Math.round((Number(prev.caffeineMg) || 0) + caffeineMg)),
    hasElectrolytes: Boolean(prev.hasElectrolytes || hasElectrolytes),
    alcoholOffsetMl: Math.max(0, Math.round((Number(prev.alcoholOffsetMl) || 0) + alcoholOffsetMl)),
    logs: nextLogs,
  };

  return {
    ...map,
    [safeDate]: nextRecord,
  };
}

/**
 * Pure immutable undo: pops the most recent drink entry on `date` (or subtracts 250ml if no logs array).
 */
export function undoLastHydrationLog(
  map: DailyHydrationMap,
  date: string
): DailyHydrationMap {
  const prev = map[date];
  if (!prev) return map;
  const logs = Array.isArray(prev.logs) ? prev.logs : [];
  if (logs.length === 0) {
    return {
      ...map,
      [date]: {
        ...prev,
        totalMl: Math.max(0, Math.round((Number(prev.totalMl) || 0) - 250)),
      },
    };
  }
  const popped = logs[logs.length - 1];
  const remainingLogs = logs.slice(0, -1);
  return {
    ...map,
    [date]: {
      totalMl: Math.max(0, Math.round((Number(prev.totalMl) || 0) - (popped.effectiveMl || 0))),
      caffeineMg: Math.max(0, Math.round((Number(prev.caffeineMg) || 0) - (popped.caffeineMg || 0))),
      hasElectrolytes: remainingLogs.some((l) => Boolean(l.hasElectrolytes)),
      alcoholOffsetMl: Math.max(
        0,
        Math.round((Number(prev.alcoholOffsetMl) || 0) - (popped.alcoholOffsetMl || 0))
      ),
      logs: remainingLogs,
    },
  };
}

// Explicitly exclude soup / noodle dishes so pho/bun/canh never inflate water intake!
const SOUP_EXCLUSION_RE =
  /(?:phở|bún|miến|hủ tiếu|cháo|canh|súp|lẩu|mì nước|mì tôm|ramen|udon|bánh canh)/i;

function parseExplicitVolumeMl(text: string): number | null {
  const mlMatch = /(\d{2,4})\s*ml\b/i.exec(text);
  if (mlMatch) {
    const v = Number(mlMatch[1]);
    if (Number.isFinite(v) && v >= 30 && v <= 3000) return Math.round(v);
  }
  const lMatch = /(\d+(?:[.,]\d{1,2})?)\s*(?:lít|lit|l)(?=$|[\s,;.!?)])/i.exec(text);
  if (lMatch) {
    const v = Number(lMatch[1].replace(',', '.')) * 1000;
    if (Number.isFinite(v) && v >= 100 && v <= 4000) return Math.round(v);
  }
  const cupMatch = /(\d+)\s*(?:ly|cốc|chai|lon|bình)\b/i.exec(text);
  if (cupMatch) {
    const count = Math.min(8, Math.max(1, Number(cupMatch[1]) || 1));
    const unit = cupMatch[0].toLowerCase();
    const perUnit = unit.includes('bình') ? 500 : unit.includes('chai') ? 500 : unit.includes('lon') ? 330 : 250;
    return count * perUnit;
  }
  return null;
}

/**
 * Smart Vietnamese/English beverage detector for CaptureModal & Omni-Capture.
 * Returns null for solid meals & soups so water totals stay accurate.
 */
export function detectBeverageFromMealTitle(
  title: string,
  portionDesc?: string
): DetectedBeverageCredit | null {
  const combined = `${title || ''} ${portionDesc || ''}`.trim();
  if (combined.length < 2) return null;
  if (SOUP_EXCLUSION_RE.test(combined)) return null;

  const explicitVol = parseExplicitVolumeMl(combined);
  let matchedType: BeverageType | null = null;
  let customCaffeine: number | null = null;

  if (/(?:bia|beer|tiger|heineken|saigon|budweiser|strongbow|rượu|vang|wine|cocktail|soju|whisky|vodka|gin)/i.test(combined)) {
    matchedType = 'alcohol';
  } else if (/(?:điện giải|oresol|revive|pocari|nước dừa|dừa tươi|coconut water|electrolyte|gatorade|aquarius|isostar)/i.test(combined)) {
    matchedType = 'electrolyte';
  } else if (/(?:pre[\s-]?workout|cà phê|cafe|coffee|bạc xỉu|espresso|americano|latte|cappuccino|cold brew|matcha)/i.test(combined)) {
    matchedType = 'coffee';
    if (/pre[\s-]?workout/i.test(combined)) customCaffeine = 180;
    else if (/matcha/i.test(combined)) customCaffeine = 70;
    else if (/espresso|americano|đen đá|đen nóng|cold brew/i.test(combined)) customCaffeine = 110;
    else customCaffeine = 85;
  } else if (/(?:whey|protein shake|sữa tươi|sữa hạt|sữa đậu nành|sữa chua uống|sữa ít béo|milk\b|shake\b)/i.test(combined)) {
    matchedType = 'dairy';
  } else if (/(?:trà sữa|milk tea|coca|pepsi|sprite|fanta|sting|red\s?bull|bò húc|monster|nước ngọt|soda|trà đào|trà vải|trà chanh|trà tắc)/i.test(combined)) {
    matchedType = 'sweet';
    if (/red\s?bull|bò húc|monster/i.test(combined)) customCaffeine = 80;
    else if (/sting|coca|pepsi/i.test(combined)) customCaffeine = 35;
    else if (/trà sữa/i.test(combined)) customCaffeine = 45;
  } else if (/(?:trà xanh|trà đá|trà ô long|trà sen|trà hoa|trà gừng|nước ép|nước cam|nước chanh|sinh tố|smoothie|juice|kombucha|trà\b)/i.test(combined)) {
    matchedType = 'tea';
    if (/nước ép|nước cam|nước chanh|sinh tố|smoothie|juice/i.test(combined)) customCaffeine = 0;
  } else if (/(?:nước lọc|nước suối|nước khoáng|nước ấm|nước tinh khiết|\bwater\b)/i.test(combined)) {
    matchedType = 'water';
  }

  if (!matchedType) return null;

  const meta = BEVERAGE_BHI_META[matchedType];
  const volumeMl = explicitVol ?? meta.defaultMl;
  const isAlcohol = matchedType === 'alcohol';
  const effectiveMl = isAlcohol ? 0 : Math.round(volumeMl * meta.bhiFactor);
  const alcoholOffsetMl = isAlcohol ? Math.round(volumeMl * Math.abs(meta.bhiFactor)) : 0;
  const caffeineMg = customCaffeine !== null ? customCaffeine : meta.defaultCaffeineMg;
  const hasElectrolytes = Boolean(meta.hasElectrolytes);
  const bhiPercent = Math.round(meta.bhiFactor * 100);

  const summaryText = isAlcohol
    ? `🍺 Bù thêm +${alcoholOffsetMl}ml nước lọc (${meta.shortLabel} −50% BHI)`
    : `${meta.emoji} Cộng +${effectiveMl}ml nước (${meta.shortLabel} · ${bhiPercent}%${hasElectrolytes ? ' · ⚡ Điện giải' : ''}${caffeineMg > 0 ? ` · ${caffeineMg}mg Caf` : ''})`;

  return {
    type: matchedType,
    label: title.trim() || meta.label,
    volumeMl,
    effectiveMl,
    alcoholOffsetMl,
    caffeineMg,
    hasElectrolytes,
    bhiPercent,
    summaryText,
  };
}

/**
 * Compute consecutive hydration streak (>= 85% effectiveGoalMl) & period average ml for STAT.
 */
export function computeHydrationStats(params: {
  hydrationMap?: DailyHydrationMap;
  entries?: LogEntry[];
  strengthSessions?: StrengthSession[];
  settings?: Partial<UserSettings>;
  todayKey: string;
  periodDays?: number;
}): {
  streakDays: number;
  avgMl: number;
  daysMet: number;
  loggedDays: number;
  todaySummary: DailyHydrationSummary;
} {
  const period = Math.max(7, Math.min(30, params.periodDays ?? 7));
  const todaySummary = computeDailyHydrationSummary({
    date: params.todayKey,
    hydrationMap: params.hydrationMap,
    entries: params.entries,
    strengthSessions: params.strengthSessions,
    settings: params.settings,
  });

  let streakDays = 0;
  for (let i = 0; i < 60; i++) {
    const dk = shiftDateKey(params.todayKey, -i);
    const s = computeDailyHydrationSummary({
      date: dk,
      hydrationMap: params.hydrationMap,
      entries: params.entries,
      strengthSessions: params.strengthSessions,
      settings: params.settings,
    });
    if (s.totalMl > 0 && s.ratio >= 0.85) {
      streakDays++;
    } else if (i === 0) {
      // Today still in progress: don't break yesterday's streak yet
      continue;
    } else {
      break;
    }
  }

  let sumMl = 0;
  let loggedDays = 0;
  let daysMet = 0;
  for (let i = 0; i < period; i++) {
    const dk = shiftDateKey(params.todayKey, -i);
    const s = computeDailyHydrationSummary({
      date: dk,
      hydrationMap: params.hydrationMap,
      entries: params.entries,
      strengthSessions: params.strengthSessions,
      settings: params.settings,
    });
    if (s.totalMl > 0) {
      loggedDays++;
      sumMl += s.totalMl;
      if (s.ratio >= 0.85) daysMet++;
    }
  }

  return {
    streakDays,
    avgMl: loggedDays > 0 ? Math.round(sumMl / loggedDays) : 0,
    daysMet,
    loggedDays,
    todaySummary,
  };
}
