import type {
  DailyHydrationMap,
  DailyStepsMap,
  DailyWeightMap,
  DiaryEntry,
  LogEntry,
  MoodType,
  StrengthSession,
  UserSettings,
} from '../types';
import { isValidDateKey, shiftDateKey } from './dateUtils';
import { computeDailyHydrationSummary } from './hydrationEngine';
import { computeDailyTargets } from './tdee';

export interface PersonalCorrelationInsight {
  id: string;
  category: 'strength' | 'mood' | 'nutrition' | 'weight';
  badge: string;
  deltaBadge: string;
  title: string;
  explanation: string;
  sampleCount: number; // total days evaluated (>= 5)
  positiveGroupCount: number;
  comparisonGroupCount: number;
  impactScore: number;
  /** Clickable dates (YYYY-MM-DD) opening DayOverviewModal as direct proof */
  evidenceDates: string[];
}

export interface CorrelationTrackerProgress {
  id: string;
  label: string;
  currentSamples: number;
  requiredSamples: number;
}

export interface PersonalCorrelationReport {
  insights: PersonalCorrelationInsight[];
  totalTrackedDays: number;
  trackers: CorrelationTrackerProgress[];
}

const MOOD_SCORES: Record<MoodType, number> = {
  happy: 5.0,
  grateful: 4.6,
  focused: 4.3,
  calm: 4.1,
  tired: 2.3,
};

interface DaySnapshot {
  date: string;
  mealCount: number;
  caloriesIn: number;
  protein: number;
  proteinGoal: number;
  effectiveGoal: number;
  onTarget: boolean;
  firstMealHour: number | null;
  lateMealKcal: number; // meals logged >= 21:00
  hasWorkout: boolean;
  burned: number;
  strengthVolume: number;
  prCount: number;
  mood?: MoodType;
  moodScore: number | null;
  steps: number;
  weightKg: number | null;
  waterMl: number;
  waterRatio: number;
}

function getHourLocal(iso?: string): number | null {
  if (!iso || typeof iso !== 'string') return null;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  return d.getHours() + d.getMinutes() / 60;
}

const avg = (nums: number[]): number =>
  nums.length === 0 ? 0 : nums.reduce((a, b) => a + b, 0) / nums.length;

export function discoverPersonalCorrelations(params: {
  entries: LogEntry[];
  diaries: DiaryEntry[];
  strengthSessions: StrengthSession[];
  stepsMap: DailyStepsMap;
  weightsMap: DailyWeightMap;
  hydrationMap?: DailyHydrationMap;
  settings: UserSettings;
  todayKey: string;
  lookbackDays?: number;
}): PersonalCorrelationReport {
  const entries = Array.isArray(params.entries) ? params.entries : [];
  const diaries = Array.isArray(params.diaries) ? params.diaries : [];
  const sessions = Array.isArray(params.strengthSessions) ? params.strengthSessions : [];
  const stepsMap = params.stepsMap && typeof params.stepsMap === 'object' ? params.stepsMap : {};
  const weightsMap =
    params.weightsMap && typeof params.weightsMap === 'object' ? params.weightsMap : {};
  const settings = params.settings;
  const todayKey = isValidDateKey(params.todayKey) ? params.todayKey : '2026-12-31';
  const lookback = Math.max(14, Math.min(90, params.lookbackDays ?? 60));

  const startKey = shiftDateKey(todayKey, -(lookback - 1));
  const snapMap = new Map<string, DaySnapshot>();

  for (let i = 0; i < lookback; i++) {
    const dKey = shiftDateKey(startKey, i);
    const dayEntries = entries.filter((e) => e && e.date === dKey);
    const meals = dayEntries.filter((e) => e.type === 'meal');
    const workouts = dayEntries.filter((e) => e.type === 'workout');
    const daySessions = sessions.filter((s) => s && s.date === dKey);
    const diary = diaries.find((d) => d && d.date === dKey);

    const caloriesIn = meals.reduce((s, m) => s + Math.max(0, Number(m.calories) || 0), 0);
    const protein = meals.reduce((s, m) => s + Math.max(0, Number(m.macros?.protein) || 0), 0);
    const burned = workouts.reduce(
      (s, w) => s + Math.max(0, Number(w.workout?.caloriesBurned ?? w.calories) || 0),
      0
    );
    const targets = computeDailyTargets(settings, burned);

    let firstMealHour: number | null = null;
    let lateMealKcal = 0;
    for (const m of meals) {
      const hr = getHourLocal(m.createdAt);
      if (hr !== null) {
        if (firstMealHour === null || hr < firstMealHour) firstMealHour = hr;
        if (hr >= 20.75) lateMealKcal += Math.max(0, Number(m.calories) || 0);
      }
    }

    const strengthVolume = daySessions.reduce(
      (s, ss) => s + Math.max(0, Number(ss.totalVolume) || 0),
      0
    );
    const prCount = daySessions.reduce(
      (s, ss) =>
        s +
        (Array.isArray(ss.exercises) ? ss.exercises : []).reduce(
          (es, ex) =>
            es +
            (Array.isArray(ex.sets) ? ex.sets.filter((st) => st?.isPR).length : 0),
          0
        ),
      0
    );

    const steps = Math.max(0, Number(stepsMap[dKey]) || 0);
    const rawW = Number(weightsMap[dKey]);
    const weightKg = Number.isFinite(rawW) && rawW > 20 && rawW < 300 ? rawW : null;
    const mood = diary?.mood;
    const moodScore = mood && MOOD_SCORES[mood] ? MOOD_SCORES[mood] : null;
    const hydro = computeDailyHydrationSummary({
      date: dKey,
      hydrationMap: params.hydrationMap,
      entries,
      strengthSessions: sessions,
      settings,
    });
    const onTarget =
      meals.length > 0 &&
      caloriesIn >= targets.effectiveCalories * 0.8 &&
      caloriesIn <= targets.effectiveCalories * 1.15;

    snapMap.set(dKey, {
      date: dKey,
      mealCount: meals.length,
      caloriesIn,
      protein,
      proteinGoal: Math.max(40, targets.proteinGoal),
      effectiveGoal: Math.max(1000, targets.effectiveCalories),
      onTarget,
      firstMealHour,
      lateMealKcal,
      hasWorkout: workouts.length > 0 || daySessions.length > 0,
      burned,
      strengthVolume,
      prCount,
      mood,
      moodScore,
      steps,
      weightKg,
      waterMl: hydro.totalMl,
      waterRatio: hydro.ratio,
    });
  }

  const days = Array.from(snapMap.values());
  const trackedDays = days.filter(
    (d) => d.mealCount > 0 || d.hasWorkout || d.moodScore !== null || d.steps > 0 || d.weightKg !== null
  );

  const candidates: PersonalCorrelationInsight[] = [];

  // RULE 1: Previous-day Protein (>=85% goal) -> Next-day Strength Volume
  const strengthWithPrevMeal: Array<{ today: DaySnapshot; prevHighProtein: boolean }> = [];
  for (let i = 1; i < days.length; i++) {
    const prev = days[i - 1];
    const cur = days[i];
    if (cur.strengthVolume > 0 && prev.mealCount > 0) {
      strengthWithPrevMeal.push({
        today: cur,
        prevHighProtein: prev.protein >= prev.proteinGoal * 0.85,
      });
    }
  }
  const hiProtGym = strengthWithPrevMeal.filter((x) => x.prevHighProtein);
  const loProtGym = strengthWithPrevMeal.filter((x) => !x.prevHighProtein);
  if (
    strengthWithPrevMeal.length >= 5 &&
    hiProtGym.length >= 2 &&
    loProtGym.length >= 2
  ) {
    const avgHi = avg(hiProtGym.map((x) => x.today.strengthVolume));
    const avgLo = Math.max(1, avg(loProtGym.map((x) => x.today.strengthVolume)));
    const pct = Math.round(((avgHi - avgLo) / avgLo) * 100);
    if (Math.abs(pct) >= 8) {
      candidates.push({
        id: 'protein_to_volume',
        category: 'strength',
        badge: 'ĐẠM → SỨC TẠ',
        deltaBadge: `${pct > 0 ? '+' : ''}${pct}% VOL`,
        title:
          pct > 0
            ? `Ăn đủ ≥85% Đạm hôm trước giúp Volume tạ hôm sau tăng +${pct}%`
            : `Thiếu Đạm hôm trước đi kèm thay đổi ${pct}% Volume buổi tập kế tiếp`,
        explanation: `Trung bình ${Math.round(avgHi).toLocaleString('vi-VN')} kg (sau ngày đủ đạm) so với ${Math.round(avgLo).toLocaleString('vi-VN')} kg trên ${strengthWithPrevMeal.length} buổi tập có dữ liệu.`,
        sampleCount: strengthWithPrevMeal.length,
        positiveGroupCount: hiProtGym.length,
        comparisonGroupCount: loProtGym.length,
        impactScore: Math.abs(pct) * Math.min(2, strengthWithPrevMeal.length / 5),
        evidenceDates: hiProtGym
          .slice(-4)
          .map((x) => x.today.date)
          .reverse(),
      });
    }
  }

  // RULE 2: Active / Workout Days -> Diary Mood Score
  const moodDays = days.filter((d) => d.moodScore !== null);
  const stepsGoal = Math.max(3000, settings.biometrics?.dailyStepsGoal ?? 8000);
  const activeMoodDays = moodDays.filter(
    (d) => d.hasWorkout || d.steps >= stepsGoal * 0.75
  );
  const quietMoodDays = moodDays.filter(
    (d) => !d.hasWorkout && d.steps < stepsGoal * 0.75
  );
  if (moodDays.length >= 5 && activeMoodDays.length >= 2 && quietMoodDays.length >= 2) {
    const hiMood = avg(activeMoodDays.map((d) => d.moodScore!));
    const loMood = Math.max(1, avg(quietMoodDays.map((d) => d.moodScore!)));
    const pct = Math.round(((hiMood - loMood) / loMood) * 100);
    if (Math.abs(pct) >= 8) {
      candidates.push({
        id: 'activity_to_mood',
        category: 'mood',
        badge: 'VẬN ĐỘNG → TÂM TRẠNG',
        deltaBadge: `${pct > 0 ? '+' : ''}${pct}% MOOD`,
        title:
          pct > 0
            ? `Ngày có tập luyện hoặc đạt bước chân giúp tâm trạng tích cực hơn +${pct}%`
            : `Tâm trạng ngày vận động chênh ${pct}% so với ngày nghỉ tĩnh`,
        explanation: `Điểm năng lượng tinh thần đạt ${hiMood.toFixed(1)}/5 trong ${activeMoodDays.length} ngày vận động so với ${loMood.toFixed(1)}/5 ở ${quietMoodDays.length} ngày ít vận động.`,
        sampleCount: moodDays.length,
        positiveGroupCount: activeMoodDays.length,
        comparisonGroupCount: quietMoodDays.length,
        impactScore: Math.abs(pct) * 1.25,
        evidenceDates: activeMoodDays
          .slice(-4)
          .map((d) => d.date)
          .reverse(),
      });
    }
  }

  // RULE 3: Early First Meal Log (<10:30) -> Daily Calorie Target Adherence
  const mealLoggedDays = days.filter(
    (d) => d.mealCount > 0 && d.caloriesIn >= 400 && d.firstMealHour !== null
  );
  const earlyLogDays = mealLoggedDays.filter((d) => d.firstMealHour! <= 10.5);
  const lateLogDays = mealLoggedDays.filter((d) => d.firstMealHour! > 10.5);
  if (
    mealLoggedDays.length >= 5 &&
    earlyLogDays.length >= 2 &&
    lateLogDays.length >= 2
  ) {
    const earlyHitRate = Math.round(
      (earlyLogDays.filter((d) => d.onTarget).length / earlyLogDays.length) * 100
    );
    const lateHitRate = Math.round(
      (lateLogDays.filter((d) => d.onTarget).length / lateLogDays.length) * 100
    );
    const diff = earlyHitRate - lateHitRate;
    if (Math.abs(diff) >= 12) {
      candidates.push({
        id: 'early_log_adherence',
        category: 'nutrition',
        badge: 'NHỊP GHI SỚM → KỶ LUẬT',
        deltaBadge: `${diff > 0 ? '+' : ''}${diff}% CHUẨN`,
        title:
          diff > 0
            ? `Ghi bữa sáng trước 10:30 giúp tỷ lệ bám sát Calo cả ngày cao hơn +${diff}%`
            : `Ghi bữa đầu sau 10:30 có tỷ lệ bám mục tiêu Calo cao hơn +${Math.abs(diff)}%`,
        explanation: `Đạt mục tiêu calo ${earlyHitRate}% số ngày ghi sớm (n=${earlyLogDays.length}) so với ${lateHitRate}% những ngày bắt đầu ghi muộn (n=${lateLogDays.length}).`,
        sampleCount: mealLoggedDays.length,
        positiveGroupCount: earlyLogDays.length,
        comparisonGroupCount: lateLogDays.length,
        impactScore: Math.abs(diff) * 1.1,
        evidenceDates: (diff > 0 ? earlyLogDays : lateLogDays)
          .filter((d) => d.onTarget)
          .slice(-4)
          .map((d) => d.date)
          .reverse(),
      });
    }
  }

  // RULE 4: Late-Night Eating (>=21:00, >=350 kcal) -> Next-Morning Scale Water Fluctuation
  const weightPairs: Array<{ date: string; deltaKg: number; hadLateMeal: boolean }> = [];
  for (let i = 1; i < days.length; i++) {
    const prev = days[i - 1];
    const cur = days[i];
    if (prev.weightKg !== null && cur.weightKg !== null && prev.mealCount > 0) {
      weightPairs.push({
        date: cur.date,
        deltaKg: cur.weightKg - prev.weightKg,
        hadLateMeal: prev.lateMealKcal >= 350,
      });
    }
  }
  const lateWeightPairs = weightPairs.filter((p) => p.hadLateMeal);
  const cleanWeightPairs = weightPairs.filter((p) => !p.hadLateMeal);
  if (
    weightPairs.length >= 5 &&
    lateWeightPairs.length >= 2 &&
    cleanWeightPairs.length >= 2
  ) {
    const avgLateDelta = avg(lateWeightPairs.map((p) => p.deltaKg));
    const avgCleanDelta = avg(cleanWeightPairs.map((p) => p.deltaKg));
    const diffKg = Number((avgLateDelta - avgCleanDelta).toFixed(2));
    if (Math.abs(diffKg) >= 0.18) {
      candidates.push({
        id: 'late_meal_water_weight',
        category: 'weight',
        badge: 'ĂN ĐÊM → NƯỚC CƠ THỂ',
        deltaBadge: `${diffKg > 0 ? '+' : ''}${diffKg} KG`,
        title:
          diffKg > 0
            ? `Ăn sau 21:00 làm cân sáng hôm sau nhích tạm thời +${diffKg} kg (giữ nước/glycogen)`
            : `Ăn tối muộn chênh ${diffKg} kg cân sáng hôm sau so với ngày ăn sớm`,
        explanation: `So sánh trên ${weightPairs.length} cặp ngày cân liên tiếp — đây là dao động muối/nước ngắn hạn, không phải mỡ thật.`,
        sampleCount: weightPairs.length,
        positiveGroupCount: lateWeightPairs.length,
        comparisonGroupCount: cleanWeightPairs.length,
        impactScore: Math.abs(diffKg) * 55,
        evidenceDates: lateWeightPairs
          .slice(-4)
          .map((p) => p.date)
          .reverse(),
      });
    }
  }

  // RULE 5: Workout Days -> Daily Protein Intake Discipline
  const mealDaysAll = days.filter((d) => d.mealCount > 0 && d.caloriesIn >= 400);
  const gymMealDays = mealDaysAll.filter((d) => d.hasWorkout);
  const restMealDays = mealDaysAll.filter((d) => !d.hasWorkout);
  if (
    mealDaysAll.length >= 5 &&
    gymMealDays.length >= 2 &&
    restMealDays.length >= 2
  ) {
    const avgGymP = avg(gymMealDays.map((d) => d.protein));
    const avgRestP = Math.max(1, avg(restMealDays.map((d) => d.protein)));
    const pct = Math.round(((avgGymP - avgRestP) / avgRestP) * 100);
    if (Math.abs(pct) >= 10) {
      candidates.push({
        id: 'workout_protein_sync',
        category: 'nutrition',
        badge: 'NGÀY TẬP ↔ ĐẠM',
        deltaBadge: `${pct > 0 ? '+' : ''}${pct}% ĐẠM`,
        title:
          pct > 0
            ? `Những ngày đi tập bạn nạp Đạm tốt hơn +${pct}% so với ngày nghỉ`
            : `Những ngày nghỉ bạn nạp Đạm thấp hơn ${Math.abs(pct)}% — lưu ý giữ đạm ngày hồi cơ`,
        explanation: `Trung bình ${Math.round(avgGymP)}g đạm vào ngày tập (n=${gymMealDays.length}) so với ${Math.round(avgRestP)}g vào ngày không tập (n=${restMealDays.length}).`,
        sampleCount: mealDaysAll.length,
        positiveGroupCount: gymMealDays.length,
        comparisonGroupCount: restMealDays.length,
        impactScore: Math.abs(pct) * 0.95,
        evidenceDates: gymMealDays
          .slice(-4)
          .map((d) => d.date)
          .reverse(),
      });
    }
  }

  // RULE 6: Hydration (>= 85% vs < 65%) -> Daily Mood / Energy
  const waterMoodDays = days.filter((d) => d.waterMl > 0 && d.moodScore !== null);
  const hydratedMoodDays = waterMoodDays.filter((d) => d.waterRatio >= 0.85);
  const dryMoodDays = waterMoodDays.filter((d) => d.waterRatio < 0.65);
  if (
    waterMoodDays.length >= 5 &&
    hydratedMoodDays.length >= 2 &&
    dryMoodDays.length >= 2
  ) {
    const avgHyd = avg(hydratedMoodDays.map((d) => d.moodScore!));
    const avgDry = Math.max(0.5, avg(dryMoodDays.map((d) => d.moodScore!)));
    const pct = Math.round(((avgHyd - avgDry) / avgDry) * 100);
    if (Math.abs(pct) >= 8) {
      candidates.push({
        id: 'hydration_mood_boost',
        category: 'mood',
        badge: 'UỐNG ĐỦ NƯỚC → TỈNH TÁO',
        deltaBadge: `${pct > 0 ? '+' : ''}${pct}% NĂNG LƯỢNG`,
        title:
          pct > 0
            ? `Ngày uống đủ ≥85% nước có điểm tâm trạng & độ tỉnh táo cao hơn +${pct}%`
            : `Tâm trạng chênh ${pct}% giữa ngày uống đủ nước và ngày thiếu nước`,
        explanation: `So sánh ${hydratedMoodDays.length} ngày đủ nước (≥85%) với ${dryMoodDays.length} ngày thiếu nước (<65%) trong nhật ký viết.`,
        sampleCount: waterMoodDays.length,
        positiveGroupCount: hydratedMoodDays.length,
        comparisonGroupCount: dryMoodDays.length,
        impactScore: Math.abs(pct) * 1.15,
        evidenceDates: hydratedMoodDays
          .slice(-4)
          .map((d) => d.date)
          .reverse(),
      });
    }
  }

  candidates.sort((a, b) => b.impactScore - a.impactScore);

  const trackers: CorrelationTrackerProgress[] = [
    {
      id: 'trk_meals',
      label: 'Nhịp giờ ăn & Kỷ luật Calo',
      currentSamples: Math.min(5, mealLoggedDays.length),
      requiredSamples: 5,
    },
    {
      id: 'trk_mood',
      label: 'Vận động ↔ Tâm trạng Sổ viết',
      currentSamples: Math.min(5, moodDays.length),
      requiredSamples: 5,
    },
    {
      id: 'trk_gym',
      label: 'Đạm hôm trước ↔ Volume Tạ',
      currentSamples: Math.min(5, strengthWithPrevMeal.length),
      requiredSamples: 5,
    },
    {
      id: 'trk_weight',
      label: 'Ăn tối muộn ↔ Dao động cân sáng',
      currentSamples: Math.min(5, weightPairs.length),
      requiredSamples: 5,
    },
  ];

  return {
    insights: candidates.slice(0, 3),
    totalTrackedDays: trackedDays.length,
    trackers,
  };
}
