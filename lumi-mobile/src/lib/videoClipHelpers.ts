import type {
  EquipmentType,
  ExerciseDef,
  MuscleGroup,
  WeekdayKey,
  WeeklyWorkoutPlan,
} from '../types';
import { matchExerciseByAlias } from './exerciseCatalog';

export type VideoClipMode = 'learn_clip' | 'form_check';
export type VideoClipDetailMode = 'fast' | 'detailed';

export type ParsedVideoUrlResult =
  | {
      kind: 'youtube';
      videoId: string;
      normalizedUrl: string;
    }
  | {
      kind: 'social_need_save';
      platform: 'TikTok' | 'Instagram Reels' | 'Facebook Reels';
      message: string;
    }
  | {
      kind: 'invalid';
      message: string;
    };

export interface RawClipExerciseInput {
  name: string;
  muscleGroup?: string;
  equipment?: string;
  setsRepsHint?: string;
  techniqueCue?: string;
}

export interface NormalizedClipExercise {
  canonicalName: string;
  muscleGroup: MuscleGroup;
  equipment: EquipmentType;
  setsRepsHint?: string;
  techniqueCue?: string;
  alreadyInCatalog: boolean;
  matchedExerciseId?: string;
  newExerciseDef: ExerciseDef;
}

export interface VideoClipFormFix {
  area: string;
  issue: string;
  fix: string;
}

export interface VideoClipAnalysisResult {
  clipTitle: string;
  mode: VideoClipMode;
  verdictScore: number; // 1..10
  verdictBadge: string;
  summary: string;
  pros: string[];
  risksOrMyths: string[];
  fitWithUserSchedule: string;
  recommendedWeekday?: WeekdayKey;
  recommendedAction?: 'append' | 'replace';
  extractedExercises: NormalizedClipExercise[];
  formFixes?: VideoClipFormFix[];
  learnedFact?: string;
  modelUsed?: string;
  usedLiveAI: boolean;
}

const VALID_MUSCLES: MuscleGroup[] = [
  'chest',
  'back',
  'legs',
  'shoulders',
  'arms',
  'core',
  'cardio',
  'other',
];

const VALID_EQUIP: EquipmentType[] = [
  'barbell',
  'dumbbell',
  'machine',
  'cable',
  'bodyweight',
  'other',
];

/**
 * Parses a pasted video URL:
 * - Public YouTube / YouTube Shorts / youtu.be -> canonical watch URL supported natively by Gemini API!
 * - TikTok / Instagram Reels / Facebook Reels -> clear guidance to save clip to iPhone Photos & pick locally.
 */
export function parseVideoClipUrl(raw: string): ParsedVideoUrlResult {
  const trimmed = (raw || '').trim();
  if (!trimmed) {
    return {
      kind: 'invalid',
      message: 'Dán link YouTube Shorts hoặc chọn video từ Thư viện Ảnh iPhone.',
    };
  }

  // Extract first http(s) URL if user pasted a share snippet like "Check this out https://..."
  const urlMatch = trimmed.match(/https?:\/\/[^\s]+/i);
  const candidate = urlMatch ? urlMatch[0] : trimmed;

  // YouTube / Shorts / youtu.be / m.youtube.com
  const ytMatch = candidate.match(
    /(?:youtube\.com\/(?:shorts\/|watch\?[^#\s]*v=|embed\/|live\/)|youtu\.be\/)([A-Za-z0-9_-]{11})/i
  );
  if (ytMatch && ytMatch[1]) {
    const videoId = ytMatch[1];
    return {
      kind: 'youtube',
      videoId,
      normalizedUrl: `https://www.youtube.com/watch?v=${videoId}`,
    };
  }

  if (/tiktok\.com|vt\.tiktok\.com|vm\.tiktok\.com/i.test(candidate)) {
    return {
      kind: 'social_need_save',
      platform: 'TikTok',
      message:
        'TikTok chặn bot đọc link trực tiếp — bạn bấm "Lưu video" trên TikTok về Ảnh iPhone rồi nhấn "Chọn Video từ Photos" để AI xem trọn hình + tiếng 100% chuẩn!',
    };
  }

  if (/instagram\.com\/(?:reel|reels|p|tv)\//i.test(candidate) || /instagr\.am/i.test(candidate)) {
    return {
      kind: 'social_need_save',
      platform: 'Instagram Reels',
      message:
        'Instagram Reels chặn đọc link trực tiếp — bạn lưu clip (hoặc quay màn hình) vào Ảnh iPhone rồi nhấn "Chọn Video từ Photos" để AI phân tích chuẩn nhất!',
    };
  }

  if (/facebook\.com\/reel|fb\.watch/i.test(candidate)) {
    return {
      kind: 'social_need_save',
      platform: 'Facebook Reels',
      message:
        'Facebook Reels yêu cầu đăng nhập — bạn lưu clip về Ảnh iPhone rồi nhấn "Chọn Video từ Photos" để AI xem trọn hình + tiếng nhé!',
    };
  }

  return {
    kind: 'invalid',
    message:
      'Hiện hỗ trợ dán trực tiếp link YouTube / YouTube Shorts. Với TikTok & Reels, hãy lưu video về máy rồi bấm "Chọn Video từ Photos".',
  };
}

export function detectVideoMimeType(uri: string, mimeType?: string | null): string {
  const m = (mimeType ?? '').toLowerCase().trim();
  if (m === 'video/mp4' || m === 'video/quicktime' || m === 'video/webm' || m === 'video/3gpp') {
    return m;
  }
  if (/\.mov($|\?)/i.test(uri)) return 'video/quicktime';
  if (/\.webm($|\?)/i.test(uri)) return 'video/webm';
  return 'video/mp4';
}

export function resolveClipMediaResolution(
  detailMode: VideoClipDetailMode,
  mode: VideoClipMode
): 'MEDIA_RESOLUTION_LOW' | 'MEDIA_RESOLUTION_MEDIUM' {
  if (detailMode === 'detailed' || mode === 'form_check') {
    return 'MEDIA_RESOLUTION_MEDIUM';
  }
  return 'MEDIA_RESOLUTION_LOW';
}

function makeSlugId(name: string): string {
  const base = name
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_|_$/g, '')
    .slice(0, 32);
  return `clip_${base || 'exercise'}`;
}

/**
 * Matches extracted exercises against the user's existing ExerciseCatalog to prevent duplicates,
 * while preparing clean custom ExerciseDef payloads for genuinely new movements!
 */
export function normalizeClipExercises(
  rawItems: RawClipExerciseInput[],
  catalog: ExerciseDef[]
): NormalizedClipExercise[] {
  const out: NormalizedClipExercise[] = [];
  const seenKey = new Set<string>();

  for (const raw of rawItems) {
    const cleanName = String(raw?.name ?? '').trim();
    if (cleanName.length < 2) continue;

    const dedupeKey = cleanName.toLowerCase();
    if (seenKey.has(dedupeKey)) continue;
    seenKey.add(dedupeKey);

    const matched = matchExerciseByAlias(cleanName, catalog);
    const muscle: MuscleGroup = VALID_MUSCLES.includes(raw.muscleGroup as MuscleGroup)
      ? (raw.muscleGroup as MuscleGroup)
      : matched?.muscleGroup ?? 'other';
    const equip: EquipmentType = VALID_EQUIP.includes(raw.equipment as EquipmentType)
      ? (raw.equipment as EquipmentType)
      : matched?.equipment ?? 'other';

    const newDef: ExerciseDef = matched
      ? matched
      : {
          id: makeSlugId(cleanName),
          canonicalName: cleanName,
          muscleGroup: muscle,
          equipment: equip,
          aliases: [cleanName.toLowerCase()],
          isCustom: true,
        };

    out.push({
      canonicalName: matched ? matched.canonicalName : cleanName,
      muscleGroup: muscle,
      equipment: equip,
      setsRepsHint: raw.setsRepsHint?.trim() || undefined,
      techniqueCue: raw.techniqueCue?.trim() || undefined,
      alreadyInCatalog: Boolean(matched),
      matchedExerciseId: matched?.id,
      newExerciseDef: newDef,
    });
  }

  return out;
}

/**
 * Merges clip exercise IDs into a specific weekday in WeeklyWorkoutPlan cleanly
 * without mutating the original plan and without duplicate exercise IDs.
 */
export function mergeClipExercisesIntoDay(
  plan: WeeklyWorkoutPlan,
  weekday: WeekdayKey,
  exerciseIds: string[],
  mode: 'append' | 'replace' = 'append',
  noteAppend?: string
): WeeklyWorkoutPlan {
  const existingDay = plan.schedule[weekday] ?? {
    label: 'Buổi tập mới',
    type: 'strength' as const,
    exerciseIds: [],
  };

  const cleanIncoming = Array.from(
    new Set(exerciseIds.map((id) => id.trim()).filter(Boolean))
  );

  const mergedIds =
    mode === 'replace'
      ? cleanIncoming
      : Array.from(new Set([...(existingDay.exerciseIds ?? []), ...cleanIncoming]));

  const nextType =
    existingDay.type === 'rest' && mergedIds.length > 0 ? 'strength' : existingDay.type;

  const cleanNote = noteAppend?.trim();
  const nextNote = cleanNote
    ? existingDay.targetNote
      ? existingDay.targetNote.includes(cleanNote)
        ? existingDay.targetNote
        : `${existingDay.targetNote} • ${cleanNote}`
      : cleanNote
    : existingDay.targetNote;

  return {
    ...plan,
    schedule: {
      ...plan.schedule,
      [weekday]: {
        ...existingDay,
        type: nextType,
        label:
          existingDay.type === 'rest' && mergedIds.length > 0
            ? 'Buổi tập từ Clip AI'
            : existingDay.label,
        exerciseIds: mergedIds,
        targetNote: nextNote,
      },
    },
  };
}
