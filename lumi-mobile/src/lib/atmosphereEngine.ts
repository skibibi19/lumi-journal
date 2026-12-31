import type {
  DiaryEntry,
  LogEntry,
  MoodType,
  StrengthSession,
} from '../types';
import { isValidDateKey, shiftDateKey } from './dateUtils';
import { estimate1RM } from './exerciseCatalog';

export type AwakenedTier =
  | 'dormant'
  | 'spark'
  | 'awakened'
  | 'monarch'
  | 'transcendent';

export interface ReactiveAtmosphereState {
  streakDays: number;
  tier: AwakenedTier;
  tierLabel: string;
  hasPRToday: boolean;
  todayPRCount: number;
  activeMood?: MoodType;
  /** Multiplier for aura opacity & glow radius (0.65 .. 1.55) */
  auraScale: number;
  /** Multiplier for ring/pulse animation speed (>1 = faster surge, <1 = calmer breathing) */
  tempoScale: number;
  /** Delta applied to particle count (-3 .. +4) */
  particleDelta: number;
  /** Ambient mesh orb boost across all 10 layouts (0.78 .. 1.32) */
  meshBoost: number;
  /** Non-clutter badge shown ONLY when notable (PR Surge, 7D+ Awakened, or Calm Rest mode) */
  badge: {
    text: string;
    tone: 'pr' | 'awakened' | 'calm';
  } | null;
}

const clamp = (v: number, lo: number, hi: number): number =>
  Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : lo;

export function classifyAwakenedTier(streakDays: number): {
  tier: AwakenedTier;
  label: string;
} {
  const s = Number.isFinite(streakDays) ? Math.max(0, Math.floor(streakDays)) : 0;
  if (s >= 66) return { tier: 'transcendent', label: 'TRANSCENDENT · 66D+' };
  if (s >= 21) return { tier: 'monarch', label: 'MONARCH · 21D+' };
  if (s >= 7) return { tier: 'awakened', label: 'AWAKENED · 7D+' };
  if (s >= 3) return { tier: 'spark', label: 'SPARK · 3D+' };
  return { tier: 'dormant', label: 'INITIATE' };
}

export function computeReactiveAtmosphere(params: {
  entries: LogEntry[];
  diaries: DiaryEntry[];
  strengthSessions: StrengthSession[];
  todayKey: string;
  selectedDate?: string;
}): ReactiveAtmosphereState {
  const entries = Array.isArray(params.entries) ? params.entries : [];
  const diaries = Array.isArray(params.diaries) ? params.diaries : [];
  const sessions = Array.isArray(params.strengthSessions) ? params.strengthSessions : [];
  const todayKey = isValidDateKey(params.todayKey) ? params.todayKey : '2026-12-31';
  const focusDate =
    params.selectedDate && isValidDateKey(params.selectedDate)
      ? params.selectedDate
      : todayKey;

  // 1. Streak across meals, workouts, strength sessions, and diaries
  const activeDates = new Set<string>();
  for (const e of entries) {
    if (e && isValidDateKey(e.date)) activeDates.add(e.date);
  }
  for (const d of diaries) {
    if (d && isValidDateKey(d.date) && (d.content?.trim() || d.title?.trim())) {
      activeDates.add(d.date);
    }
  }
  for (const s of sessions) {
    if (s && isValidDateKey(s.date)) activeDates.add(s.date);
  }

  let streakDays = 0;
  let cursor = activeDates.has(todayKey) ? todayKey : shiftDateKey(todayKey, -1);
  while (cursor && activeDates.has(cursor) && streakDays < 3650) {
    streakDays++;
    cursor = shiftDateKey(cursor, -1);
  }

  const { tier, label: tierLabel } = classifyAwakenedTier(streakDays);

  // 2. Detect PRs on focusDate (either flagged set.isPR OR beating prior historical Epley 1RM)
  const priorBestByEx = new Map<string, number>();
  for (const s of sessions) {
    if (!s || !isValidDateKey(s.date) || s.date >= focusDate) continue;
    for (const ex of Array.isArray(s.exercises) ? s.exercises : []) {
      if (!ex?.exerciseId || ex.cardio) continue;
      let best = priorBestByEx.get(ex.exerciseId) ?? 0;
      for (const st of Array.isArray(ex.sets) ? ex.sets : []) {
        const rm = estimate1RM(st?.weightKg ?? 0, st?.reps ?? 0);
        if (rm > best) best = rm;
      }
      if (best > 0) priorBestByEx.set(ex.exerciseId, best);
    }
  }

  let todayPRCount = 0;
  for (const s of sessions) {
    if (!s || s.date !== focusDate) continue;
    for (const ex of Array.isArray(s.exercises) ? s.exercises : []) {
      if (!ex?.exerciseId || ex.cardio) continue;
      const priorBest = priorBestByEx.get(ex.exerciseId) ?? 0;
      let hitForExercise = false;
      for (const st of Array.isArray(ex.sets) ? ex.sets : []) {
        if (st?.isPR) {
          hitForExercise = true;
          break;
        }
        const rm = estimate1RM(st?.weightKg ?? 0, st?.reps ?? 0);
        if (priorBest > 0 && rm > priorBest) {
          hitForExercise = true;
          break;
        }
      }
      if (hitForExercise) todayPRCount++;
    }
  }
  const hasPRToday = todayPRCount > 0;

  // 3. Mood from focusDate diary
  const focusDiary = diaries.find((d) => d?.date === focusDate);
  const activeMood = focusDiary?.mood;

  // 4. Derive smooth GPU parameters
  let auraScale = 1.0;
  let tempoScale = 1.0;
  let particleDelta = 0;
  let meshBoost = 1.0;

  if (tier === 'spark') {
    auraScale += 0.05;
    meshBoost += 0.04;
  } else if (tier === 'awakened') {
    auraScale += 0.12;
    tempoScale += 0.08;
    particleDelta += 1;
    meshBoost += 0.10;
  } else if (tier === 'monarch') {
    auraScale += 0.20;
    tempoScale += 0.14;
    particleDelta += 2;
    meshBoost += 0.16;
  } else if (tier === 'transcendent') {
    auraScale += 0.28;
    tempoScale += 0.20;
    particleDelta += 3;
    meshBoost += 0.22;
  }

  if (hasPRToday) {
    auraScale += 0.24;
    tempoScale += 0.24;
    particleDelta += 2;
    meshBoost += 0.14;
  }

  if (activeMood === 'tired' && !hasPRToday) {
    // Gentle empathetic dim & slower rain/pulse rhythm when user logs feeling tired
    auraScale *= 0.78;
    tempoScale *= 0.68;
    particleDelta -= 2;
    meshBoost *= 0.86;
  } else if (activeMood === 'calm' && !hasPRToday) {
    tempoScale *= 0.84;
  } else if (activeMood === 'focused' || activeMood === 'happy') {
    auraScale += 0.05;
  }

  auraScale = Number(clamp(auraScale, 0.65, 1.55).toFixed(2));
  tempoScale = Number(clamp(tempoScale, 0.62, 1.50).toFixed(2));
  particleDelta = Math.round(clamp(particleDelta, -3, 4));
  meshBoost = Number(clamp(meshBoost, 0.78, 1.32).toFixed(2));

  let badge: ReactiveAtmosphereState['badge'] = null;
  if (hasPRToday) {
    badge = {
      text: todayPRCount > 1 ? `⚡ ${todayPRCount} PR SURGE` : '⚡ PR SURGE',
      tone: 'pr',
    };
  } else if (activeMood === 'tired') {
    badge = {
      text: '🌙 NHỊP DỊU PHỤC HỒI',
      tone: 'calm',
    };
  } else if (streakDays >= 7) {
    badge = {
      text: `🔥 ${tierLabel}`,
      tone: 'awakened',
    };
  }

  return {
    streakDays,
    tier,
    tierLabel,
    hasPRToday,
    todayPRCount,
    activeMood,
    auraScale,
    tempoScale,
    particleDelta,
    meshBoost,
    badge,
  };
}
