import type {
  BossQuest,
  DailyHydrationMap,
  DaySplitPlan,
  DailyStepsMap,
  DailyWeightMap,
  DiaryEntry,
  LogEntry,
  SportType,
  StrengthSession,
  UserSettings,
  WeekdayKey,
  WeeklyWorkoutPlan,
} from '../types';
import { isValidDateKey, shiftDateKey } from './dateUtils';
import { computeDailyHydrationSummary } from './hydrationEngine';
import { computeDailyTargets } from './tdee';

export type SystemQuestKind = 'daily' | 'side' | 'main' | 'hidden' | 'penalty';

export interface SystemQuestItem {
  id: string;
  kind: SystemQuestKind;
  code: string;
  title: string;
  subtitle: string;
  progressText: string;
  progressRatio: number; // 0 .. 1
  completed: boolean;
  xpReward: number;
  rewardTag: string;
  actionType?: 'open_training_cardio' | 'open_training_strength' | 'open_diary' | 'open_meal' | 'none';
}

export interface DayCounterDisplay {
  currentDay: number;
  showGoal: boolean;
  goalDays: number; // 7 .. 365
  displayLabel: string; // "DAY 12" or "DAY 12 / 66"
}

export interface SoloQuestBoardState {
  isRestDay: boolean;
  restDayMessage: string;
  dailyQuest: SystemQuestItem | null;
  sideQuests: SystemQuestItem[];
  mainQuests: SystemQuestItem[];
  hiddenQuests: SystemQuestItem[];
  penaltyQuest: SystemQuestItem | null;
  clearedTodayCount: number;
  totalBonusXP: number;
}

const clamp = (v: number, lo: number, hi: number): number =>
  Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : lo;

export const DEFAULT_BOSS_QUESTS: BossQuest[] = [
  {
    id: 'boss-streak-21',
    title: 'Thăng Hạng · Chuỗi 21 Ngày Kỷ Luật',
    subtitle: 'Duy trì nhịp ăn & tập liên tục để mở khóa danh hiệu S-Rank',
    metric: 'streak_days',
    targetValue: 21,
    unit: 'ngày',
    rewardTitle: 'S-RANK HUNTER',
    xpReward: 500,
    createdAt: '2026-01-01T00:00:00.000Z',
  },
  {
    id: 'boss-cardio-20km',
    title: 'Chinh Phục 20km Cardio Trong 30 Ngày',
    subtitle: 'Tích lũy tổng cự ly Chạy bộ / Bơi lội / Đạp xe',
    metric: 'cardio_km',
    targetValue: 20,
    unit: 'km',
    rewardTitle: 'ENDURANCE MONARCH',
    xpReward: 420,
    createdAt: '2026-01-01T00:00:00.000Z',
  },
  {
    id: 'boss-pr-5',
    title: 'Đột Phá 5 Kỷ Lục Cá Nhân (PR)',
    subtitle: 'Nâng chuẩn 1RM trong Nhật ký Tập Luyện',
    metric: 'pr_count',
    targetValue: 5,
    unit: 'PR',
    rewardTitle: 'IRON SOVEREIGN',
    xpReward: 600,
    createdAt: '2026-01-01T00:00:00.000Z',
  },
];

/**
 * Clamp and format the customizable DAY X / N display (N in [7, 365], toggleable on/off).
 */
export function resolveDayCounterDisplay(
  streak: number,
  settings?: Pick<UserSettings, 'dayCounterGoal' | 'showDayCounterGoal'>
): DayCounterDisplay {
  const currentDay = Math.max(1, Number.isFinite(streak) ? Math.floor(streak) : 1);
  const rawGoal = Number(settings?.dayCounterGoal);
  const goalDays =
    Number.isFinite(rawGoal) && rawGoal >= 7
      ? Math.round(clamp(rawGoal, 7, 365))
      : 66;
  const showGoal = settings?.showDayCounterGoal !== false;
  return {
    currentDay,
    showGoal,
    goalDays,
    displayLabel: showGoal ? `DAY ${currentDay} / ${goalDays}` : `DAY ${currentDay}`,
  };
}

/**
 * Extract structured distance (km) or duration (min) from a DaySplitPlan label/note.
 * Handles Vietnamese units like "Bơi tự do 1000m" -> 1.0 km, "Chạy 5,5km" -> 5.5 km, "Đạp 45 phút" -> 45 min.
 */
export function extractPlanTargetMetrics(plan?: DaySplitPlan): {
  targetKm: number;
  targetMin: number;
  displayUnit: 'm' | 'km' | 'min' | 'ex';
} {
  if (!plan || plan.type === 'rest') {
    return { targetKm: 0, targetMin: 0, displayUnit: 'ex' };
  }
  const text = `${plan.label ?? ''} ${plan.targetNote ?? ''}`.toLowerCase();

  let targetKm =
    typeof plan.targetDistanceKm === 'number' && Number.isFinite(plan.targetDistanceKm) && plan.targetDistanceKm > 0
      ? plan.targetDistanceKm
      : 0;
  let targetMin =
    typeof plan.targetDurationMin === 'number' && Number.isFinite(plan.targetDurationMin) && plan.targetDurationMin > 0
      ? plan.targetDurationMin
      : 0;

  if (targetKm <= 0) {
    const kmMatch = /(\d+(?:[.,]\d+)?)\s*(?:km|cây)\b/i.exec(text);
    if (kmMatch) {
      const val = Number(kmMatch[1].replace(',', '.'));
      if (Number.isFinite(val) && val > 0) targetKm = val;
    } else {
      const mMatch = /(\d+(?:[.,]\d+)?)\s*(?:m|mét)(?=$|[\s,;.!?)])/i.exec(text);
      if (mMatch) {
        const val = Number(mMatch[1].replace(',', '.'));
        if (Number.isFinite(val) && val >= 50) targetKm = Number((val / 1000).toFixed(3));
      }
    }
  }

  if (targetMin <= 0) {
    const minMatch = /(\d+(?:[.,]\d+)?)\s*(?:p|phút|min)(?=$|[\s,;.!?)])/i.exec(text);
    if (minMatch) {
      const val = Number(minMatch[1].replace(',', '.'));
      if (Number.isFinite(val) && val > 0) targetMin = Math.round(val);
    }
  }

  if (plan.type === 'strength') {
    return { targetKm: 0, targetMin, displayUnit: 'ex' };
  }
  if (targetKm > 0) {
    return {
      targetKm,
      targetMin,
      displayUnit: plan.type === 'swim' && targetKm < 3 ? 'm' : 'km',
    };
  }
  if (targetMin > 0) {
    return { targetKm: 0, targetMin, displayUnit: 'min' };
  }
  return { targetKm: 0, targetMin: 0, displayUnit: 'min' };
}

function sportMatchesPlan(
  planType: DaySplitPlan['type'],
  sport?: SportType,
  title?: string
): boolean {
  if (planType === 'rest') return false;
  if (planType === 'strength') {
    return sport === 'gym' || /tạ|gym|push|pull|leg|ngực|lưng|vai|chân/i.test(title ?? '');
  }
  if (sport === planType) return true;
  const t = (title ?? '').toLowerCase();
  if (planType === 'swim') return /bơi|swim|hồ bơi|tự do|ếch/i.test(t);
  if (planType === 'run') return /chạy|run|jog|treadmill|pace/i.test(t);
  if (planType === 'cycle') return /đạp|bike|cycle|cycling/i.test(t);
  return false;
}

function getWeekdayKey(dateKey: string): WeekdayKey {
  const d = new Date(`${dateKey}T12:00:00`);
  if (Number.isNaN(d.getTime())) return '1';
  return String(d.getDay()) as WeekdayKey;
}

function computeStreak(
  entries: LogEntry[],
  diaries: DiaryEntry[],
  sessions: StrengthSession[],
  todayKey: string
): number {
  const active = new Set<string>();
  for (const e of entries) if (e && isValidDateKey(e.date)) active.add(e.date);
  for (const d of diaries) if (d && isValidDateKey(d.date)) active.add(d.date);
  for (const s of sessions) if (s && isValidDateKey(s.date)) active.add(s.date);
  let count = 0;
  let cur = active.has(todayKey) ? todayKey : shiftDateKey(todayKey, -1);
  while (cur && active.has(cur) && count < 3650) {
    count++;
    cur = shiftDateKey(cur, -1);
  }
  return count;
}

/**
 * Full Canon Solo Leveling System Quest Evaluator:
 * 1. DAILY QUEST: Driven strictly by today's WeeklyWorkoutPlan (hidden on Rest Days!),
 *    auto-evaluates completion across BOTH StrengthSessions & LogEntries (Cardio + Gym + Strava + Omni).
 * 2. SIDE QUESTS: Always-on daily discipline bonuses (Protein, Calories, Steps/Weight, Diary).
 * 3. MAIN / JOB CHANGE QUESTS: Long-term accumulation / PR Boss milestones.
 * 4. HIDDEN QUESTS: Secret achievements revealed when triggered naturally.
 * 5. PENALTY / REDEMPTION QUEST: Optional 24h comeback challenge when yesterday's scheduled workout was missed.
 */
export function evaluateSoloQuestBoard(params: {
  selectedDate: string;
  todayKey: string;
  workoutPlan: WeeklyWorkoutPlan;
  entries: LogEntry[];
  diaries: DiaryEntry[];
  strengthSessions: StrengthSession[];
  stepsMap: DailyStepsMap;
  weightsMap: DailyWeightMap;
  hydrationMap?: DailyHydrationMap;
  settings: UserSettings;
}): SoloQuestBoardState {
  const entries = Array.isArray(params.entries) ? params.entries : [];
  const diaries = Array.isArray(params.diaries) ? params.diaries : [];
  const sessions = Array.isArray(params.strengthSessions) ? params.strengthSessions : [];
  const stepsMap = params.stepsMap && typeof params.stepsMap === 'object' ? params.stepsMap : {};
  const weightsMap =
    params.weightsMap && typeof params.weightsMap === 'object' ? params.weightsMap : {};
  const todayKey = isValidDateKey(params.todayKey) ? params.todayKey : '2026-12-31';
  const selectedDate = isValidDateKey(params.selectedDate) ? params.selectedDate : todayKey;
  const settings = params.settings;

  const dayPlan = params.workoutPlan?.schedule?.[getWeekdayKey(selectedDate)];
  const isRestDay = !dayPlan || dayPlan.type === 'rest';

  const dayEntries = entries.filter((e) => e && e.date === selectedDate);
  const dayMeals = dayEntries.filter((e) => e.type === 'meal');
  const dayWorkouts = dayEntries.filter((e) => e.type === 'workout');
  const daySessions = sessions.filter((s) => s && s.date === selectedDate);
  const dayDiary = diaries.find(
    (d) => d && d.date === selectedDate && Boolean(d.content?.trim() || d.title?.trim())
  );

  const eaten = dayMeals.reduce((s, m) => s + Math.max(0, Number(m.calories) || 0), 0);
  const protein = dayMeals.reduce((s, m) => s + Math.max(0, Number(m.macros?.protein) || 0), 0);
  const burned = dayWorkouts.reduce(
    (s, w) => s + Math.max(0, Number(w.workout?.caloriesBurned ?? w.calories) || 0),
    0
  );
  const targets = computeDailyTargets(settings, burned);
  const todaySteps = Math.max(0, Number(stepsMap[selectedDate]) || 0);
  const stepsGoal = Math.max(2000, settings.biometrics?.dailyStepsGoal ?? 8000);
  const hasWeight = Number.isFinite(Number(weightsMap[selectedDate])) && Number(weightsMap[selectedDate]) > 20;

  // =========================================================================
  // 1. DAILY QUEST (Strict WeeklyWorkoutPlan sync — 0 quests on Rest Days!)
  // =========================================================================
  let dailyQuest: SystemQuestItem | null = null;
  if (!isRestDay && dayPlan) {
    const metrics = extractPlanTargetMetrics(dayPlan);
    if (dayPlan.type === 'strength') {
      const targetExCount = Math.max(1, dayPlan.exerciseIds?.length || 3);
      let loggedStrengthEx = 0;
      for (const s of daySessions) {
        const nonCardio = (Array.isArray(s.exercises) ? s.exercises : []).filter((ex) => !ex.cardio);
        loggedStrengthEx += nonCardio.length;
      }
      // Also credit standalone gym LogEntry if no StrengthSession linked
      const linkedIds = new Set(daySessions.map((s) => s.linkedEntryId).filter(Boolean));
      const standaloneGym = dayWorkouts.filter(
        (w) => !linkedIds.has(w.id) && sportMatchesPlan('strength', w.workout?.sport, w.title)
      );
      if (loggedStrengthEx === 0 && standaloneGym.length > 0) {
        loggedStrengthEx = targetExCount;
      }

      const ratio = clamp(loggedStrengthEx / targetExCount, 0, 1);
      const completed = loggedStrengthEx >= Math.min(targetExCount, Math.max(1, Math.ceil(targetExCount * 0.75)));
      dailyQuest = {
        id: `daily-${selectedDate}`,
        kind: 'daily',
        code: completed ? 'DAILY QUEST · CLEARED ✓' : 'DAILY QUEST · CHUẨN BỊ SỨC MẠNH',
        title: dayPlan.label || 'Buổi tập tạ hôm nay',
        subtitle: completed
          ? 'Đã hoàn tất giáo án tạ hôm nay — nhận trọn XP & trạng thái Full Recovery!'
          : `Hoàn thành ít nhất ${Math.min(targetExCount, Math.max(1, Math.ceil(targetExCount * 0.75)))}/${targetExCount} bài trong Nhật ký Tập Luyện`,
        progressText: `${loggedStrengthEx}/${targetExCount} bài`,
        progressRatio: completed ? 1 : ratio,
        completed,
        xpReward: 100,
        rewardTag: completed ? 'FULL RECOVERY ✓' : '+100 XP · +2 STR',
        actionType: 'open_training_strength',
      };
    } else {
      // Cardio Daily Quest (Swim / Run / Cycle) — sums BOTH StrengthSession cardio AND LogEntry workouts without double-counting linked entries!
      const linkedIds = new Set(daySessions.map((s) => s.linkedEntryId).filter(Boolean));
      let loggedKm = 0;
      let loggedMin = 0;
      let matchedSessions = 0;

      for (const s of daySessions) {
        for (const ex of Array.isArray(s.exercises) ? s.exercises : []) {
          if (!ex.cardio) continue;
          const inferredSport: SportType =
            ex.exerciseId === 'swimming'
              ? 'swim'
              : ex.exerciseId === 'treadmill_run'
                ? 'run'
                : ex.exerciseId === 'cycling'
                  ? 'cycle'
                  : 'other';
          if (sportMatchesPlan(dayPlan.type, inferredSport, `${ex.name} ${s.title}`)) {
            matchedSessions++;
            loggedKm += Math.max(0, Number(ex.cardio.distanceKm) || 0);
            loggedMin += Math.max(0, Number(ex.cardio.durationMin) || 0);
          }
        }
      }

      for (const w of dayWorkouts) {
        if (linkedIds.has(w.id)) continue;
        if (sportMatchesPlan(dayPlan.type, w.workout?.sport, w.title)) {
          matchedSessions++;
          loggedKm += Math.max(0, Number(w.workout?.distanceKm) || 0);
          loggedMin += Math.max(0, Number(w.workout?.durationMin) || 0);
        }
      }

      let ratio = 0;
      let completed = false;
      let progressText = '';

      if (metrics.targetKm > 0) {
        // Completed if loggedKm >= 95% target OR user logged a matching workout without entering km (loggedMin >= 15)
        if (loggedKm > 0) {
          ratio = clamp(loggedKm / metrics.targetKm, 0, 1);
          completed = loggedKm >= metrics.targetKm * 0.95;
          progressText =
            metrics.displayUnit === 'm'
              ? `${Math.round(loggedKm * 1000)} / ${Math.round(metrics.targetKm * 1000)} m`
              : `${Number(loggedKm.toFixed(2))} / ${metrics.targetKm} km`;
        } else if (matchedSessions > 0 && loggedMin >= 10) {
          ratio = 1;
          completed = true;
          progressText = `${loggedMin}p · Đã hoàn thành`;
        } else {
          ratio = 0;
          completed = false;
          progressText =
            metrics.displayUnit === 'm'
              ? `0 / ${Math.round(metrics.targetKm * 1000)} m`
              : `0 / ${metrics.targetKm} km`;
        }
      } else if (metrics.targetMin > 0) {
        ratio = clamp(loggedMin / metrics.targetMin, 0, 1);
        completed = loggedMin >= metrics.targetMin * 0.9 || (matchedSessions > 0 && loggedKm > 0);
        progressText = `${loggedMin} / ${metrics.targetMin} phút`;
      } else {
        completed = matchedSessions > 0;
        ratio = completed ? 1 : 0;
        progressText = completed ? `${matchedSessions}/1 buổi ✓` : '0/1 buổi';
      }

      dailyQuest = {
        id: `daily-${selectedDate}`,
        kind: 'daily',
        code: completed ? 'DAILY QUEST · CLEARED ✓' : 'DAILY QUEST · CARDIO PROTOCOL',
        title: dayPlan.label || `Buổi ${dayPlan.type.toUpperCase()} hôm nay`,
        subtitle: completed
          ? 'Đã đồng bộ tự động từ Nhật ký Tập Luyện — nhận trọn thưởng ngày!'
          : 'Chạm để mở Nhật ký Tập Luyện → Cardio (hỗ trợ ảnh đồng hồ, AI gõ tay & giọng nói)',
        progressText,
        progressRatio: completed ? 1 : ratio,
        completed,
        xpReward: 100,
        rewardTag: completed ? 'CLEARED ✓' : '+100 XP · +2 AGI',
        actionType: 'open_training_cardio',
      };
    }
  }

  // =========================================================================
  // 2. SIDE QUESTS (Always available — bonus XP & stat buffs even on Rest Days)
  // =========================================================================
  const proteinRatio = clamp(protein / Math.max(1, targets.proteinGoal), 0, 1);
  const proteinDone = protein >= targets.proteinGoal * 0.9;
  const calOnTarget =
    dayMeals.length > 0 &&
    eaten >= targets.effectiveCalories * 0.82 &&
    eaten <= targets.effectiveCalories * 1.12;
  const stepsOrWeightDone = todaySteps >= stepsGoal * 0.8 || hasWeight;
  const hydro = computeDailyHydrationSummary({
    date: selectedDate,
    hydrationMap: params.hydrationMap,
    entries,
    strengthSessions: sessions,
    settings,
  });
  const hydroDone = hydro.ratio >= 0.9;

  const sideQuests: SystemQuestItem[] = [
    {
      id: `side-water-${selectedDate}`,
      kind: 'side',
      code: 'SIDE QUEST · MANA HYDRATION',
      title: `Uống đủ ≥90% nước (${(hydro.effectiveGoalMl / 1000).toFixed(2)}L)`,
      subtitle:
        hydro.workoutBonusMl > 0
          ? `Đã cộng +${hydro.workoutBonusMl}ml bù mồ hôi tập luyện`
          : 'Hồi Mana & giữ hiệu suất trao đổi chất cả ngày',
      progressText: `${(hydro.totalMl / 1000).toFixed(2)}/${(hydro.effectiveGoalMl / 1000).toFixed(2)}L`,
      progressRatio: hydroDone ? 1 : clamp(hydro.ratio / 0.9, 0, 1),
      completed: hydroDone,
      xpReward: 35,
      rewardTag: '+35 XP · +1 MP',
      actionType: 'none',
    },
    {
      id: `side-protein-${selectedDate}`,
      kind: 'side',
      code: 'SIDE QUEST · PROTEIN BUFF',
      title: `Nạp đủ ≥90% Đạm (${Math.round(targets.proteinGoal * 0.9)}g)`,
      subtitle: 'Tăng tốc phục hồi nhóm cơ & giữ nạc',
      progressText: `${Math.round(protein)}/${targets.proteinGoal}g`,
      progressRatio: proteinDone ? 1 : proteinRatio,
      completed: proteinDone,
      xpReward: 35,
      rewardTag: '+35 XP · +1 CON',
      actionType: 'open_meal',
    },
    {
      id: `side-cal-${selectedDate}`,
      kind: 'side',
      code: 'SIDE QUEST · CALORIE PRECISION',
      title: 'Bám chuẩn ngân sách Calo (82%–112%)',
      subtitle: `Mục tiêu hôm nay: ${targets.effectiveCalories.toLocaleString('vi-VN')} kcal`,
      progressText: `${eaten}/${targets.effectiveCalories}`,
      progressRatio: calOnTarget
        ? 1
        : clamp(eaten / Math.max(1, targets.effectiveCalories), 0, 1),
      completed: calOnTarget,
      xpReward: 30,
      rewardTag: '+30 XP · +1 DIS',
      actionType: 'open_meal',
    },
    {
      id: `side-diary-${selectedDate}`,
      kind: 'side',
      code: 'SIDE QUEST · FIELD CHRONICLE',
      title: 'Ghi chép Sổ Nhật Ký hôm nay',
      subtitle: 'Củng cố tâm trí & lưu dấu hành trình',
      progressText: dayDiary ? '1/1 ✓' : '0/1',
      progressRatio: dayDiary ? 1 : 0,
      completed: Boolean(dayDiary),
      xpReward: 40,
      rewardTag: '+40 XP · +1 WIS',
      actionType: 'open_diary',
    },
    {
      id: `side-vitals-${selectedDate}`,
      kind: 'side',
      code: 'SIDE QUEST · HUNTER VITALS',
      title: 'Cân sáng hoặc đạt 80% Bước chân',
      subtitle: `Bước: ${todaySteps.toLocaleString('vi-VN')} / ${Math.round(stepsGoal * 0.8).toLocaleString('vi-VN')}`,
      progressText: hasWeight
        ? `${weightsMap[selectedDate]} kg ✓`
        : `${Math.min(100, Math.round((todaySteps / Math.max(1, stepsGoal * 0.8)) * 100))}%`,
      progressRatio: stepsOrWeightDone ? 1 : clamp(todaySteps / Math.max(1, stepsGoal * 0.8), 0, 1),
      completed: stepsOrWeightDone,
      xpReward: 25,
      rewardTag: '+25 XP · +1 FOC',
      actionType: 'none',
    },
  ];

  // =========================================================================
  // 3. MAIN / JOB CHANGE QUESTS (Long-term Boss & Class Advancement Quests)
  // =========================================================================
  const streakDays = computeStreak(entries, diaries, sessions, todayKey);
  const start30 = shiftDateKey(todayKey, -29);
  const linkedAll = new Set(sessions.map((s) => s.linkedEntryId).filter(Boolean));
  let cardioKm30 = 0;
  for (const s of sessions) {
    if (!s || !isValidDateKey(s.date) || s.date < start30 || s.date > todayKey) continue;
    for (const ex of Array.isArray(s.exercises) ? s.exercises : []) {
      if (ex.cardio?.distanceKm) cardioKm30 += Math.max(0, Number(ex.cardio.distanceKm) || 0);
    }
  }
  for (const e of entries) {
    if (!e || e.type !== 'workout' || linkedAll.has(e.id)) continue;
    if (isValidDateKey(e.date) && e.date >= start30 && e.date <= todayKey) {
      cardioKm30 += Math.max(0, Number(e.workout?.distanceKm) || 0);
    }
  }
  cardioKm30 = Number(cardioKm30.toFixed(2));

  const totalPRs = sessions.reduce(
    (sum, s) =>
      sum +
      (Array.isArray(s.exercises) ? s.exercises : []).reduce(
        (es, ex) => es + (Array.isArray(ex.sets) ? ex.sets.filter((st) => st?.isPR).length : 0),
        0
      ),
    0
  );
  const sessions30 = sessions.filter(
    (s) => s && isValidDateKey(s.date) && s.date >= start30 && s.date <= todayKey
  ).length;

  const activeBossList =
    Array.isArray(settings.bossQuests) && settings.bossQuests.length > 0
      ? settings.bossQuests
      : DEFAULT_BOSS_QUESTS;

  const mainQuests: SystemQuestItem[] = activeBossList.map((bq) => {
    const target = Math.max(1, Number(bq.targetValue) || 1);
    const current =
      bq.metric === 'streak_days'
        ? streakDays
        : bq.metric === 'cardio_km'
          ? cardioKm30
          : bq.metric === 'pr_count'
            ? totalPRs
            : bq.metric === 'strength_sessions'
              ? sessions30
              : 0;
    const completed = current >= target;
    return {
      id: bq.id,
      kind: 'main',
      code: completed ? 'JOB CHANGE · UNLOCKED ★' : 'MAIN / JOB CHANGE QUEST',
      title: bq.title,
      subtitle: bq.subtitle,
      progressText: `${current} / ${target} ${bq.unit}`,
      progressRatio: clamp(current / target, 0, 1),
      completed,
      xpReward: bq.xpReward,
      rewardTag: completed ? `TITLE: ${bq.rewardTitle}` : `UNLOCK: ${bq.rewardTitle}`,
      actionType: 'none',
    };
  });

  // =========================================================================
  // 4. HIDDEN QUESTS (Canon Solo Leveling — only appear when secretly unlocked!)
  // =========================================================================
  const hiddenQuests: SystemQuestItem[] = [];
  const todayPRs = daySessions.reduce(
    (sum, s) =>
      sum +
      (Array.isArray(s.exercises) ? s.exercises : []).reduce(
        (es, ex) => es + (Array.isArray(ex.sets) ? ex.sets.filter((st) => st?.isPR).length : 0),
        0
      ),
    0
  );
  if (todayPRs >= 2) {
    hiddenQuests.push({
      id: `hidden-double-pr-${selectedDate}`,
      kind: 'hidden',
      code: '! HIDDEN QUEST CLEARED !',
      title: 'Phá Kép Giới Hạn (≥2 PR Trong 1 Buổi)',
      subtitle: 'Sức mạnh vượt ngưỡng hệ thống dự đoán',
      progressText: `${todayPRs} PR ✓`,
      progressRatio: 1,
      completed: true,
      xpReward: 180,
      rewardTag: '+180 XP · LIMIT BREAK',
      actionType: 'none',
    });
  }

  const hasEarlyWorkout = dayWorkouts.some((w) => {
    const dt = new Date(w.createdAt);
    return !Number.isNaN(dt.getTime()) && dt.getHours() < 7;
  });
  if (hasEarlyWorkout) {
    hiddenQuests.push({
      id: `hidden-dawn-hunter-${selectedDate}`,
      kind: 'hidden',
      code: '! HIDDEN QUEST CLEARED !',
      title: 'Thợ Săn Bình Minh (Tập Trước 07:00)',
      subtitle: 'Kỷ luật thép trước khi thành phố thức giấc',
      progressText: 'TRƯỚC 07:00 ✓',
      progressRatio: 1,
      completed: true,
      xpReward: 120,
      rewardTag: '+120 XP · DAWN BUFF',
      actionType: 'none',
    });
  }

  if (proteinDone && calOnTarget && Boolean(dayDiary) && (isRestDay || Boolean(dailyQuest?.completed))) {
    hiddenQuests.push({
      id: `hidden-perfect-sync-${selectedDate}`,
      kind: 'hidden',
      code: '! HIDDEN QUEST CLEARED !',
      title: 'Đồng Bộ Hoàn Hảo (100% Ăn + Tập + Sổ)',
      subtitle: 'Trạng thái tối ưu tuyệt đối của Player trong ngày',
      progressText: 'PERFECT ✓',
      progressRatio: 1,
      completed: true,
      xpReward: 150,
      rewardTag: '+150 XP · MONARCH SYNC',
      actionType: 'none',
    });
  }

  // =========================================================================
  // 5. PENALTY / REDEMPTION QUEST (Canon Penalty Zone — toggleable comeback!)
  // =========================================================================
  let penaltyQuest: SystemQuestItem | null = null;
  const penaltyEnabled = settings.penaltyQuestEnabled !== false;
  if (penaltyEnabled && selectedDate === todayKey) {
    const yesterday = shiftDateKey(todayKey, -1);
    const yPlan = params.workoutPlan?.schedule?.[getWeekdayKey(yesterday)];
    if (yPlan && yPlan.type !== 'rest') {
      const hadAnyHistoryBeforeYesterday =
        entries.some((e) => e && isValidDateKey(e.date) && e.date < yesterday) ||
        sessions.some((s) => s && isValidDateKey(s.date) && s.date < yesterday);
      const yHadWorkout =
        entries.some((e) => e && e.date === yesterday && e.type === 'workout') ||
        sessions.some((s) => s && s.date === yesterday);

      if (hadAnyHistoryBeforeYesterday && !yHadWorkout) {
        const todayWorkoutMin =
          dayWorkouts.reduce((s, w) => s + Math.max(0, Number(w.workout?.durationMin) || 0), 0) +
          daySessions.reduce((s, ss) => s + Math.max(0, Number(ss.durationMin) || 0), 0);
        const redeemed = todaySteps >= 3000 || todayWorkoutMin >= 15 || Boolean(dailyQuest?.completed);
        penaltyQuest = {
          id: `penalty-${todayKey}`,
          kind: 'penalty',
          code: redeemed ? 'PENALTY ZONE · SURVIVED ✓' : '⚠ PENALTY / REDEMPTION QUEST',
          title: redeemed
            ? 'Đã Thoát Penalty Zone & Bảo Toàn Chuỗi!'
            : `Hôm qua bỏ lỡ "${yPlan.label}" — Chuộc lỗi nhẹ trong 24h`,
          subtitle: redeemed
            ? 'Ý chí phục hồi đáng nể — Streak Shield đã được giữ vững.'
            : 'Đi bộ ≥3.000 bước hoặc vận động ≥15 phút hôm nay để thoát Penalty Zone',
          progressText: redeemed
            ? 'SURVIVED ✓'
            : `${Math.min(3000, todaySteps)}/3.000 bước · ${Math.min(15, todayWorkoutMin)}/15p`,
          progressRatio: redeemed
            ? 1
            : clamp(Math.max(todaySteps / 3000, todayWorkoutMin / 15), 0, 1),
          completed: redeemed,
          xpReward: 60,
          rewardTag: redeemed ? 'STREAK SAVED ✓' : 'SURVIVE +60 XP',
          actionType: 'open_training_cardio',
        };
      }
    }
  }

  const allCompleted = [
    ...(dailyQuest?.completed ? [dailyQuest] : []),
    ...sideQuests.filter((q) => q.completed),
    ...hiddenQuests.filter((q) => q.completed),
    ...(penaltyQuest?.completed ? [penaltyQuest] : []),
  ];
  const totalBonusXP = allCompleted.reduce((s, q) => s + q.xpReward, 0);

  return {
    isRestDay,
    restDayMessage:
      'Hôm nay là Ngày Nghỉ Phục Hồi — Hệ thống không phát Daily Quest ép tập. Tập trung ngủ sâu, đủ Đạm & giãn cơ nhé.',
    dailyQuest,
    sideQuests,
    mainQuests,
    hiddenQuests,
    penaltyQuest,
    clearedTodayCount: allCompleted.length,
    totalBonusXP,
  };
}
