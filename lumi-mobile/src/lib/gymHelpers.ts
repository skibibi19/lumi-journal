import type { EquipmentType, ExerciseDef } from '../types';

export const OLYMPIC_PLATES = [25, 20, 15, 10, 5, 2.5, 1.25] as const;

export const PLATE_VISUAL: Record<number, { color: string; textColor: string; height: number }> = {
  25: { color: '#DC2626', textColor: '#FFFFFF', height: 66 },
  20: { color: '#2563EB', textColor: '#FFFFFF', height: 64 },
  15: { color: '#EAB308', textColor: '#111111', height: 56 },
  10: { color: '#16A34A', textColor: '#FFFFFF', height: 48 },
  5: { color: '#F8FAFC', textColor: '#0F172A', height: 40 },
  2.5: { color: '#334155', textColor: '#FFFFFF', height: 33 },
  1.25: { color: '#94A3B8', textColor: '#0F172A', height: 27 },
};

export interface PlateLoadout {
  targetKg: number;
  barKg: number;
  achievableKg: number;
  perSideKg: number;
  platesPerSide: number[];
  remainderPerSideKg: number;
  isBarOnly: boolean;
  belowBar: boolean;
}

/** Round any weight cleanly to nearest increment (default 2.5kg). */
export function roundToStep(weightKg: number, step = 2.5): number {
  if (!Number.isFinite(weightKg) || weightKg <= 0) return 0;
  const s = step > 0 ? step : 2.5;
  return Math.round(weightKg / s) * s;
}

/** Calculate exact Olympic plate stack per side of a barbell. */
export function calcPlatesPerSide(targetKg: number, barKg = 20): PlateLoadout {
  const safeBar = Number.isFinite(barKg) && barKg >= 0 ? barKg : 20;
  const safeTarget = Number.isFinite(targetKg) && targetKg > 0 ? targetKg : 0;

  if (safeTarget <= 0 || safeTarget < safeBar) {
    return {
      targetKg: safeTarget,
      barKg: safeBar,
      achievableKg: safeTarget > 0 ? safeBar : 0,
      perSideKg: 0,
      platesPerSide: [],
      remainderPerSideKg: 0,
      isBarOnly: false,
      belowBar: safeTarget > 0 && safeTarget < safeBar,
    };
  }

  if (Math.abs(safeTarget - safeBar) < 0.01) {
    return {
      targetKg: safeTarget,
      barKg: safeBar,
      achievableKg: safeBar,
      perSideKg: 0,
      platesPerSide: [],
      remainderPerSideKg: 0,
      isBarOnly: true,
      belowBar: false,
    };
  }

  let rem = (safeTarget - safeBar) / 2;
  const plates: number[] = [];
  for (const p of OLYMPIC_PLATES) {
    while (rem + 1e-6 >= p && plates.length < 12) {
      plates.push(p);
      rem = Number((rem - p).toFixed(4));
    }
  }
  const loadedSide = plates.reduce((s, x) => s + x, 0);
  return {
    targetKg: safeTarget,
    barKg: safeBar,
    achievableKg: Number((safeBar + loadedSide * 2).toFixed(2)),
    perSideKg: Number(((safeTarget - safeBar) / 2).toFixed(2)),
    platesPerSide: plates,
    remainderPerSideKg: Number(Math.max(0, rem).toFixed(2)),
    isBarOnly: false,
    belowBar: false,
  };
}

export interface WarmupSetSpec {
  weightKg: number;
  reps: number;
  pctLabel: string;
}

/**
 * Generate physiological 3-step (or 2-step for lighter loads) warm-up ramp
 * that primes CNS without accumulating fatigue prior to working sets.
 */
export function generateWarmupSets(workingKg: number, barKg = 20): WarmupSetSpec[] {
  const w = Number.isFinite(workingKg) ? workingKg : 0;
  const bar = Number.isFinite(barKg) && barKg >= 0 ? barKg : 20;
  if (w <= bar + 5) {
    if (w <= 10) return [];
    return [{ weightKg: roundToStep(w * 0.5, 2), reps: 8, pctLabel: '50%' }];
  }

  const candidates: Array<{ pct: number; reps: number; label: string }> =
    w >= 60
      ? [
          { pct: 0, reps: 10, label: 'Đòn' },
          { pct: 0.55, reps: 6, label: '55%' },
          { pct: 0.78, reps: 3, label: '78%' },
          { pct: 0.9, reps: 1, label: '90%' },
        ]
      : [
          { pct: 0, reps: 10, label: 'Đòn' },
          { pct: 0.65, reps: 5, label: '65%' },
          { pct: 0.85, reps: 2, label: '85%' },
        ];

  const out: WarmupSetSpec[] = [];
  let lastW = -1;
  for (const c of candidates) {
    const raw = c.pct === 0 ? bar : Math.max(bar, roundToStep(w * c.pct, 2.5));
    if (raw >= w || raw <= lastW) continue;
    lastW = raw;
    out.push({ weightKg: raw, reps: c.reps, pctLabel: c.label });
  }
  return out;
}

export interface OverloadSuggestion {
  weightKg: number;
  reps: number;
  headline: string;
}

/**
 * Double-progression overload suggestion from last session's top set:
 * - If last reps >= 10 -> bump load (+2.5kg barbell/machine/cable, +2kg dumbbell) and aim for 8 reps.
 * - If last reps < 10 -> keep load and aim for +1 rep.
 */
export function suggestProgressiveOverload(
  lastSets: Array<{ weightKg: number; reps: number }>,
  equipment: EquipmentType = 'barbell'
): OverloadSuggestion | null {
  if (!Array.isArray(lastSets) || lastSets.length === 0) return null;
  const valid = lastSets.filter(
    (s) => Number.isFinite(s.weightKg) && Number.isFinite(s.reps) && s.reps > 0
  );
  if (valid.length === 0) return null;

  const top = valid.reduce((best, cur) =>
    cur.weightKg > best.weightKg || (cur.weightKg === best.weightKg && cur.reps > best.reps)
      ? cur
      : best
  );

  if (top.weightKg <= 0) {
    const nextReps = Math.min(30, top.reps + 1);
    return {
      weightKg: 0,
      reps: nextReps,
      headline: `Gợi ý hôm nay: Bodyweight × ${nextReps} reps`,
    };
  }

  const increment = equipment === 'dumbbell' ? 2 : 2.5;
  if (top.reps >= 10) {
    const nextW = Number((top.weightKg + increment).toFixed(2));
    const nextR = Math.max(6, top.reps - 2);
    return {
      weightKg: nextW,
      reps: nextR,
      headline: `Tăng tạ 1 chạm → ${nextW}kg × ${nextR}`,
    };
  }

  const nextR = top.reps + 1;
  return {
    weightKg: top.weightKg,
    reps: nextR,
    headline: `Tăng rep 1 chạm → ${top.weightKg}kg × ${nextR}`,
  };
}

const HEAVY_COMPOUND_IDS = new Set([
  'barbell_bench_press',
  'incline_barbell_press',
  'back_squat',
  'front_squat',
  'deadlift',
  'romanian_deadlift',
  'overhead_press',
  'barbell_row',
  't_bar_row',
  'hip_thrust',
  'leg_press',
  'pull_up',
  'chin_up',
]);

/**
 * Smart physiological rest duration (in seconds):
 * - Heavy compounds: 150s
 * - Secondary compounds (dumbbell/machine press, row, pulldown, lunge, dip): 95s
 * - Isolation / Arms / Core: 65s
 * - High effort RPE >= 8.5 -> +30s; light warm-up RPE <= 6.5 -> -20s.
 */
export function computeSmartRestSeconds(
  def?: ExerciseDef,
  rpe?: number
): number {
  let base = 75;
  if (def) {
    if (HEAVY_COMPOUND_IDS.has(def.id)) {
      base = 150;
    } else if (
      def.muscleGroup === 'arms' ||
      def.muscleGroup === 'core' ||
      def.id.includes('fly') ||
      def.id.includes('raise') ||
      def.id.includes('extension') ||
      def.id.includes('curl')
    ) {
      base = 65;
    } else {
      base = 95;
    }
  }
  if (typeof rpe === 'number' && Number.isFinite(rpe)) {
    if (rpe >= 9) base += 40;
    else if (rpe >= 8.5) base += 25;
    else if (rpe > 0 && rpe <= 6.5) base -= 20;
  }
  return Math.max(30, Math.min(300, Math.round(base / 5) * 5));
}
