import type { ActivityLevel, Biometrics, GoalType, MacroSplit, UserSettings } from '../types';

/**
 * TDEE Calculator synthesized from 5 reputable sources:
 * - tdeecalculator.net (Mifflin-St Jeor default + body fat cross-reference)
 * - calculator.net/tdee-calculator.html (activity multipliers)
 * - calzen.ai (BMR / NEAT / EAT / TEF breakdown)
 * - builtwithscience.com (lean bulk / cut adjustments with body fat %)
 * - macrofactorapp.com (adaptive target guidance)
 */

export const ACTIVITY_META: Record<
  ActivityLevel,
  { label: string; desc: string; factor: number }
> = {
  sedentary: { label: 'Ít vận động', desc: 'Văn phòng, ít tập', factor: 1.2 },
  light: { label: 'Nhẹ', desc: 'Tập 1–3 buổi/tuần', factor: 1.375 },
  moderate: { label: 'Trung bình', desc: 'Tập 3–5 buổi/tuần', factor: 1.55 },
  very: { label: 'Cao', desc: 'Tập 6–7 buổi/tuần', factor: 1.725 },
  extra: { label: 'Vận động viên', desc: '2 buổi/ngày hoặc nặng', factor: 1.9 },
};

export const GOAL_META: Record<GoalType, { label: string; delta: number; tag: string }> = {
  cut: { label: 'Giảm mỡ', delta: -450, tag: '-450 kcal' },
  maintain: { label: 'Giữ cân', delta: 0, tag: '±0 kcal' },
  bulk: { label: 'Tăng cơ', delta: 250, tag: '+250 kcal' },
};

export const DEFAULT_BIOMETRICS: Biometrics = {
  sex: 'male',
  age: 26,
  heightCm: 173,
  weightKg: 68,
  activityLevel: 'moderate',
  goal: 'maintain',
  dailyStepsGoal: 8000,
};

export interface TDEEResult {
  bmr: number;
  tdee: number;
  targetCalories: number;
  formulaUsed: 'Katch-McArdle' | 'Mifflin-St Jeor';
  formulaNote: string;
  lbmKg?: number;
  breakdown: {
    bmr: number;
    neatEat: number;
    tef: number;
  };
}

export function calculateTDEE(bio: Biometrics): TDEEResult {
  const weight = Math.max(30, bio.weightKg || 68);
  const height = Math.max(120, bio.heightCm || 170);
  const age = Math.max(12, Math.min(100, bio.age || 25));
  const bf = bio.bodyFatPct;
  const hasValidBf = typeof bf === 'number' && !Number.isNaN(bf) && bf >= 4 && bf <= 60;

  let bmr: number;
  let formulaUsed: TDEEResult['formulaUsed'];
  let formulaNote: string;
  let lbmKg: number | undefined;

  if (hasValidBf) {
    lbmKg = weight * (1 - bf / 100);
    bmr = 370 + 21.6 * lbmKg;
    formulaUsed = 'Katch-McArdle';
    formulaNote = `Dùng % mỡ cơ thể (${bf}%) · LBM ${lbmKg.toFixed(1)} kg.`;
  } else {
    bmr =
      bio.sex === 'male'
        ? 10 * weight + 6.25 * height - 5 * age + 5
        : 10 * weight + 6.25 * height - 5 * age - 161;
    formulaUsed = 'Mifflin-St Jeor';
    formulaNote = 'Chuẩn chính xác nhất khi chưa nhập % mỡ cơ thể.';
  }

  const factor = ACTIVITY_META[bio.activityLevel]?.factor ?? 1.55;
  const rawTdee = bmr * factor;
  const tef = Math.round(rawTdee * 0.1);
  const neatEat = Math.max(0, Math.round(rawTdee - bmr - tef));
  const tdee = Math.round(rawTdee);
  const delta = GOAL_META[bio.goal]?.delta ?? 0;
  const minSafe = bio.sex === 'male' ? 1400 : 1200;
  const targetCalories = Math.max(minSafe, Math.round((tdee + delta) / 10) * 10);

  return {
    bmr: Math.round(bmr),
    tdee,
    targetCalories,
    formulaUsed,
    formulaNote,
    lbmKg: lbmKg ? Number(lbmKg.toFixed(1)) : undefined,
    breakdown: {
      bmr: Math.round(bmr),
      neatEat,
      tef,
    },
  };
}

/** Resolve active P / C / F percentage split from settings or saved grams. */
export function resolveMacroSplit(settings: UserSettings): MacroSplit {
  const s = settings.macroSplit;
  if (s && s.proteinPct + s.carbsPct + s.fatPct > 0) {
    const sum = s.proteinPct + s.carbsPct + s.fatPct;
    return {
      proteinPct: Math.round((s.proteinPct / sum) * 100),
      carbsPct: Math.round((s.carbsPct / sum) * 100),
      fatPct: Math.max(0, 100 - Math.round((s.proteinPct / sum) * 100) - Math.round((s.carbsPct / sum) * 100)),
    };
  }
  const pKcal = Math.max(0, settings.proteinGoal) * 4;
  const cKcal = Math.max(0, settings.carbsGoal) * 4;
  const fKcal = Math.max(0, settings.fatGoal) * 9;
  const total = pKcal + cKcal + fKcal;
  if (total <= 0) {
    return { proteinPct: 30, carbsPct: 45, fatPct: 25 };
  }
  const pPct = Math.round((pKcal / total) * 100);
  const cPct = Math.round((cKcal / total) * 100);
  return {
    proteinPct: pPct,
    carbsPct: cPct,
    fatPct: Math.max(0, 100 - pPct - cPct),
  };
}

export interface DailyTargets {
  baseCalories: number;
  burnedCalories: number;
  effectiveCalories: number;
  proteinGoal: number;
  carbsGoal: number;
  fatGoal: number;
  split: MacroSplit;
}

/**
 * Compute daily calories & macro targets adjusted for logged workout burn:
 * effectiveCalories = baseGoal + burnedCalories
 * P / C / F grams scale proportionally using the user's configured % split!
 */
export function computeDailyTargets(
  settings: UserSettings,
  burnedCalories: number
): DailyTargets {
  const baseCalories = Math.max(800, Math.round(settings.dailyCalorieGoal || 2000));
  const safeBurn = Math.max(0, Math.round(burnedCalories || 0));
  const effectiveCalories = baseCalories + safeBurn;
  const split = resolveMacroSplit(settings);

  return {
    baseCalories,
    burnedCalories: safeBurn,
    effectiveCalories,
    proteinGoal: Math.round((effectiveCalories * (split.proteinPct / 100)) / 4),
    carbsGoal: Math.round((effectiveCalories * (split.carbsPct / 100)) / 4),
    fatGoal: Math.round((effectiveCalories * (split.fatPct / 100)) / 9),
    split,
  };
}
