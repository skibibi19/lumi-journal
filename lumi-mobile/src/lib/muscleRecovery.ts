import type {
  ExerciseDef,
  LogEntry,
  MuscleGroup,
  StrengthExercise,
  StrengthSession,
  UserSettings,
} from '../types';
import { isValidDateKey, shiftDateKey } from './dateUtils';
import { computeDailyTargets } from './tdee';

export type AnatomicalZoneId =
  | 'chest'
  | 'shoulders'
  | 'biceps'
  | 'core'
  | 'quads'
  | 'upper_back'
  | 'triceps'
  | 'lower_back'
  | 'glutes_hams'
  | 'calves';

export type RecoveryStatus = 'ready' | 'recovering' | 'fatigued';

export interface MuscleZoneState {
  id: AnatomicalZoneId;
  label: string;
  view: 'front' | 'back';
  recoveryPct: number; // 0 .. 100
  status: RecoveryStatus;
  hoursSinceLast: number | null;
  hoursToReady: number; // 0 when ready
  recentEffectiveSets: number;
  lastExerciseName?: string;
  lastTrainedDate?: string;
}

export interface MuscleRecoveryReport {
  zones: Record<AnatomicalZoneId, MuscleZoneState>;
  frontList: MuscleZoneState[];
  backList: MuscleZoneState[];
  overallReadinessPct: number;
  readyCount: number;
  recoveringCount: number;
  fatiguedCount: number;
  recommendation: string;
}

export interface WeeklyCalorieShieldReport {
  windowStartDate: string;
  todayKey: string;
  loggedPastDays: number;
  pastBudgetKcal: number;
  pastConsumedKcal: number;
  /** Positive = overate above effective targets; Negative = banked extra deficit */
  netDeltaKcal: number;
  /** Gentle daily adjustment spread over next 4 days, strictly bounded [-150, +120] */
  dailyAdjustmentKcal: number;
  baseTodayTarget: number;
  shieldTodayTarget: number;
  status: 'balanced' | 'cushioning' | 'refuel';
  headline: string;
  detail: string;
  dayBreakdown: Array<{
    date: string;
    consumed: number;
    target: number;
    logged: boolean;
  }>;
}

const ZONE_META: Array<{
  id: AnatomicalZoneId;
  label: string;
  view: 'front' | 'back';
  fullRecoveryHours: number;
}> = [
  { id: 'chest', label: 'Ngực', view: 'front', fullRecoveryHours: 54 },
  { id: 'shoulders', label: 'Vai', view: 'front', fullRecoveryHours: 44 },
  { id: 'biceps', label: 'Tay trước', view: 'front', fullRecoveryHours: 38 },
  { id: 'core', label: 'Bụng · Core', view: 'front', fullRecoveryHours: 32 },
  { id: 'quads', label: 'Đùi trước', view: 'front', fullRecoveryHours: 64 },
  { id: 'upper_back', label: 'Lưng trên · Xô', view: 'back', fullRecoveryHours: 56 },
  { id: 'triceps', label: 'Tay sau', view: 'back', fullRecoveryHours: 40 },
  { id: 'lower_back', label: 'Lưng dưới', view: 'back', fullRecoveryHours: 60 },
  { id: 'glutes_hams', label: 'Mông · Đùi sau', view: 'back', fullRecoveryHours: 64 },
  { id: 'calves', label: 'Bắp chân', view: 'back', fullRecoveryHours: 38 },
];

const clamp = (v: number, lo: number, hi: number): number =>
  Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : lo;

function resolveExerciseZoneWeights(
  ex: StrengthExercise,
  def?: ExerciseDef
): Array<{ zone: AnatomicalZoneId; weight: number }> {
  const idText = `${ex.exerciseId ?? ''} ${ex.name ?? ''} ${def?.canonicalName ?? ''}`.toLowerCase();
  const group: MuscleGroup = def?.muscleGroup ?? (ex.cardio ? 'cardio' : 'other');

  if (group === 'cardio' || ex.cardio) {
    if (/swim|bơi/.test(idText)) {
      return [
        { zone: 'upper_back', weight: 0.45 },
        { zone: 'shoulders', weight: 0.45 },
        { zone: 'core', weight: 0.25 },
      ];
    }
    return [
      { zone: 'quads', weight: 0.45 },
      { zone: 'calves', weight: 0.55 },
      { zone: 'glutes_hams', weight: 0.35 },
    ];
  }

  // Specific movement overrides before broad muscleGroup defaults
  if (/balf|calf|bắp chân/.test(idText)) {
    return [{ zone: 'calves', weight: 1.0 }];
  }
  if (/rdl|romanian|hamstring|leg_curl|móc đùi|hip_thrust|glute|mông/.test(idText)) {
    return [
      { zone: 'glutes_hams', weight: 1.0 },
      { zone: 'lower_back', weight: 0.45 },
    ];
  }
  if (/deadlift|kéo lưng/.test(idText)) {
    return [
      { zone: 'lower_back', weight: 0.95 },
      { zone: 'glutes_hams', weight: 0.85 },
      { zone: 'upper_back', weight: 0.65 },
    ];
  }
  if (/tricep|pushdown|skull|dip|tay sau/.test(idText)) {
    return [
      { zone: 'triceps', weight: 1.0 },
      { zone: 'shoulders', weight: 0.25 },
    ];
  }
  if (/curl|bicep|tay trước/.test(idText)) {
    return [{ zone: 'biceps', weight: 1.0 }];
  }

  switch (group) {
    case 'chest':
      return [
        { zone: 'chest', weight: 1.0 },
        { zone: 'triceps', weight: 0.42 },
        { zone: 'shoulders', weight: 0.38 },
      ];
    case 'back':
      return [
        { zone: 'upper_back', weight: 1.0 },
        { zone: 'biceps', weight: 0.42 },
        { zone: 'lower_back', weight: 0.30 },
      ];
    case 'legs':
      return [
        { zone: 'quads', weight: 1.0 },
        { zone: 'glutes_hams', weight: 0.68 },
        { zone: 'calves', weight: 0.35 },
      ];
    case 'shoulders':
      return [
        { zone: 'shoulders', weight: 1.0 },
        { zone: 'triceps', weight: /press|đẩy/.test(idText) ? 0.38 : 0.1 },
      ];
    case 'arms':
      return [
        { zone: 'biceps', weight: 0.85 },
        { zone: 'triceps', weight: 0.85 },
      ];
    case 'core':
      return [{ zone: 'core', weight: 1.0 }];
    default:
      return [
        { zone: 'core', weight: 0.5 },
        { zone: 'shoulders', weight: 0.4 },
      ];
  }
}

function parseSessionTimestampMs(session: StrengthSession, fallbackTodayKey: string): number {
  if (session.updatedAt) {
    const parsed = Date.parse(session.updatedAt);
    if (Number.isFinite(parsed) && parsed > 0) {
      // Guard against an old session edited days later: anchor date if updatedAt is >36h off session.date
      if (isValidDateKey(session.date)) {
        const dayNoon = Date.parse(`${session.date}T17:00:00`);
        if (Number.isFinite(dayNoon) && Math.abs(parsed - dayNoon) > 36 * 3600 * 1000) {
          return dayNoon;
        }
      }
      return parsed;
    }
  }
  const dateKey = isValidDateKey(session.date) ? session.date : fallbackTodayKey;
  const fallback = Date.parse(`${dateKey}T17:00:00`);
  return Number.isFinite(fallback) ? fallback : Date.now();
}

export function computeMuscleRecovery(params: {
  strengthSessions: StrengthSession[];
  catalog?: ExerciseDef[];
  workouts?: LogEntry[];
  todayKey: string;
  nowMs?: number;
}): MuscleRecoveryReport {
  const sessions = Array.isArray(params.strengthSessions) ? params.strengthSessions : [];
  const catalog = Array.isArray(params.catalog) ? params.catalog : [];
  const workouts = Array.isArray(params.workouts) ? params.workouts : [];
  const todayKey = isValidDateKey(params.todayKey) ? params.todayKey : '2026-12-31';
  const defaultNow = Date.parse(`${todayKey}T20:00:00`);
  const nowMs =
    typeof params.nowMs === 'number' && Number.isFinite(params.nowMs) && params.nowMs > 0
      ? params.nowMs
      : Number.isFinite(defaultNow)
        ? defaultNow
        : Date.now();

  const catMap = new Map<string, ExerciseDef>();
  for (const c of catalog) {
    if (c?.id) catMap.set(c.id, c);
  }

  const accum: Record<
    AnatomicalZoneId,
    {
      fatigueScore: number; // 0 .. 1.4
      minHoursSince: number | null;
      recentSets: number;
      lastExName?: string;
      lastDate?: string;
    }
  > = {
    chest: { fatigueScore: 0, minHoursSince: null, recentSets: 0 },
    shoulders: { fatigueScore: 0, minHoursSince: null, recentSets: 0 },
    biceps: { fatigueScore: 0, minHoursSince: null, recentSets: 0 },
    core: { fatigueScore: 0, minHoursSince: null, recentSets: 0 },
    quads: { fatigueScore: 0, minHoursSince: null, recentSets: 0 },
    upper_back: { fatigueScore: 0, minHoursSince: null, recentSets: 0 },
    triceps: { fatigueScore: 0, minHoursSince: null, recentSets: 0 },
    lower_back: { fatigueScore: 0, minHoursSince: null, recentSets: 0 },
    glutes_hams: { fatigueScore: 0, minHoursSince: null, recentSets: 0 },
    calves: { fatigueScore: 0, minHoursSince: null, recentSets: 0 },
  };

  // 1. Accumulate fatigue from structured strength sessions within last 96h
  for (const s of sessions) {
    if (!s || !Array.isArray(s.exercises)) continue;
    if (isValidDateKey(s.date) && s.date > todayKey) continue;
    const ts = parseSessionTimestampMs(s, todayKey);
    const hoursElapsed = clamp((nowMs - ts) / 3600000, 0, 9999);
    if (hoursElapsed > 96) continue;

    for (const ex of s.exercises) {
      if (!ex) continue;
      const def = catMap.get(ex.exerciseId);
      const weights = resolveExerciseZoneWeights(ex, def);

      let rawStimulusSets = 0;
      let rpeMultiplier = 1.0;

      if (ex.cardio) {
        const dur = clamp(ex.cardio.durationMin ?? 25, 5, 180);
        rawStimulusSets = dur / 15;
      } else {
        const sets = Array.isArray(ex.sets) ? ex.sets : [];
        // Count completed sets; if none ticked (user logged session without ticking), count sets with reps > 0
        const hasAnyCompleted = sets.some((st) => st?.completed);
        const activeSets = sets.filter((st) =>
          hasAnyCompleted ? Boolean(st?.completed) : (st?.reps ?? 0) > 0
        );
        rawStimulusSets = activeSets.length;
        const avgRpe =
          activeSets.length > 0
            ? activeSets.reduce((acc, st) => acc + clamp(st?.rpe ?? 7.5, 5, 10), 0) /
              activeSets.length
            : 7.5;
        rpeMultiplier = avgRpe >= 9 ? 1.22 : avgRpe >= 8 ? 1.08 : 0.94;
      }

      if (rawStimulusSets <= 0) continue;

      for (const { zone, weight } of weights) {
        const meta = ZONE_META.find((z) => z.id === zone)!;
        const decay = Math.max(0, 1 - hoursElapsed / meta.fullRecoveryHours);
        if (decay <= 0) continue;

        const effectiveSets = rawStimulusSets * weight;
        // ~6 direct hard sets = 80% initial acute fatigue
        const sessionFatigue = clamp((effectiveSets / 7.2) * rpeMultiplier, 0.06, 0.94) * decay;
        const bucket = accum[zone];
        bucket.fatigueScore += sessionFatigue;
        bucket.recentSets += effectiveSets;

        if (weight >= 0.65 && (bucket.minHoursSince === null || hoursElapsed < bucket.minHoursSince)) {
          bucket.minHoursSince = Math.round(hoursElapsed);
          bucket.lastExName = ex.name || def?.canonicalName;
          bucket.lastDate = s.date;
        } else if (bucket.minHoursSince === null) {
          bucket.minHoursSince = Math.round(hoursElapsed);
          bucket.lastExName = ex.name || def?.canonicalName;
          bucket.lastDate = s.date;
        }
      }
    }
  }

  // 2. Include standalone cardio/workout entries (Strava / CaptureModal workouts not already linked)
  const linkedIds = new Set(sessions.map((s) => s?.linkedEntryId).filter(Boolean));
  for (const w of workouts) {
    if (!w || w.type !== 'workout' || linkedIds.has(w.id)) continue;
    if (isValidDateKey(w.date) && w.date > todayKey) continue;
    const ts = w.createdAt && Number.isFinite(Date.parse(w.createdAt))
      ? Date.parse(w.createdAt)
      : Date.parse(`${w.date}T17:00:00`);
    if (!Number.isFinite(ts)) continue;
    const hoursElapsed = clamp((nowMs - ts) / 3600000, 0, 9999);
    if (hoursElapsed > 72) continue;

    const sport = w.workout?.sport ?? 'other';
    const dur = clamp(w.workout?.durationMin ?? 30, 10, 180);
    const pseudoSets = dur / 18;
    const sportZones: Array<{ zone: AnatomicalZoneId; weight: number }> =
      sport === 'swim'
        ? [
            { zone: 'upper_back', weight: 0.55 },
            { zone: 'shoulders', weight: 0.55 },
          ]
        : sport === 'run' || sport === 'cycle'
          ? [
              { zone: 'quads', weight: 0.55 },
              { zone: 'calves', weight: 0.6 },
              { zone: 'glutes_hams', weight: 0.4 },
            ]
          : [{ zone: 'core', weight: 0.4 }];

    for (const { zone, weight } of sportZones) {
      const meta = ZONE_META.find((z) => z.id === zone)!;
      const decay = Math.max(0, 1 - hoursElapsed / meta.fullRecoveryHours);
      if (decay <= 0) continue;
      const bucket = accum[zone];
      bucket.fatigueScore += clamp((pseudoSets * weight) / 8, 0.05, 0.55) * decay;
      if (bucket.minHoursSince === null || hoursElapsed < bucket.minHoursSince) {
        bucket.minHoursSince = Math.round(hoursElapsed);
        bucket.lastExName = w.title;
        bucket.lastDate = w.date;
      }
    }
  }

  const zones = {} as Record<AnatomicalZoneId, MuscleZoneState>;
  let sumPct = 0;
  let readyCount = 0;
  let recoveringCount = 0;
  let fatiguedCount = 0;

  for (const meta of ZONE_META) {
    const b = accum[meta.id];
    const cappedFatigue = clamp(b.fatigueScore, 0, 0.94);
    const recoveryPct = Math.round(clamp((1 - cappedFatigue) * 100, 6, 100));
    const status: RecoveryStatus =
      recoveryPct >= 85 ? 'ready' : recoveryPct >= 48 ? 'recovering' : 'fatigued';

    if (status === 'ready') readyCount++;
    else if (status === 'recovering') recoveringCount++;
    else fatiguedCount++;

    const remainingFraction = Math.max(0, (85 - recoveryPct) / 85);
    const hoursToReady =
      status === 'ready' ? 0 : Math.max(2, Math.round(remainingFraction * meta.fullRecoveryHours));

    zones[meta.id] = {
      id: meta.id,
      label: meta.label,
      view: meta.view,
      recoveryPct,
      status,
      hoursSinceLast: b.minHoursSince,
      hoursToReady,
      recentEffectiveSets: Number(b.recentSets.toFixed(1)),
      lastExerciseName: b.lastExName,
      lastTrainedDate: b.lastDate,
    };
    sumPct += recoveryPct;
  }

  const overallReadinessPct = Math.round(sumPct / ZONE_META.length);
  const frontList = ZONE_META.filter((z) => z.view === 'front').map((z) => zones[z.id]);
  const backList = ZONE_META.filter((z) => z.view === 'back').map((z) => zones[z.id]);

  // Smart training split suggestion
  const pushReady =
    (zones.chest.recoveryPct + zones.shoulders.recoveryPct + zones.triceps.recoveryPct) / 3;
  const pullReady =
    (zones.upper_back.recoveryPct + zones.biceps.recoveryPct) / 2;
  const legsReady =
    (zones.quads.recoveryPct + zones.glutes_hams.recoveryPct + zones.calves.recoveryPct) / 3;

  let recommendation = 'Toàn bộ nhóm cơ đang sung sức (≥85%) — sẵn sàng cho bất kỳ buổi tập nặng nào.';
  if (overallReadinessPct < 55) {
    recommendation = 'Nhiều nhóm cơ đang mỏi sâu — hôm nay ưu tiên nghỉ phục hồi, giãn cơ hoặc đi bộ nhẹ.';
  } else if (fatiguedCount > 0 || recoveringCount > 0) {
    const best = [
      { name: 'Push (Ngực · Vai · Tay sau)', score: pushReady },
      { name: 'Pull (Lưng · Xô · Tay trước)', score: pullReady },
      { name: 'Legs (Đùi · Mông · Bắp chân)', score: legsReady },
    ].sort((a, b) => b.score - a.score)[0];
    recommendation =
      best.score >= 82
        ? `Gợi ý tối ưu hôm nay: ${best.name} (${Math.round(best.score)}% sẵn sàng).`
        : `Cơ thể đang hồi (${overallReadinessPct}%) — nên tập nhẹ hoặc Cardio Zone 2.`;
  }

  return {
    zones,
    frontList,
    backList,
    overallReadinessPct,
    readyCount,
    recoveringCount,
    fatiguedCount,
    recommendation,
  };
}

export function computeWeeklyCalorieShield(params: {
  entries: LogEntry[];
  settings: UserSettings;
  todayKey: string;
}): WeeklyCalorieShieldReport {
  const entries = Array.isArray(params.entries) ? params.entries : [];
  const settings = params.settings;
  const todayKey = isValidDateKey(params.todayKey) ? params.todayKey : '2026-12-31';
  const windowStartDate = shiftDateKey(todayKey, -6);

  const dayBreakdown: WeeklyCalorieShieldReport['dayBreakdown'] = [];
  let loggedPastDays = 0;
  let pastBudgetKcal = 0;
  let pastConsumedKcal = 0;
  let todayBurned = 0;

  for (let offset = -6; offset <= 0; offset++) {
    const dKey = shiftDateKey(todayKey, offset);
    const dayEntries = entries.filter((e) => e && e.date === dKey);
    const meals = dayEntries.filter((e) => e.type === 'meal');
    const workouts = dayEntries.filter((e) => e.type === 'workout');

    const consumed = meals.reduce((s, m) => s + Math.max(0, Number(m.calories) || 0), 0);
    const burned = workouts.reduce(
      (s, w) => s + Math.max(0, Number(w.workout?.caloriesBurned ?? w.calories) || 0),
      0
    );
    if (offset === 0) todayBurned = burned;

    const target = computeDailyTargets(settings, burned).effectiveCalories;
    // Ignore obvious partial/forgotten <350 kcal days in the past so a 1-coffee day doesn't fake a huge -1800 deficit!
    const countsAsCompletePastDay = offset < 0 && meals.length > 0 && consumed >= 350;

    if (countsAsCompletePastDay) {
      loggedPastDays++;
      pastBudgetKcal += target;
      pastConsumedKcal += consumed;
    }

    dayBreakdown.push({
      date: dKey,
      consumed: Math.round(consumed),
      target: Math.round(target),
      logged: meals.length > 0,
    });
  }

  const baseTodayTarget = computeDailyTargets(settings, todayBurned).effectiveCalories;
  const netDeltaKcal = Math.round(pastConsumedKcal - pastBudgetKcal);

  // Spread surplus/deficit gently over 4 days, strictly bounded to [-150, +120] kcal/day
  let rawAdj = 0;
  if (loggedPastDays >= 2 && Math.abs(netDeltaKcal) >= 160) {
    rawAdj = Math.round(-netDeltaKcal / 4);
  }
  const dailyAdjustmentKcal = Math.round(clamp(rawAdj, -150, 120));
  const safeFloor = Math.max(1200, Math.round(baseTodayTarget * 0.78));
  const shieldTodayTarget = Math.max(safeFloor, baseTodayTarget + dailyAdjustmentKcal);
  const actualAdj = shieldTodayTarget - baseTodayTarget;

  let status: WeeklyCalorieShieldReport['status'] = 'balanced';
  let headline = 'Ngân sách 7 ngày đang cân bằng đẹp';
  let detail =
    loggedPastDays < 2
      ? 'Ghi đủ ít nhất 2 ngày bữa ăn trọn vẹn để Cheat Day Shield tự động san sẻ ngân sách tuần.'
      : `Chênh lệch tuần rất nhỏ (${netDeltaKcal >= 0 ? '+' : ''}${netDeltaKcal} kcal) — giữ nguyên mục tiêu ${baseTodayTarget.toLocaleString('vi-VN')} kcal hôm nay.`;

  if (actualAdj <= -40) {
    status = 'cushioning';
    headline = `Cheat Day Shield: San nhẹ ${actualAdj} kcal/ngày`;
    detail = `6 ngày qua dư +${netDeltaKcal.toLocaleString('vi-VN')} kcal — san êm còn ${shieldTodayTarget.toLocaleString('vi-VN')} kcal/ngày trong 4 ngày tới (không ép nhịn gắt).`;
  } else if (actualAdj >= 40) {
    status = 'refuel';
    headline = `Dư quỹ năng lượng: +${actualAdj} kcal phục hồi`;
    detail = `6 ngày qua tiết kiệm ${Math.abs(netDeltaKcal).toLocaleString('vi-VN')} kcal — hôm nay có thể nạp ${shieldTodayTarget.toLocaleString('vi-VN')} kcal để giữ cơ & sức tập.`;
  }

  return {
    windowStartDate,
    todayKey,
    loggedPastDays,
    pastBudgetKcal: Math.round(pastBudgetKcal),
    pastConsumedKcal: Math.round(pastConsumedKcal),
    netDeltaKcal,
    dailyAdjustmentKcal: actualAdj,
    baseTodayTarget,
    shieldTodayTarget,
    status,
    headline,
    detail,
    dayBreakdown,
  };
}
