import type {
  ActivityLevel,
  Biometrics,
  DailyWeightMap,
  GoalType,
  LogEntry,
  MacroSplit,
  UserSettings,
} from '../types';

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
  const rawWeight = Number(bio.weightKg);
  const rawHeight = Number(bio.heightCm);
  const rawAge = Number(bio.age);
  const weight = Math.max(30, Math.min(300, Number.isFinite(rawWeight) && rawWeight > 0 ? rawWeight : 68));
  const height = Math.max(120, Math.min(250, Number.isFinite(rawHeight) && rawHeight > 0 ? rawHeight : 170));
  const age = Math.max(12, Math.min(100, Number.isFinite(rawAge) && rawAge > 0 ? rawAge : 25));
  const bf = bio.bodyFatPct;
  const hasValidBf = typeof bf === 'number' && Number.isFinite(bf) && bf >= 4 && bf <= 60;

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
  if (s) {
    const rawP = Number(s.proteinPct);
    const rawC = Number(s.carbsPct);
    const rawF = Number(s.fatPct);
    const pVal = Number.isFinite(rawP) ? Math.max(0, rawP) : 0;
    const cVal = Number.isFinite(rawC) ? Math.max(0, rawC) : 0;
    const fVal = Number.isFinite(rawF) ? Math.max(0, rawF) : 0;
    const sum = pVal + cVal + fVal;
    if (sum > 0) {
      const pPct = Math.round((pVal / sum) * 100);
      const cPct = Math.round((cVal / sum) * 100);
      if (pPct + cPct > 100) {
        const clampedC = Math.max(0, 100 - pPct);
        return { proteinPct: pPct, carbsPct: clampedC, fatPct: 0 };
      }
      return {
        proteinPct: pPct,
        carbsPct: cPct,
        fatPct: Math.max(0, 100 - pPct - cPct),
      };
    }
  }
  const pKcal = Number.isFinite(settings.proteinGoal) ? Math.max(0, settings.proteinGoal) * 4 : 0;
  const cKcal = Number.isFinite(settings.carbsGoal) ? Math.max(0, settings.carbsGoal) * 4 : 0;
  const fKcal = Number.isFinite(settings.fatGoal) ? Math.max(0, settings.fatGoal) * 9 : 0;
  const total = pKcal + cKcal + fKcal;
  if (total <= 0) {
    return { proteinPct: 30, carbsPct: 45, fatPct: 25 };
  }
  const pPct = Math.round((pKcal / total) * 100);
  const cPct = Math.min(Math.max(0, 100 - pPct), Math.round((cKcal / total) * 100));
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
  const rawBase = Number(settings.dailyCalorieGoal);
  const baseCalories = Math.max(800, Math.min(10000, Number.isFinite(rawBase) && rawBase > 0 ? Math.round(rawBase) : 2000));
  const rawBurn = Number(burnedCalories);
  const safeBurn = Number.isFinite(rawBurn) && rawBurn > 0 ? Math.min(6000, Math.round(rawBurn)) : 0;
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

export interface AdaptiveTDEEResult {
  ready: boolean;
  tdee: number;
  weightDays: number;
  mealDays: number;
  avgIntake: number;
  weeklyDeltaKg: number;
  confidence: 'low' | 'medium' | 'high';
  note: string;
}

/**
 * MacroFactor-inspired Adaptive TDEE:
 * Requires >= 7 logged morning weights AND >= 7 days with calorie entries.
 * Smooths daily noise via linear regression slope over the latest 28 days of weight:
 *   Adaptive TDEE ≈ AvgDailyIntake − (weightSlopeKgPerDay × 7700 kcal/kg)
 */
export function computeAdaptiveTDEE(
  weights: DailyWeightMap,
  entries: LogEntry[],
  fallbackTDEE: number
): AdaptiveTDEEResult {
  const safeFallback = Number.isFinite(fallbackTDEE) && fallbackTDEE > 0 ? Math.round(fallbackTDEE) : 2000;
  const sortedDates = Object.keys(weights)
    .filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d) && Number.isFinite(weights[d]) && weights[d] > 20 && weights[d] < 300)
    .sort()
    .slice(-28);

  const mealsByDate = new Map<string, number>();
  for (const e of entries) {
    if (e.type !== 'meal' || !/^\d{4}-\d{2}-\d{2}$/.test(e.date)) continue;
    const cal = Number(e.calories ?? 0);
    if (!Number.isFinite(cal) || cal <= 0) continue;
    mealsByDate.set(e.date, (mealsByDate.get(e.date) ?? 0) + cal);
  }

  const startDate = sortedDates[0];
  const endDate = sortedDates[sortedDates.length - 1];
  const windowMeals = Array.from(mealsByDate.entries()).filter(
    ([d, kcal]) => kcal > 0 && (!startDate || d >= startDate) && (!endDate || d <= endDate)
  );

  if (sortedDates.length < 7 || windowMeals.length < 7) {
    return {
      ready: false,
      tdee: safeFallback,
      weightDays: sortedDates.length,
      mealDays: windowMeals.length,
      avgIntake:
        windowMeals.length > 0
          ? Math.round(windowMeals.reduce((s, [, k]) => s + k, 0) / windowMeals.length)
          : 0,
      weeklyDeltaKg: 0,
      confidence: 'low',
      note: `Cần tối thiểu 7 ngày cân sáng (${sortedDates.length}/7) và 7 ngày log ăn (${windowMeals.length}/7) để tính TDEE thực tế.`,
    };
  }

  const t0 = new Date(`${sortedDates[0]}T00:00:00Z`).getTime();
  const points = sortedDates.map((d) => ({
    x: (new Date(`${d}T00:00:00Z`).getTime() - t0) / 86_400_000,
    y: weights[d],
  }));

  const n = points.length;
  const meanX = points.reduce((s, p) => s + p.x, 0) / n;
  const meanY = points.reduce((s, p) => s + p.y, 0) / n;
  let num = 0;
  let den = 0;
  for (const p of points) {
    num += (p.x - meanX) * (p.y - meanY);
    den += (p.x - meanX) * (p.x - meanX);
  }
  const slopeKgPerDay = den > 0 ? num / den : 0;
  // Clamp extreme water-weight fluctuations to ±0.35 kg/day so estimate stays realistic
  const clampedSlope = Math.max(-0.35, Math.min(0.35, slopeKgPerDay));
  const avgIntake = windowMeals.reduce((s, [, k]) => s + k, 0) / windowMeals.length;

  const rawAdaptive = Math.round((avgIntake - clampedSlope * 7700) / 10) * 10;
  const safeAdaptive = Math.max(1200, Math.min(4800, rawAdaptive));
  const weeklyDeltaKg = Math.round(clampedSlope * 7 * 100) / 100;
  const spanDays = points[n - 1].x - points[0].x;
  const confidence: AdaptiveTDEEResult['confidence'] =
    n >= 14 && spanDays >= 13 ? 'high' : n >= 10 ? 'medium' : 'low';

  return {
    ready: true,
    tdee: safeAdaptive,
    weightDays: n,
    mealDays: windowMeals.length,
    avgIntake: Math.round(avgIntake),
    weeklyDeltaKg,
    confidence,
    note: `TB nạp ${Math.round(avgIntake).toLocaleString('vi-VN')} kcal/ngày · xu hướng ${weeklyDeltaKg >= 0 ? '+' : ''}${weeklyDeltaKg.toFixed(2)} kg/tuần (${n} mẫu cân).`,
  };
}
