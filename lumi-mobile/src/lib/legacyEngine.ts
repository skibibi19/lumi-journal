import type {
  DailyWeightMap,
  DiaryEntry,
  LifeArc,
  LogEntry,
  StrengthSession,
  TimeCapsule,
} from '../types';
import { isValidDateKey, shiftDateKey } from './dateUtils';
import { estimate1RM } from './exerciseCatalog';

export interface CapsuleViewStatus {
  capsule: TimeCapsule;
  isUnlocked: boolean;
  daysRemaining: number;
  progressRatio: number; // 0 .. 1
  weightDeltaKg: number | null;
  best1RMDeltaKg: number | null;
}

export interface MonthlyPosterSummary {
  monthKey: string; // YYYY-MM
  monthLabel: string; // "THÁNG 12 / 2026"
  loggedDays: number;
  totalMeals: number;
  totalWorkouts: number;
  totalVolumeKg: number;
  totalCardioKm: number;
  totalBurnedKcal: number;
  totalPRs: number;
  avgProteinG: number;
  avgCalories: number;
  diaryCount: number;
  highlightPhotos: string[];
  grade: 'S+' | 'S' | 'A' | 'B' | 'C';
}

export interface ThrowbackMemory {
  label: string; // "1 tuần trước" | "1 tháng trước" | "3 tháng trước" | "1 năm trước"
  dateKey: string;
  diary?: DiaryEntry;
  photoUri?: string;
  summary: string;
}

const DAY_MS = 86_400_000;

export function getBest1RMOverall(sessions: StrengthSession[]): number {
  let best = 0;
  for (const s of Array.isArray(sessions) ? sessions : []) {
    for (const ex of Array.isArray(s.exercises) ? s.exercises : []) {
      if (ex.cardio) continue;
      for (const st of Array.isArray(ex.sets) ? ex.sets : []) {
        const rm = estimate1RM(st?.weightKg ?? 0, st?.reps ?? 0);
        if (rm > best) best = rm;
      }
    }
  }
  return Math.round(best);
}

export function createTimeCapsule(params: {
  title: string;
  message: string;
  lockDays: 30 | 90 | 180 | 365;
  todayKey: string;
  photoUri?: string;
  weightsMap: DailyWeightMap;
  sessions: StrengthSession[];
  streak: number;
}): TimeCapsule {
  const today = isValidDateKey(params.todayKey) ? params.todayKey : '2026-12-31';
  const weightKeys = Object.keys(params.weightsMap || {}).sort();
  const latestWeight =
    weightKeys.length > 0 ? params.weightsMap[weightKeys[weightKeys.length - 1]] : undefined;
  return {
    id: `cap-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    title: params.title.trim() || `Hộp Thời Gian ${params.lockDays} Ngày`,
    message: params.message.trim(),
    createdDate: today,
    unlockDate: shiftDateKey(today, params.lockDays),
    lockDays: params.lockDays,
    photoUri: params.photoUri,
    snapshotWeightKg:
      typeof latestWeight === 'number' && Number.isFinite(latestWeight) ? latestWeight : undefined,
    snapshotBest1RM: getBest1RMOverall(params.sessions) || undefined,
    snapshotStreak: Math.max(0, Math.floor(params.streak || 0)),
  };
}

export function evaluateTimeCapsules(params: {
  capsules: TimeCapsule[];
  todayKey: string;
  weightsMap: DailyWeightMap;
  sessions: StrengthSession[];
}): CapsuleViewStatus[] {
  const list = Array.isArray(params.capsules) ? params.capsules : [];
  const today = isValidDateKey(params.todayKey) ? params.todayKey : '2026-12-31';
  const todayMs = Date.parse(`${today}T12:00:00`);
  const weightKeys = Object.keys(params.weightsMap || {}).sort();
  const currentWeight =
    weightKeys.length > 0 ? params.weightsMap[weightKeys[weightKeys.length - 1]] : undefined;
  const currentBest1RM = getBest1RMOverall(params.sessions);

  return list.map((cap) => {
    const unlockMs = Date.parse(`${cap.unlockDate}T12:00:00`);
    const createMs = Date.parse(`${cap.createdDate}T12:00:00`);
    const daysRemaining = Number.isFinite(unlockMs) && Number.isFinite(todayMs)
      ? Math.max(0, Math.ceil((unlockMs - todayMs) / DAY_MS))
      : 0;
    const isUnlocked = daysRemaining <= 0;
    const totalSpan = Math.max(1, Number.isFinite(unlockMs - createMs) ? (unlockMs - createMs) / DAY_MS : cap.lockDays);
    const elapsed = Math.max(0, totalSpan - daysRemaining);
    const progressRatio = Math.min(1, Math.max(0, elapsed / totalSpan));

    const weightDeltaKg =
      typeof cap.snapshotWeightKg === 'number' && typeof currentWeight === 'number'
        ? Number((currentWeight - cap.snapshotWeightKg).toFixed(1))
        : null;
    const best1RMDeltaKg =
      typeof cap.snapshotBest1RM === 'number' && currentBest1RM > 0
        ? Math.round(currentBest1RM - cap.snapshotBest1RM)
        : null;

    return {
      capsule: cap,
      isUnlocked,
      daysRemaining,
      progressRatio,
      weightDeltaKg,
      best1RMDeltaKg,
    };
  });
}

export function findThrowbackMemories(params: {
  todayKey: string;
  diaries: DiaryEntry[];
  entries: LogEntry[];
}): ThrowbackMemory[] {
  const today = isValidDateKey(params.todayKey) ? params.todayKey : '2026-12-31';
  const offsets: Array<{ days: number; label: string }> = [
    { days: -7, label: '1 tuần trước' },
    { days: -30, label: '1 tháng trước' },
    { days: -90, label: '3 tháng trước' },
    { days: -365, label: '1 năm trước' },
  ];
  const out: ThrowbackMemory[] = [];
  for (const off of offsets) {
    const target = shiftDateKey(today, off.days);
    const diary = (params.diaries || []).find((d) => d?.date === target);
    const dayEntries = (params.entries || []).filter((e) => e?.date === target);
    const photo =
      diary?.photoUri || dayEntries.find((e) => Boolean(e.photoUri))?.photoUri;
    if (!diary && dayEntries.length === 0) continue;
    const summary = diary?.title?.trim()
      ? diary.title
      : diary?.content?.trim()
        ? diary.content.slice(0, 68)
        : `${dayEntries.length} ghi chép trong ngày ${target.slice(5)}`;
    out.push({
      label: off.label,
      dateKey: target,
      diary,
      photoUri: photo,
      summary,
    });
  }
  return out;
}

export function computeMonthlyPosterSummary(params: {
  monthKey: string; // YYYY-MM
  entries: LogEntry[];
  diaries: DiaryEntry[];
  sessions: StrengthSession[];
}): MonthlyPosterSummary {
  const validMonth = /^\d{4}-\d{2}$/.test(params.monthKey)
    ? params.monthKey
    : '2026-12';
  const [yr, mo] = validMonth.split('-');
  const mEntries = (params.entries || []).filter((e) => e?.date?.startsWith(validMonth));
  const mDiaries = (params.diaries || []).filter((d) => d?.date?.startsWith(validMonth));
  const mSessions = (params.sessions || []).filter((s) => s?.date?.startsWith(validMonth));

  const meals = mEntries.filter((e) => e.type === 'meal');
  const workouts = mEntries.filter((e) => e.type === 'workout');
  const activeDates = new Set<string>([
    ...mEntries.map((e) => e.date),
    ...mDiaries.map((d) => d.date),
    ...mSessions.map((s) => s.date),
  ]);

  const mealDates = new Set(meals.map((m) => m.date));
  const mealDayDiv = Math.max(1, mealDates.size);
  const totalCalories = meals.reduce((s, m) => s + Math.max(0, Number(m.calories) || 0), 0);
  const totalProtein = meals.reduce((s, m) => s + Math.max(0, Number(m.macros?.protein) || 0), 0);
  const totalBurnedKcal = workouts.reduce(
    (s, w) => s + Math.max(0, Number(w.workout?.caloriesBurned ?? w.calories) || 0),
    0
  );
  const totalVolumeKg = mSessions.reduce((s, x) => s + Math.max(0, Number(x.totalVolume) || 0), 0);
  const linkedIds = new Set(mSessions.map((s) => s.linkedEntryId).filter(Boolean));
  let totalCardioKm = 0;
  for (const s of mSessions) {
    for (const ex of Array.isArray(s.exercises) ? s.exercises : []) {
      if (ex.cardio?.distanceKm) totalCardioKm += Math.max(0, Number(ex.cardio.distanceKm) || 0);
    }
  }
  for (const w of workouts) {
    if (!linkedIds.has(w.id) && w.workout?.distanceKm) {
      totalCardioKm += Math.max(0, Number(w.workout.distanceKm) || 0);
    }
  }

  const totalPRs = mSessions.reduce(
    (sum, s) =>
      sum +
      (Array.isArray(s.exercises) ? s.exercises : []).reduce(
        (es, ex) => es + (Array.isArray(ex.sets) ? ex.sets.filter((st) => st?.isPR).length : 0),
        0
      ),
    0
  );

  const highlightPhotos: string[] = [];
  for (const item of [...mDiaries, ...mEntries]) {
    if (item.photoUri && !highlightPhotos.includes(item.photoUri)) {
      highlightPhotos.push(item.photoUri);
      if (highlightPhotos.length >= 6) break;
    }
  }

  const score = activeDates.size * 3 + workouts.length * 4 + totalPRs * 6 + mDiaries.length * 2;
  const grade: MonthlyPosterSummary['grade'] =
    score >= 95 ? 'S+' : score >= 70 ? 'S' : score >= 45 ? 'A' : score >= 20 ? 'B' : 'C';

  return {
    monthKey: validMonth,
    monthLabel: `THÁNG ${Number(mo)} / ${yr}`,
    loggedDays: activeDates.size,
    totalMeals: meals.length,
    totalWorkouts: Math.max(workouts.length, mSessions.length),
    totalVolumeKg: Math.round(totalVolumeKg),
    totalCardioKm: Number(totalCardioKm.toFixed(1)),
    totalBurnedKcal: Math.round(totalBurnedKcal),
    totalPRs,
    avgProteinG: Math.round(totalProtein / mealDayDiv),
    avgCalories: Math.round(totalCalories / mealDayDiv),
    diaryCount: mDiaries.length,
    highlightPhotos,
    grade,
  };
}

export function groupEntriesByLifeArc(
  arcs: LifeArc[],
  entries: LogEntry[],
  diaries: DiaryEntry[]
): Array<{ arc: LifeArc; daysCount: number; workoutsCount: number; diariesCount: number }> {
  return (Array.isArray(arcs) ? arcs : []).map((arc) => {
    const end = arc.endDate || '9999-12-31';
    const eIn = (entries || []).filter((e) => e?.date >= arc.startDate && e?.date <= end);
    const dIn = (diaries || []).filter((d) => d?.date >= arc.startDate && d?.date <= end);
    const days = new Set([...eIn.map((e) => e.date), ...dIn.map((d) => d.date)]);
    return {
      arc,
      daysCount: days.size,
      workoutsCount: eIn.filter((e) => e.type === 'workout').length,
      diariesCount: dIn.length,
    };
  });
}
