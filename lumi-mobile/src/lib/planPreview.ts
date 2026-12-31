import {
  WEEKDAY_ORDER,
  type DaySplitPlan,
  type ExerciseDef,
  type WeekdayKey,
  type WeeklyWorkoutPlan,
} from '../types';

export interface ResolvedDayPlanInfo {
  weekday: WeekdayKey;
  shortLabel: string;
  fullLabel: string;
  plan: DaySplitPlan;
  exercises: ExerciseDef[];
  targetBadges: string[];
  summaryLine: string;
}

export function resolveDayPlanExercises(
  day: DaySplitPlan | undefined,
  catalog: ExerciseDef[]
): ExerciseDef[] {
  if (!day || !Array.isArray(day.exerciseIds) || day.exerciseIds.length === 0) {
    return [];
  }
  const byId = new Map(catalog.map((c) => [c.id, c]));
  const result: ExerciseDef[] = [];
  const seen = new Set<string>();
  for (const id of day.exerciseIds) {
    if (seen.has(id)) continue;
    const found = byId.get(id);
    if (found) {
      seen.add(id);
      result.push(found);
    }
  }
  return result;
}

export function formatDayPlanTargets(day: DaySplitPlan | undefined): string[] {
  if (!day || day.type === 'rest') return [];
  const badges: string[] = [];
  if (typeof day.targetDistanceKm === 'number' && Number.isFinite(day.targetDistanceKm) && day.targetDistanceKm > 0) {
    if (day.type === 'swim' && day.targetDistanceKm < 5) {
      badges.push(`${Math.round(day.targetDistanceKm * 1000)}m`);
    } else {
      badges.push(`${Number(day.targetDistanceKm.toFixed(2))} km`);
    }
  }
  if (typeof day.targetDurationMin === 'number' && Number.isFinite(day.targetDurationMin) && day.targetDurationMin > 0) {
    badges.push(`${Math.round(day.targetDurationMin)} phút`);
  }
  return badges;
}

export function formatDayPlanSummary(
  day: DaySplitPlan | undefined,
  catalog: ExerciseDef[],
  maxExerciseNames = 3
): string {
  if (!day || day.type === 'rest') {
    return day?.targetNote?.trim() || 'Nghỉ ngơi & phục hồi cơ bắp';
  }
  const exercises = resolveDayPlanExercises(day, catalog);
  const targets = formatDayPlanTargets(day);
  const parts: string[] = [];

  if (targets.length > 0) {
    parts.push(`🎯 ${targets.join(' · ')}`);
  }
  if (exercises.length > 0) {
    const shown = exercises.slice(0, maxExerciseNames).map((e) => e.canonicalName);
    const extra = exercises.length - shown.length;
    parts.push(extra > 0 ? `${shown.join(' · ')} +${extra}` : shown.join(' · '));
  }
  if (day.targetNote?.trim() && parts.length === 0) {
    parts.push(day.targetNote.trim());
  }
  if (parts.length === 0) {
    return day.type === 'strength'
      ? 'Chưa gắn bài mẫu — chạm để thêm bài tập'
      : 'Chạm để đặt mục tiêu cự ly / thời gian';
  }
  return parts.join(' • ');
}

export function resolveWeeklyPlanPreview(
  plan: WeeklyWorkoutPlan,
  catalog: ExerciseDef[]
): ResolvedDayPlanInfo[] {
  return WEEKDAY_ORDER.map(({ key, short, full }) => {
    const day: DaySplitPlan = plan.schedule[key] ?? {
      label: 'Nghỉ phục hồi',
      type: 'rest',
      exerciseIds: [],
    };
    return {
      weekday: key,
      shortLabel: short,
      fullLabel: full,
      plan: day,
      exercises: resolveDayPlanExercises(day, catalog),
      targetBadges: formatDayPlanTargets(day),
      summaryLine: formatDayPlanSummary(day, catalog, 3),
    };
  });
}

export function toggleExerciseInDayPlan(
  day: DaySplitPlan,
  exerciseId: string
): DaySplitPlan {
  const cleanId = exerciseId.trim();
  if (!cleanId) return day;
  const exists = day.exerciseIds.includes(cleanId);
  const nextIds = exists
    ? day.exerciseIds.filter((id) => id !== cleanId)
    : [...day.exerciseIds, cleanId];
  return {
    ...day,
    exerciseIds: nextIds,
  };
}

export function reorderExerciseInDayPlan(
  day: DaySplitPlan,
  fromIndex: number,
  direction: -1 | 1
): DaySplitPlan {
  const list = [...day.exerciseIds];
  const toIndex = fromIndex + direction;
  if (fromIndex < 0 || fromIndex >= list.length || toIndex < 0 || toIndex >= list.length) {
    return day;
  }
  const [moved] = list.splice(fromIndex, 1);
  list.splice(toIndex, 0, moved);
  return {
    ...day,
    exerciseIds: list,
  };
}
