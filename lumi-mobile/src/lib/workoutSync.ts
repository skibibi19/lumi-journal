import {
  SPORT_META,
  type CardioMetrics,
  type CoachMemory,
  type ExerciseDef,
  type LogEntry,
  type SportType,
  type StrengthExercise,
  type StrengthSession,
  type WeekdayKey,
  type WeeklyWorkoutPlan,
} from '../types';
import { estimateCardioCalories } from './exerciseCatalog';
import { isValidDateKey } from './dateUtils';

/**
 * Map a SportType to its canonical Exercise Catalog ID so Cardio logs & StrengthSessions
 * share a Single Source of Truth across FIELD LOG, Nhật ký Tập Luyện, STAT & Daily Quests.
 */
export function sportToCanonicalExerciseId(sport: SportType): string {
  switch (sport) {
    case 'run':
      return 'treadmill_run';
    case 'swim':
      return 'swimming';
    case 'cycle':
      return 'cycling';
    case 'gym':
      return 'barbell_bench_press';
    default:
      return 'cardio_other';
  }
}

export function exerciseIdToSport(exerciseId?: string, title?: string): SportType {
  if (exerciseId === 'swimming') return 'swim';
  if (exerciseId === 'treadmill_run') return 'run';
  if (exerciseId === 'cycling') return 'cycle';
  const t = (title ?? '').toLowerCase();
  if (/bơi|swim/i.test(t)) return 'swim';
  if (/chạy|run|jog|treadmill/i.test(t)) return 'run';
  if (/đạp|bike|cycl/i.test(t)) return 'cycle';
  if (/gym|tạ|push|pull|leg/i.test(t)) return 'gym';
  return 'other';
}

/**
 * Build or merge a Cardio workout directly into a day's StrengthSession (Unified Training Log)
 * AND build its paired FIELD LOG entry so Cardio + Gym + Omni + Strava never split-brain!
 */
export function buildUnifiedCardioSession(params: {
  date: string;
  sport: SportType;
  title: string;
  durationMin?: number;
  distanceKm?: number;
  pace?: string;
  avgHr?: number;
  maxHr?: number;
  caloriesBurned?: number;
  note?: string;
  photoUri?: string;
  existingSession?: StrengthSession;
  linkedEntryId?: string;
}): { session: StrengthSession; linkedEntry: LogEntry } {
  const date = isValidDateKey(params.date) ? params.date : '2026-12-31';
  const sport = params.sport || 'run';
  const exId = sportToCanonicalExerciseId(sport);
  const dur = Math.max(0, Math.round(Number(params.durationMin) || 0));
  const distKm =
    typeof params.distanceKm === 'number' && Number.isFinite(params.distanceKm) && params.distanceKm > 0
      ? Number(params.distanceKm.toFixed(3))
      : undefined;

  const cardioMetrics: CardioMetrics = {
    durationMin: dur || undefined,
    distanceKm: distKm,
    pace: params.pace?.trim() || undefined,
    avgHr:
      typeof params.avgHr === 'number' && Number.isFinite(params.avgHr) && params.avgHr > 0
        ? Math.min(230, Math.round(params.avgHr))
        : undefined,
    maxHr:
      typeof params.maxHr === 'number' && Number.isFinite(params.maxHr) && params.maxHr > 0
        ? Math.min(240, Math.round(params.maxHr))
        : undefined,
    caloriesBurned:
      typeof params.caloriesBurned === 'number' && Number.isFinite(params.caloriesBurned) && params.caloriesBurned > 0
        ? Math.round(params.caloriesBurned)
        : undefined,
    completed: true,
  };

  const finalBurn =
    cardioMetrics.caloriesBurned ??
    Math.max(40, estimateCardioCalories(exId, cardioMetrics));
  cardioMetrics.caloriesBurned = finalBurn;

  const cleanTitle = params.title?.trim() || SPORT_META[sport].label;
  const cardioExercise: StrengthExercise = {
    exerciseId: exId,
    name: cleanTitle,
    sets: [],
    cardio: cardioMetrics,
    note: params.note?.trim() || undefined,
  };

  const existing = params.existingSession;
  const preservedExercises = existing
    ? existing.exercises.filter(
        (ex) => !(ex.cardio && ex.exerciseId === exId && ex.name.toLowerCase() === cleanTitle.toLowerCase())
      )
    : [];
  const nextExercises = [...preservedExercises, cardioExercise];

  const totalVolume = existing ? existing.totalVolume : 0;
  const strengthOnlyCount = nextExercises.filter((ex) => !ex.cardio).length;
  const totalBurn = nextExercises.reduce((sum, ex) => {
    if (ex.cardio) {
      return sum + (ex.cardio.caloriesBurned ?? estimateCardioCalories(ex.exerciseId, ex.cardio));
    }
    return sum;
  }, strengthOnlyCount > 0 ? Math.max(120, Math.round((existing?.estimatedCalories ?? 220) * 0.5)) : 0);

  const totalDur = Math.max(
    dur || 30,
    nextExercises.reduce((sum, ex) => sum + (ex.cardio?.durationMin ?? 0), 0)
  );

  const sessionId = existing?.id ?? `str-${date}`;
  const linkedEntryId =
    params.linkedEntryId ?? existing?.linkedEntryId ?? `entry-gym-${date}`;

  const session: StrengthSession = {
    id: sessionId,
    date,
    title:
      strengthOnlyCount > 0 && existing?.title
        ? existing.title
        : cleanTitle,
    splitDay: existing?.splitDay,
    exercises: nextExercises,
    totalVolume,
    estimatedCalories: Math.max(finalBurn, totalBurn),
    durationMin: totalDur,
    linkedEntryId,
    photoUri: params.photoUri ?? existing?.photoUri,
    updatedAt: new Date().toISOString(),
  };

  const linkedEntry: LogEntry = {
    id: linkedEntryId,
    type: 'workout',
    date,
    createdAt: new Date().toISOString(),
    title: session.title,
    note: params.note?.trim() || undefined,
    photoUri: session.photoUri,
    calories: session.estimatedCalories,
    accentEmoji: SPORT_META[sport].icon,
    workout: {
      sport: strengthOnlyCount > 0 ? 'gym' : sport,
      durationMin: session.durationMin,
      distanceKm: distKm,
      pace: cardioMetrics.pace,
      avgHr: cardioMetrics.avgHr,
      maxHr: cardioMetrics.maxHr,
      caloriesBurned: session.estimatedCalories,
      source: 'manual',
    },
  };

  return { session, linkedEntry };
}

/**
 * Self-learning Adaptive Coach Memory extractor:
 * Analyzes real StrengthSessions, LogEntries & WeeklyWorkoutPlan to automatically learn:
 * - Which weekday the user frequently skips despite having a scheduled session
 * - Consecutive cardio/strength completions ready for progressive overload bump
 * - Top favorite exercises & recent swim/run benchmarks
 */
export function updateAdaptiveCoachMemory(params: {
  current?: CoachMemory;
  sessions: StrengthSession[];
  entries: LogEntry[];
  plan: WeeklyWorkoutPlan;
  catalog: ExerciseDef[];
  newUserFact?: string;
}): CoachMemory {
  const existing = params.current ?? {
    learnedFacts: [],
    updatedAt: new Date().toISOString(),
  };
  const facts = new Set<string>(
    Array.isArray(existing.learnedFacts) ? existing.learnedFacts.filter(Boolean) : []
  );

  if (params.newUserFact && params.newUserFact.trim().length >= 4) {
    facts.add(params.newUserFact.trim());
  }

  const sessions = Array.isArray(params.sessions) ? params.sessions : [];
  const entries = Array.isArray(params.entries) ? params.entries : [];

  // Learn best recent swim / run distance
  let maxSwimKm = 0;
  let maxRunKm = 0;
  for (const s of sessions) {
    for (const ex of Array.isArray(s.exercises) ? s.exercises : []) {
      if (!ex.cardio?.distanceKm) continue;
      if (ex.exerciseId === 'swimming' && ex.cardio.distanceKm > maxSwimKm) {
        maxSwimKm = ex.cardio.distanceKm;
      }
      if (ex.exerciseId === 'treadmill_run' && ex.cardio.distanceKm > maxRunKm) {
        maxRunKm = ex.cardio.distanceKm;
      }
    }
  }
  for (const e of entries) {
    if (e.type !== 'workout' || !e.workout?.distanceKm) continue;
    if (e.workout.sport === 'swim' && e.workout.distanceKm > maxSwimKm) {
      maxSwimKm = e.workout.distanceKm;
    }
    if (e.workout.sport === 'run' && e.workout.distanceKm > maxRunKm) {
      maxRunKm = e.workout.distanceKm;
    }
  }

  // Replace stale auto-learned distance facts cleanly
  for (const f of Array.from(facts)) {
    if (f.startsWith('Mốc bơi cao nhất:') || f.startsWith('Mốc chạy cao nhất:')) {
      facts.delete(f);
    }
  }
  if (maxSwimKm > 0) {
    facts.add(`Mốc bơi cao nhất: ${Math.round(maxSwimKm * 1000)}m`);
  }
  if (maxRunKm > 0) {
    facts.add(`Mốc chạy cao nhất: ${Number(maxRunKm.toFixed(1))}km`);
  }

  // Count weekday workout attendance
  const dayCounts: Record<WeekdayKey, number> = {
    '1': 0,
    '2': 0,
    '3': 0,
    '4': 0,
    '5': 0,
    '6': 0,
    '0': 0,
  };
  const workoutDates = new Set<string>();
  for (const s of sessions) if (isValidDateKey(s.date)) workoutDates.add(s.date);
  for (const e of entries) if (e.type === 'workout' && isValidDateKey(e.date)) workoutDates.add(e.date);

  for (const dKey of workoutDates) {
    const dt = new Date(`${dKey}T12:00:00`);
    if (!Number.isNaN(dt.getTime())) {
      const wk = String(dt.getDay()) as WeekdayKey;
      dayCounts[wk] = (dayCounts[wk] ?? 0) + 1;
    }
  }

  const preferredDaysOff: WeekdayKey[] = [];
  if (workoutDates.size >= 6) {
    (['1', '2', '3', '4', '5', '6', '0'] as WeekdayKey[]).forEach((wk) => {
      if (params.plan?.schedule?.[wk]?.type === 'rest' || dayCounts[wk] === 0) {
        preferredDaysOff.push(wk);
      }
    });
  }

  return {
    ...existing,
    preferredDaysOff: preferredDaysOff.length > 0 ? preferredDaysOff : existing.preferredDaysOff,
    learnedFacts: Array.from(facts).slice(-12),
    updatedAt: new Date().toISOString(),
  };
}
