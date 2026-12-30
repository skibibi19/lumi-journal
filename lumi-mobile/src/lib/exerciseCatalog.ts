import type {
  CardioMetrics,
  ExerciseDef,
  StrengthExercise,
  StrengthSession,
  WeeklyWorkoutPlan,
} from '../types';

/** Pre-seeded canonical exercise library (48 common gym & conditioning movements). */
export const DEFAULT_EXERCISES: ExerciseDef[] = [
  // CHEST
  { id: 'barbell_bench_press', canonicalName: 'Barbell Bench Press', muscleGroup: 'chest', equipment: 'barbell', aliases: ['bench', 'bench press', 'bb bench', 'đẩy ngực ngang', 'đẩy ngực đòn', 'nằm đẩy ngực'] },
  { id: 'incline_barbell_press', canonicalName: 'Incline Barbell Press', muscleGroup: 'chest', equipment: 'barbell', aliases: ['incline bench', 'incline bb', 'đẩy ngực trên đòn', 'đẩy ngực dốc lên'] },
  { id: 'incline_dumbbell_press', canonicalName: 'Incline Dumbbell Press', muscleGroup: 'chest', equipment: 'dumbbell', aliases: ['incline db', 'incline db press', 'đẩy ngực trên tạ đơn', 'ngực trên db'] },
  { id: 'flat_dumbbell_press', canonicalName: 'Flat Dumbbell Press', muscleGroup: 'chest', equipment: 'dumbbell', aliases: ['db bench', 'db press', 'đẩy ngực ngang tạ đơn'] },
  { id: 'chest_fly_machine', canonicalName: 'Pec Deck / Machine Fly', muscleGroup: 'chest', equipment: 'machine', aliases: ['pec deck', 'ép ngực máy', 'machine fly', 'butterfly'] },
  { id: 'cable_crossover', canonicalName: 'Cable Crossover', muscleGroup: 'chest', equipment: 'cable', aliases: ['cable fly', 'ép ngực cáp', 'kéo cáp ngực'] },
  { id: 'push_up', canonicalName: 'Push-Up', muscleGroup: 'chest', equipment: 'bodyweight', aliases: ['push up', 'pushup', 'hít đất', 'chống đẩy'] },
  { id: 'chest_dip', canonicalName: 'Dip (Chest / Tricep)', muscleGroup: 'chest', equipment: 'bodyweight', aliases: ['dips', 'dip', 'xà kép'] },

  // BACK
  { id: 'pull_up', canonicalName: 'Pull-Up', muscleGroup: 'back', equipment: 'bodyweight', aliases: ['pull up', 'pullup', 'kéo xà', 'hít xà đơn'] },
  { id: 'chin_up', canonicalName: 'Chin-Up', muscleGroup: 'back', equipment: 'bodyweight', aliases: ['chin up', 'chinup', 'kéo xà ngược'] },
  { id: 'lat_pulldown', canonicalName: 'Lat Pulldown', muscleGroup: 'back', equipment: 'cable', aliases: ['pulldown', 'kéo xô', 'kéo xô cáp', 'lat pull'] },
  { id: 'barbell_row', canonicalName: 'Barbell Bent-Over Row', muscleGroup: 'back', equipment: 'barbell', aliases: ['bb row', 'barbell row', 'kéo lưng đòn', 'gập người kéo đòn'] },
  { id: 'dumbbell_row', canonicalName: 'One-Arm Dumbbell Row', muscleGroup: 'back', equipment: 'dumbbell', aliases: ['db row', 'kéo lưng tạ đơn', 'kéo 1 tay'] },
  { id: 'seated_cable_row', canonicalName: 'Seated Cable Row', muscleGroup: 'back', equipment: 'cable', aliases: ['cable row', 'kéo cáp ngồi', 'row cáp'] },
  { id: 't_bar_row', canonicalName: 'T-Bar Row', muscleGroup: 'back', equipment: 'barbell', aliases: ['tbar row', 't bar', 'kéo chữ t'] },
  { id: 'face_pull', canonicalName: 'Face Pull', muscleGroup: 'back', equipment: 'cable', aliases: ['facepull', 'kéo cáp mặt', 'vai sau cáp'] },
  { id: 'deadlift', canonicalName: 'Conventional Deadlift', muscleGroup: 'back', equipment: 'barbell', aliases: ['deadlift', 'dl', 'kéo tạ'] },
  { id: 'straight_arm_pulldown', canonicalName: 'Straight-Arm Pulldown', muscleGroup: 'back', equipment: 'cable', aliases: ['ép xô thẳng tay', 'cable pullover'] },

  // LEGS
  { id: 'back_squat', canonicalName: 'Barbell Back Squat', muscleGroup: 'legs', equipment: 'barbell', aliases: ['squat', 'bb squat', 'gánh tạ', 'ngồi xổm đòn'] },
  { id: 'front_squat', canonicalName: 'Front Squat', muscleGroup: 'legs', equipment: 'barbell', aliases: ['squat trước'] },
  { id: 'leg_press', canonicalName: 'Leg Press', muscleGroup: 'legs', equipment: 'machine', aliases: ['đạp đùi', 'đạp máy chân'] },
  { id: 'romanian_deadlift', canonicalName: 'Romanian Deadlift (RDL)', muscleGroup: 'legs', equipment: 'barbell', aliases: ['rdl', 'đùi sau rdl', 'stiff leg'] },
  { id: 'leg_extension', canonicalName: 'Leg Extension', muscleGroup: 'legs', equipment: 'machine', aliases: ['đá đùi trước', 'máy đá đùi'] },
  { id: 'leg_curl', canonicalName: 'Seated / Lying Leg Curl', muscleGroup: 'legs', equipment: 'machine', aliases: ['móc đùi sau', 'leg curl', 'cuộn đùi sau'] },
  { id: 'bulgarian_split_squat', canonicalName: 'Bulgarian Split Squat', muscleGroup: 'legs', equipment: 'dumbbell', aliases: ['bss', 'bulgarian', 'squat 1 chân'] },
  { id: 'walking_lunge', canonicalName: 'Dumbbell Lunge', muscleGroup: 'legs', equipment: 'dumbbell', aliases: ['lunge', 'bước khuỵu chân'] },
  { id: 'hip_thrust', canonicalName: 'Barbell Hip Thrust', muscleGroup: 'legs', equipment: 'barbell', aliases: ['hip thrust', 'đẩy hông', 'mông'] },
  { id: 'calf_raise', canonicalName: 'Standing Calf Raise', muscleGroup: 'legs', equipment: 'machine', aliases: ['nhón bắp chân', 'bắp chân'] },

  // SHOULDERS
  { id: 'overhead_press', canonicalName: 'Overhead Barbell Press (OHP)', muscleGroup: 'shoulders', equipment: 'barbell', aliases: ['ohp', 'đẩy vai đòn', 'military press', 'shoulder press đòn'] },
  { id: 'db_shoulder_press', canonicalName: 'Seated Dumbbell Shoulder Press', muscleGroup: 'shoulders', equipment: 'dumbbell', aliases: ['db shoulder press', 'đẩy vai tạ đơn', 'đẩy vai db'] },
  { id: 'lateral_raise', canonicalName: 'Dumbbell Lateral Raise', muscleGroup: 'shoulders', equipment: 'dumbbell', aliases: ['lateral raise', 'bay vai', 'dang vai', 'nâng vai', 'nâng vai ngang'] },
  { id: 'cable_lateral_raise', canonicalName: 'Cable Lateral Raise', muscleGroup: 'shoulders', equipment: 'cable', aliases: ['bay vai cáp', 'nâng vai cáp'] },
  { id: 'rear_delt_fly', canonicalName: 'Rear Delt Fly', muscleGroup: 'shoulders', equipment: 'dumbbell', aliases: ['vai sau', 'reverse fly', 'bay vai sau'] },
  { id: 'shrug', canonicalName: 'Barbell / DB Shrug', muscleGroup: 'shoulders', equipment: 'dumbbell', aliases: ['shrugs', 'nhún vai', 'cầu vai'] },

  // ARMS
  { id: 'barbell_curl', canonicalName: 'Barbell Bicep Curl', muscleGroup: 'arms', equipment: 'barbell', aliases: ['bicep curl', 'cuốn tay trước đòn', 'curl đòn'] },
  { id: 'db_curl', canonicalName: 'Dumbbell Bicep Curl', muscleGroup: 'arms', equipment: 'dumbbell', aliases: ['db curl', 'cuốn tay trước', 'tạ đơn tay trước'] },
  { id: 'hammer_curl', canonicalName: 'Hammer Curl', muscleGroup: 'arms', equipment: 'dumbbell', aliases: ['búa', 'cuốn búa'] },
  { id: 'preacher_curl', canonicalName: 'Preacher Curl', muscleGroup: 'arms', equipment: 'machine', aliases: ['cuốn tay ghế scot'] },
  { id: 'tricep_pushdown', canonicalName: 'Cable Tricep Pushdown', muscleGroup: 'arms', equipment: 'cable', aliases: ['tricep rope', 'tricep pushdown', 'kéo tay sau', 'đẩy cáp tay sau', 'dây thừng tay sau'] },
  { id: 'overhead_tricep_ext', canonicalName: 'Overhead Tricep Extension', muscleGroup: 'arms', equipment: 'cable', aliases: ['tricep overhead', 'tay sau qua đầu'] },
  { id: 'skull_crusher', canonicalName: 'EZ-Bar Skull Crusher', muscleGroup: 'arms', equipment: 'barbell', aliases: ['skull crusher', 'nằm đẩy tay sau'] },

  // CORE
  { id: 'plank', canonicalName: 'Plank', muscleGroup: 'core', equipment: 'bodyweight', aliases: ['plank bụng'] },
  { id: 'hanging_leg_raise', canonicalName: 'Hanging Leg Raise', muscleGroup: 'core', equipment: 'bodyweight', aliases: ['nâng chân xà', 'leg raise', 'bụng xà'] },
  { id: 'cable_crunch', canonicalName: 'Cable Crunch', muscleGroup: 'core', equipment: 'cable', aliases: ['gập bụng cáp'] },
  { id: 'ab_wheel', canonicalName: 'Ab Wheel Rollout', muscleGroup: 'core', equipment: 'other', aliases: ['lăn bụng', 'con lăn'] },

  // CARDIO
  { id: 'treadmill_run', canonicalName: 'Chạy bộ / Treadmill', muscleGroup: 'cardio', equipment: 'other', aliases: ['run', 'running', 'chạy bộ', 'chạy máy'] },
  { id: 'swimming', canonicalName: 'Bơi lội', muscleGroup: 'cardio', equipment: 'other', aliases: ['swim', 'swimming', 'bơi', 'bơi tự do'] },
  { id: 'cycling', canonicalName: 'Đạp xe', muscleGroup: 'cardio', equipment: 'other', aliases: ['bike', 'cycling', 'đạp xe'] },
];

export const DEFAULT_WEEKLY_PLAN: WeeklyWorkoutPlan = {
  reminderTime: '17:30',
  schedule: {
    '1': { label: 'Push Day (Ngực · Vai · Tay sau)', type: 'strength', exerciseIds: ['barbell_bench_press', 'incline_dumbbell_press', 'db_shoulder_press', 'lateral_raise', 'tricep_pushdown'], targetNote: 'Ưu tiên tăng tạ nhẹ ở bài compound đầu buổi.' },
    '2': { label: 'Chạy bộ 5km Zone 2–3', type: 'run', exerciseIds: [], targetNote: 'Pace thoải mái, đồng bộ từ Garmin/Strava.' },
    '3': { label: 'Pull Day (Lưng · Vai sau · Tay trước)', type: 'strength', exerciseIds: ['pull_up', 'lat_pulldown', 'seated_cable_row', 'face_pull', 'hammer_curl'], targetNote: 'Siết bả vai rõ 1 giây mỗi rep.' },
    '4': { label: 'Bơi tự do 1000m', type: 'swim', exerciseIds: [], targetNote: 'Giữ nhịp thở đều, thả lỏng cổ tay.' },
    '5': { label: 'Legs Day (Chân · Bụng)', type: 'strength', exerciseIds: ['back_squat', 'romanian_deadlift', 'leg_press', 'leg_curl', 'hanging_leg_raise'], targetNote: 'Khởi động kỹ khớp hông & cổ chân.' },
    '6': { label: 'Cardio nhẹ / Thể thao', type: 'run', exerciseIds: [], targetNote: '30–40 phút vận động thư giãn.' },
    '0': { label: 'Nghỉ ngơi & Phục hồi', type: 'rest', exerciseIds: [], targetNote: 'Đi bộ nhẹ, giãn cơ & ngủ đủ.' },
  },
};

export const SPLIT_PRESETS: Array<{ name: string; plan: WeeklyWorkoutPlan }> = [
  { name: 'PPL + Chạy/Bơi', plan: DEFAULT_WEEKLY_PLAN },
  {
    name: 'Upper / Lower (4 buổi)',
    plan: {
      reminderTime: '17:30',
      schedule: {
        '1': { label: 'Upper A (Ngực + Lưng)', type: 'strength', exerciseIds: ['barbell_bench_press', 'barbell_row', 'incline_dumbbell_press', 'lat_pulldown', 'lateral_raise'] },
        '2': { label: 'Lower A (Squat focus)', type: 'strength', exerciseIds: ['back_squat', 'romanian_deadlift', 'leg_extension', 'calf_raise', 'plank'] },
        '3': { label: 'Chạy bộ nhẹ / Nghỉ', type: 'run', exerciseIds: [] },
        '4': { label: 'Upper B (Vai + Kéo)', type: 'strength', exerciseIds: ['overhead_press', 'pull_up', 'flat_dumbbell_press', 'seated_cable_row', 'tricep_pushdown', 'db_curl'] },
        '5': { label: 'Lower B (Hinge focus)', type: 'strength', exerciseIds: ['deadlift', 'bulgarian_split_squat', 'leg_press', 'leg_curl', 'hanging_leg_raise'] },
        '6': { label: 'Bơi / Cardio', type: 'swim', exerciseIds: [] },
        '0': { label: 'Nghỉ ngơi', type: 'rest', exerciseIds: [] },
      },
    },
  },
  {
    name: 'Full Body (3 buổi)',
    plan: {
      reminderTime: '18:00',
      schedule: {
        '1': { label: 'Full Body A', type: 'strength', exerciseIds: ['back_squat', 'barbell_bench_press', 'seated_cable_row', 'lateral_raise', 'plank'] },
        '2': { label: 'Chạy bộ / Nghỉ', type: 'run', exerciseIds: [] },
        '3': { label: 'Full Body B', type: 'strength', exerciseIds: ['deadlift', 'overhead_press', 'lat_pulldown', 'leg_press', 'hammer_curl'] },
        '4': { label: 'Bơi / Nghỉ', type: 'swim', exerciseIds: [] },
        '5': { label: 'Full Body C', type: 'strength', exerciseIds: ['incline_dumbbell_press', 'bulgarian_split_squat', 'dumbbell_row', 'tricep_pushdown', 'hanging_leg_raise'] },
        '6': { label: 'Nghỉ / Đi bộ', type: 'rest', exerciseIds: [] },
        '0': { label: 'Nghỉ ngơi', type: 'rest', exerciseIds: [] },
      },
    },
  },
];

function norm(s: string): string {
  return s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Tier-1 zero-cost exact/alias matcher against the user's Exercise Catalog. */
export function matchExerciseByAlias(
  rawName: string,
  catalog: ExerciseDef[]
): ExerciseDef | null {
  const needle = norm(rawName);
  if (!needle) return null;

  for (const ex of catalog) {
    if (norm(ex.id.replace(/_/g, ' ')) === needle) return ex;
    if (norm(ex.canonicalName) === needle) return ex;
    if (ex.aliases.some((a) => norm(a) === needle)) return ex;
  }
  // Safe substring check only if specific enough (>= 4 chars)
  if (needle.length >= 4) {
    for (const ex of catalog) {
      if (norm(ex.canonicalName).includes(needle)) return ex;
      if (ex.aliases.some((a) => a.length >= 4 && norm(a).includes(needle))) return ex;
    }
  }
  return null;
}

/** Suggest top N fuzzy matches from catalog when exact alias misses. */
export function suggestExercises(
  rawName: string,
  catalog: ExerciseDef[],
  limit = 3
): ExerciseDef[] {
  const tokens = norm(rawName).split(' ').filter((t) => t.length >= 2);
  if (tokens.length === 0) return catalog.slice(0, limit);

  const scored = catalog
    .map((ex) => {
      const hay = norm(`${ex.canonicalName} ${ex.aliases.join(' ')}`);
      let score = 0;
      for (const tok of tokens) {
        if (hay.includes(tok)) score += tok.length;
      }
      return { ex, score };
    })
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score);

  return scored.slice(0, limit).map((x) => x.ex);
}

/** Epley 1RM formula: weight * (1 + reps / 30). */
export function estimate1RM(weightKg: number, reps: number): number {
  if (!Number.isFinite(weightKg) || !Number.isFinite(reps) || weightKg <= 0 || reps <= 0) return 0;
  if (reps === 1) return Math.round(weightKg * 10) / 10;
  return Math.round(weightKg * (1 + reps / 30) * 10) / 10;
}

export function computeExerciseVolume(sets: Array<{ weightKg: number; reps: number }>): number {
  return Math.round(
    sets.reduce((s, st) => {
      const w = Number.isFinite(st.weightKg) ? Math.max(0, st.weightKg) : 0;
      const r = Number.isFinite(st.reps) ? Math.max(0, st.reps) : 0;
      return s + w * r;
    }, 0)
  );
}

export function estimateStrengthCalories(durationMin: number, totalVolumeKg: number): number {
  const safeDur = Number.isFinite(durationMin) && durationMin > 0 ? durationMin : 45;
  const safeVol = Number.isFinite(totalVolumeKg) && totalVolumeKg > 0 ? totalVolumeKg : 0;
  const durPart = Math.max(10, safeDur) * 5.2;
  const volPart = Math.min(220, safeVol * 0.025);
  return Math.round(durPart + volPart);
}

/** Check whether a catalog exercise id belongs to the cardio group. */
export function isCardioExerciseId(exerciseId: string, catalog: ExerciseDef[]): boolean {
  const def = catalog.find((c) => c.id === exerciseId);
  return def?.muscleGroup === 'cardio';
}

/** Check whether a logged/draft exercise should render cardio metrics instead of sets/reps. */
export function isCardioExercise(
  ex: Pick<StrengthExercise, 'exerciseId' | 'cardio'>,
  catalog: ExerciseDef[]
): boolean {
  return Boolean(ex.cardio) || isCardioExerciseId(ex.exerciseId, catalog);
}

/** Default empty cardio block when adding a cardio exercise to the journal. */
export function defaultCardioMetrics(seed?: CardioMetrics): CardioMetrics {
  return {
    durationMin: seed?.durationMin ?? 30,
    distanceKm: seed?.distanceKm,
    pace: seed?.pace ?? '',
    avgHr: seed?.avgHr,
    maxHr: seed?.maxHr,
    caloriesBurned: seed?.caloriesBurned,
    completed: false,
  };
}

/** Pace placeholder hint matched to the cardio modality. */
export function getCardioPaceHint(exerciseId: string): string {
  if (exerciseId === 'swimming') return '1:55 /100m';
  if (exerciseId === 'cycling') return '28.5 km/h';
  if (exerciseId === 'treadmill_run') return '5:25 /km';
  return 'Nhịp độ';
}

/**
 * Estimate calories burned for a single cardio exercise.
 * Uses user-entered `caloriesBurned` when provided; otherwise computes a realistic modality estimate.
 */
export function estimateCardioCalories(
  exerciseId: string,
  cardio?: CardioMetrics
): number {
  if (!cardio) return 0;
  if (cardio.caloriesBurned && Number.isFinite(cardio.caloriesBurned) && cardio.caloriesBurned > 0) {
    return Math.round(cardio.caloriesBurned);
  }
  const dur = Number.isFinite(cardio.durationMin) ? Math.max(0, cardio.durationMin ?? 0) : 0;
  const dist = Number.isFinite(cardio.distanceKm) ? Math.max(0, cardio.distanceKm ?? 0) : 0;
  if (dur <= 0 && dist <= 0) return 0;

  if (exerciseId === 'treadmill_run') {
    return Math.round(dist > 0 ? dist * 65 : dur * 10);
  }
  if (exerciseId === 'swimming') {
    return Math.round(dur > 0 ? dur * 9 : dist * 260);
  }
  if (exerciseId === 'cycling') {
    return Math.round(dur > 0 ? dur * 8 : dist * 25);
  }
  return Math.round(dur > 0 ? dur * 7.5 : dist * 50);
}

/** Sum calories burned for a mixed strength + cardio session cleanly. */
export function estimateSessionCalories(
  exercises: Array<Pick<StrengthExercise, 'exerciseId' | 'cardio'>>,
  catalog: ExerciseDef[],
  durationMin: number,
  totalVolumeKg: number
): number {
  let cardioCals = 0;
  let hasStrength = false;
  for (const ex of exercises) {
    if (isCardioExercise(ex, catalog)) {
      cardioCals += estimateCardioCalories(ex.exerciseId, ex.cardio);
    } else {
      hasStrength = true;
    }
  }
  if (!hasStrength) return cardioCals;
  return estimateStrengthCalories(durationMin, totalVolumeKg) + cardioCals;
}

/** Build a compact summary string for a cardio exercise card subtitle. */
export function formatCardioSummary(
  exerciseId: string,
  cardio?: CardioMetrics
): string {
  const parts: string[] = ['Cardio'];
  if (cardio?.durationMin && cardio.durationMin > 0) {
    parts.push(`${cardio.durationMin}p`);
  }
  if (cardio?.distanceKm && cardio.distanceKm > 0) {
    parts.push(`${Number(cardio.distanceKm.toFixed(2))} km`);
  }
  if (cardio?.pace && cardio.pace.trim()) {
    parts.push(cardio.pace.trim());
  }
  if (cardio?.avgHr && cardio.avgHr > 0) {
    parts.push(`${cardio.avgHr} bpm`);
  }
  const kcal = estimateCardioCalories(exerciseId, cardio);
  if (kcal > 0) parts.push(`+${kcal} kcal`);
  return parts.join(' · ');
}

/** Find the best previous 1RM and last session sets (or cardio metrics) for progressive overload hints. */
export function getExerciseHistory(
  exerciseId: string,
  sessions: StrengthSession[],
  excludeSessionId?: string
): {
  best1RM: number;
  lastSets: Array<{ weightKg: number; reps: number }>;
  lastCardio?: CardioMetrics;
  lastDate?: string;
} {
  let best1RM = 0;
  let lastSets: Array<{ weightKg: number; reps: number }> = [];
  let lastCardio: CardioMetrics | undefined;
  let lastDate: string | undefined;

  const sorted = [...sessions]
    .filter((s) => s.id !== excludeSessionId)
    .sort((a, b) => b.date.localeCompare(a.date));

  for (const s of sorted) {
    const found = s.exercises.find((e) => e.exerciseId === exerciseId);
    if (!found) continue;
    if (!lastDate) {
      lastDate = s.date;
      if (found.cardio) {
        lastCardio = { ...found.cardio, completed: false };
      } else {
        lastSets = found.sets.map((st) => ({ weightKg: st.weightKg, reps: st.reps }));
      }
    }
    if (!found.cardio) {
      for (const st of found.sets) {
        const rm = estimate1RM(st.weightKg, st.reps);
        if (rm > best1RM) best1RM = rm;
      }
    }
  }
  return { best1RM, lastSets, lastCardio, lastDate };
}

/** Merge default catalog with user-saved overrides & learned aliases. */
export function mergeExerciseCatalog(saved: ExerciseDef[]): ExerciseDef[] {
  const map = new Map<string, ExerciseDef>();
  for (const ex of DEFAULT_EXERCISES) {
    map.set(ex.id, { ...ex, aliases: [...ex.aliases] });
  }
  for (const ex of saved) {
    const base = map.get(ex.id);
    if (base) {
      const mergedAliases = Array.from(new Set([...base.aliases, ...(ex.aliases ?? [])]));
      map.set(ex.id, { ...base, ...ex, aliases: mergedAliases });
    } else {
      map.set(ex.id, ex);
    }
  }
  return Array.from(map.values());
}
