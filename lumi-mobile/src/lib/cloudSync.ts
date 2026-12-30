import { Platform } from 'react-native';
import { File } from 'expo-file-system';
import type {
  Biometrics,
  ChatMessage,
  DailyStepsMap,
  DailyWeightMap,
  DiaryEntry,
  ExerciseDef,
  LogEntry,
  MacroSplit,
  StrengthExercise,
  StrengthSession,
  UserSettings,
  WeeklyWorkoutPlan,
  WorkoutMetrics,
} from '../types';
import { getSupabaseClient } from './supabase';

const PHOTO_BUCKET = 'lumi-photos';

function base64ToUint8Array(b64: string): Uint8Array {
  const clean = b64.includes(',') ? b64.slice(b64.indexOf(',') + 1) : b64;
  const binary =
    typeof globalThis.atob === 'function'
      ? globalThis.atob(clean)
      : '';
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

async function readLocalPhotoBytes(
  uri: string,
  base64Hint?: string
): Promise<Uint8Array | null> {
  if (base64Hint && base64Hint.length > 32) {
    const arr = base64ToUint8Array(base64Hint);
    if (arr.byteLength > 0) return arr;
  }

  if (Platform.OS !== 'web' && !/^data:/i.test(uri)) {
    try {
      const f = new File(uri);
      if (f.exists) {
        const bytes = await f.bytes();
        if (bytes && bytes.byteLength > 0) return bytes;
      }
    } catch {
      // fall through
    }
  }

  try {
    const res = await fetch(uri);
    const buffer = await res.arrayBuffer();
    if (buffer.byteLength > 0) return new Uint8Array(buffer);
  } catch {
    // ignore
  }
  return null;
}

function toDbEntry(entry: LogEntry, userId: string, photoUrl?: string) {
  return {
    id: entry.id,
    user_id: userId,
    type: entry.type,
    date: entry.date,
    created_at: entry.createdAt,
    title: entry.title,
    portion_description: entry.portionDescription ?? null,
    note: entry.note ?? null,
    photo_url:
      photoUrl ??
      (entry.photoUri && /^https?:\/\//i.test(entry.photoUri) ? entry.photoUri : null),
    location: entry.location ?? null,
    mood: entry.mood ?? null,
    accent_bg1: entry.accentBg1 ?? null,
    accent_bg2: entry.accentBg2 ?? null,
    accent_emoji: entry.accentEmoji ?? null,
    calories:
      entry.type === 'workout'
        ? entry.workout?.caloriesBurned ?? entry.calories ?? null
        : entry.calories ?? null,
    meal_category: entry.mealCategory ?? null,
    protein: entry.macros?.protein ?? null,
    carbs: entry.macros?.carbs ?? null,
    fat: entry.macros?.fat ?? null,
    ai_estimated: Boolean(entry.aiEstimated),
    is_favorite: Boolean(entry.isFavorite),
    workout: entry.type === 'workout' ? entry.workout ?? null : null,
  };
}

function fromDbEntry(row: Record<string, unknown>): LogEntry {
  const rawType = String(row.type);
  const type: LogEntry['type'] =
    rawType === 'meal' ? 'meal' : rawType === 'workout' ? 'workout' : 'moment';
  const hasMacros =
    row.protein !== null || row.carbs !== null || row.fat !== null;

  return {
    id: String(row.id),
    type,
    date: String(row.date),
    createdAt: String(row.created_at),
    title: String(row.title),
    portionDescription: row.portion_description ? String(row.portion_description) : undefined,
    note: row.note ? String(row.note) : undefined,
    photoUri: row.photo_url ? String(row.photo_url) : undefined,
    location: row.location ? String(row.location) : undefined,
    mood: (row.mood as LogEntry['mood']) ?? undefined,
    accentBg1: row.accent_bg1 ? String(row.accent_bg1) : undefined,
    accentBg2: row.accent_bg2 ? String(row.accent_bg2) : undefined,
    accentEmoji: row.accent_emoji ? String(row.accent_emoji) : undefined,
    calories: row.calories !== null && row.calories !== undefined ? Number(row.calories) : undefined,
    mealCategory: (row.meal_category as LogEntry['mealCategory']) ?? undefined,
    macros: hasMacros
      ? {
          protein: Number(row.protein ?? 0),
          carbs: Number(row.carbs ?? 0),
          fat: Number(row.fat ?? 0),
        }
      : undefined,
    aiEstimated: Boolean(row.ai_estimated),
    isFavorite: Boolean(row.is_favorite),
    workout:
      type === 'workout' && row.workout && typeof row.workout === 'object'
        ? (row.workout as WorkoutMetrics)
        : undefined,
  };
}

function fromDbDiary(row: Record<string, unknown>): DiaryEntry {
  return {
    id: String(row.id),
    date: String(row.date),
    updatedAt: String(row.updated_at),
    title: String(row.title),
    content: String(row.content ?? ''),
    mood: (row.mood as DiaryEntry['mood']) ?? 'calm',
    tag: String(row.tag ?? 'Hằng ngày'),
    highlight: row.highlight ? String(row.highlight) : undefined,
    photoUri: row.photo_url ? String(row.photo_url) : undefined,
  };
}

function fromDbChat(row: Record<string, unknown>): ChatMessage {
  return {
    id: String(row.id),
    role: row.role === 'user' ? 'user' : 'assistant',
    content: String(row.content ?? ''),
    createdAt: String(row.created_at),
    mode: (row.mode as ChatMessage['mode']) ?? undefined,
    sources: Array.isArray(row.sources)
      ? (row.sources as ChatMessage['sources'])
      : undefined,
  };
}

function fromDbExercise(row: Record<string, unknown>): ExerciseDef {
  return {
    id: String(row.id),
    canonicalName: String(row.canonical_name ?? row.id),
    muscleGroup: (row.muscle_group as ExerciseDef['muscleGroup']) ?? 'other',
    equipment: (row.equipment as ExerciseDef['equipment']) ?? 'other',
    aliases: Array.isArray(row.aliases) ? row.aliases.map(String) : [],
    isCustom: Boolean(row.is_custom),
  };
}

function fromDbStrength(row: Record<string, unknown>): StrengthSession {
  return {
    id: String(row.id),
    date: String(row.date),
    title: String(row.title ?? 'Buổi tập tạ'),
    splitDay: row.split_day ? String(row.split_day) : undefined,
    exercises: Array.isArray(row.exercises)
      ? (row.exercises as StrengthExercise[])
      : [],
    totalVolume: Number(row.total_volume ?? 0),
    estimatedCalories: Number(row.estimated_calories ?? 0),
    durationMin: Number(row.duration_min ?? 45),
    linkedEntryId: row.linked_entry_id ? String(row.linked_entry_id) : undefined,
    photoUri: row.photo_url ? String(row.photo_url) : undefined,
    updatedAt: String(row.updated_at ?? new Date().toISOString()),
  };
}

async function uploadPhotoWithRetry(
  userId: string,
  entryId: string,
  uri?: string,
  base64Hint?: string
): Promise<{ url?: string; uploaded: boolean }> {
  if (!uri) return { url: undefined, uploaded: true };
  if (/^https?:\/\//i.test(uri)) return { url: uri, uploaded: true };

  const supabase = await getSupabaseClient();
  if (!supabase) return { url: undefined, uploaded: false };

  const bytes = await readLocalPhotoBytes(uri, base64Hint);
  if (!bytes || bytes.byteLength === 0) {
    return { url: undefined, uploaded: false };
  }

  const path = `${userId}/${entryId}.jpg`;
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const { error } = await supabase.storage
        .from(PHOTO_BUCKET)
        .upload(path, bytes, {
          contentType: 'image/jpeg',
          cacheControl: '31536000',
          upsert: true,
        });
      if (!error) {
        const { data } = supabase.storage.from(PHOTO_BUCKET).getPublicUrl(path);
        if (data?.publicUrl) {
          return { url: data.publicUrl, uploaded: true };
        }
      }
    } catch {
      // retry once
    }
    if (attempt === 0) {
      await new Promise((r) => setTimeout(r, 450));
    }
  }
  return { url: undefined, uploaded: false };
}

/** Bounded parallel worker pool so cloud pushes & photo syncs finish ~4x faster without flooding iOS sockets. */
export async function runWithConcurrency<T, R>(
  items: T[],
  limit: number,
  worker: (item: T) => Promise<R>
): Promise<R[]> {
  const results = new Array<R>(items.length);
  let cursor = 0;
  const count = Math.min(Math.max(1, limit), Math.max(1, items.length));
  await Promise.all(
    Array.from({ length: count }, async () => {
      while (cursor < items.length) {
        const i = cursor++;
        results[i] = await worker(items[i]);
      }
    })
  );
  return results;
}

export const cloudSync = {
  getSessionUser: async () => {
    const supabase = await getSupabaseClient();
    if (!supabase) return null;
    const { data } = await supabase.auth.getUser();
    return data.user ?? null;
  },

  fetchAll: async (userId: string) => {
    const supabase = await getSupabaseClient();
    if (!supabase) throw new Error('Chưa cấu hình Supabase.');

    const [
      profileRes,
      entriesRes,
      diariesRes,
      chatsRes,
      stepsRes,
      catalogRes,
      strengthRes,
      planRes,
      weightsRes,
    ] = await Promise.all([
      supabase.from('profiles').select('*').eq('id', userId).maybeSingle(),
      supabase
        .from('log_entries')
        .select('*')
        .eq('user_id', userId)
        .order('created_at', { ascending: false }),
      supabase
        .from('diary_entries')
        .select('*')
        .eq('user_id', userId)
        .order('date', { ascending: false }),
      supabase
        .from('chat_messages')
        .select('*')
        .eq('user_id', userId)
        .order('created_at', { ascending: true }),
      supabase.from('daily_steps').select('date, steps').eq('user_id', userId),
      supabase.from('exercise_catalog').select('*').eq('user_id', userId),
      supabase
        .from('strength_sessions')
        .select('*')
        .eq('user_id', userId)
        .order('date', { ascending: false }),
      supabase.from('workout_plans').select('*').eq('user_id', userId).maybeSingle(),
      supabase.from('daily_weights').select('date, weight_kg').eq('user_id', userId),
    ]);

    if (entriesRes.error) throw new Error(entriesRes.error.message);
    if (diariesRes.error) throw new Error(diariesRes.error.message);
    if (chatsRes.error) throw new Error(chatsRes.error.message);

    const stepsMap: DailyStepsMap = {};
    if (!stepsRes.error && Array.isArray(stepsRes.data)) {
      for (const row of stepsRes.data) {
        stepsMap[String(row.date)] = Number(row.steps ?? 0);
      }
    }

    const weightsMap: DailyWeightMap = {};
    if (!weightsRes.error && Array.isArray(weightsRes.data)) {
      for (const row of weightsRes.data) {
        weightsMap[String(row.date)] = Number(row.weight_kg ?? 0);
      }
    }

    const planRow = planRes.data as Record<string, unknown> | null;
    const workoutPlan: WeeklyWorkoutPlan | null =
      planRow && planRow.schedule && typeof planRow.schedule === 'object'
        ? {
            schedule: planRow.schedule as WeeklyWorkoutPlan['schedule'],
            reminderTime: String(planRow.reminder_time ?? '17:30'),
          }
        : null;

    const p = profileRes.data as Record<string, unknown> | null;
    return {
      profile: p
        ? {
            name: String(p.name ?? 'Bạn'),
            dailyCalorieGoal: Number(p.daily_calorie_goal ?? 2000),
            proteinGoal: Number(p.protein_goal ?? 150),
            carbsGoal: Number(p.carbs_goal ?? 225),
            fatGoal: Number(p.fat_goal ?? 56),
            macroSplit: (p.macro_split as MacroSplit | null) ?? undefined,
            biometrics: (p.biometrics as Biometrics | null) ?? undefined,
          }
        : null,
      entries: (entriesRes.data ?? []).map((r) => fromDbEntry(r as Record<string, unknown>)),
      diaries: (diariesRes.data ?? []).map((r) => fromDbDiary(r as Record<string, unknown>)),
      chats: (chatsRes.data ?? []).map((r) => fromDbChat(r as Record<string, unknown>)),
      steps: stepsMap,
      catalog:
        !catalogRes.error && Array.isArray(catalogRes.data)
          ? catalogRes.data.map((r) => fromDbExercise(r as Record<string, unknown>))
          : [],
      strengthSessions:
        !strengthRes.error && Array.isArray(strengthRes.data)
          ? strengthRes.data.map((r) => fromDbStrength(r as Record<string, unknown>))
          : [],
      workoutPlan,
      weights: weightsMap,
    };
  },

  upsertEntry: async (
    userId: string,
    entry: LogEntry,
    photoBase64?: string
  ): Promise<{ entry: LogEntry; photoUploaded: boolean }> => {
    const supabase = await getSupabaseClient();
    if (!supabase) {
      return {
        entry,
        photoUploaded: !entry.photoUri || /^https?:\/\//i.test(entry.photoUri),
      };
    }

    const upRes = await uploadPhotoWithRetry(userId, entry.id, entry.photoUri, photoBase64);
    const permanentUrl = upRes.url;

    const { error } = await supabase
      .from('log_entries')
      .upsert(toDbEntry(entry, userId, permanentUrl), { onConflict: 'id' });
    if (error) throw new Error(error.message);

    const updatedEntry: LogEntry = permanentUrl
      ? { ...entry, photoUri: permanentUrl }
      : entry;
    return { entry: updatedEntry, photoUploaded: upRes.uploaded };
  },

  deleteEntry: async (userId: string, id: string) => {
    const supabase = await getSupabaseClient();
    if (!supabase) return;
    await supabase.from('log_entries').delete().eq('id', id).eq('user_id', userId);
  },

  upsertDiary: async (
    userId: string,
    diary: DiaryEntry,
    photoBase64?: string
  ): Promise<{ diary: DiaryEntry; photoUploaded: boolean }> => {
    const supabase = await getSupabaseClient();
    if (!supabase) {
      return {
        diary,
        photoUploaded: !diary.photoUri || /^https?:\/\//i.test(diary.photoUri),
      };
    }

    const upRes = await uploadPhotoWithRetry(
      userId,
      `diary-${diary.date}`,
      diary.photoUri,
      photoBase64
    );
    const permanentUrl =
      upRes.url ??
      (diary.photoUri && /^https?:\/\//i.test(diary.photoUri) ? diary.photoUri : undefined);

    const { error } = await supabase.from('diary_entries').upsert(
      {
        id: diary.id,
        user_id: userId,
        date: diary.date,
        updated_at: diary.updatedAt,
        title: diary.title,
        content: diary.content,
        mood: diary.mood,
        tag: diary.tag,
        highlight: diary.highlight ?? null,
        photo_url: diary.photoUri ? permanentUrl ?? null : null,
      },
      { onConflict: 'user_id,date' }
    );
    if (error) throw new Error(error.message);

    const updatedDiary: DiaryEntry = permanentUrl
      ? { ...diary, photoUri: permanentUrl }
      : diary;
    return { diary: updatedDiary, photoUploaded: upRes.uploaded };
  },

  deleteDiary: async (userId: string, id: string) => {
    const supabase = await getSupabaseClient();
    if (!supabase) return;
    await supabase.from('diary_entries').delete().eq('id', id).eq('user_id', userId);
  },

  upsertSteps: async (
    userId: string,
    date: string,
    steps: number,
    source: 'manual' | 'ai' = 'manual'
  ) => {
    const supabase = await getSupabaseClient();
    if (!supabase) return;
    await supabase.from('daily_steps').upsert(
      {
        user_id: userId,
        date,
        steps: Math.max(0, Math.round(steps)),
        source,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'user_id,date' }
    );
  },

  upsertExercise: async (userId: string, ex: ExerciseDef) => {
    const supabase = await getSupabaseClient();
    if (!supabase) return;
    await supabase.from('exercise_catalog').upsert(
      {
        user_id: userId,
        id: ex.id,
        canonical_name: ex.canonicalName,
        muscle_group: ex.muscleGroup,
        equipment: ex.equipment,
        aliases: ex.aliases,
        is_custom: Boolean(ex.isCustom),
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'user_id,id' }
    );
  },

  upsertStrengthSession: async (
    userId: string,
    session: StrengthSession,
    photoBase64?: string
  ): Promise<{ session: StrengthSession; photoUploaded: boolean }> => {
    const supabase = await getSupabaseClient();
    if (!supabase) {
      return {
        session,
        photoUploaded: !session.photoUri || /^https?:\/\//i.test(session.photoUri),
      };
    }

    const upRes = await uploadPhotoWithRetry(
      userId,
      `strength-${session.date}`,
      session.photoUri,
      photoBase64
    );
    const permanentUrl =
      upRes.url ??
      (session.photoUri && /^https?:\/\//i.test(session.photoUri)
        ? session.photoUri
        : undefined);

    const { error } = await supabase.from('strength_sessions').upsert(
      {
        id: session.id,
        user_id: userId,
        date: session.date,
        title: session.title,
        split_day: session.splitDay ?? null,
        exercises: session.exercises,
        total_volume: Math.round(session.totalVolume),
        estimated_calories: Math.round(session.estimatedCalories),
        duration_min: Math.round(session.durationMin),
        linked_entry_id: session.linkedEntryId ?? null,
        photo_url: session.photoUri ? permanentUrl ?? null : null,
        updated_at: session.updatedAt,
      },
      { onConflict: 'id' }
    );
    if (error) throw new Error(error.message);

    const updatedSession: StrengthSession = permanentUrl
      ? { ...session, photoUri: permanentUrl }
      : session;
    return { session: updatedSession, photoUploaded: upRes.uploaded };
  },

  deleteStrengthSession: async (userId: string, id: string) => {
    const supabase = await getSupabaseClient();
    if (!supabase) return;
    await supabase.from('strength_sessions').delete().eq('id', id).eq('user_id', userId);
  },

  upsertWorkoutPlan: async (userId: string, plan: WeeklyWorkoutPlan) => {
    const supabase = await getSupabaseClient();
    if (!supabase) return;
    await supabase.from('workout_plans').upsert(
      {
        user_id: userId,
        schedule: plan.schedule,
        reminder_time: plan.reminderTime,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'user_id' }
    );
  },

  upsertDailyWeight: async (userId: string, date: string, weightKg: number) => {
    const supabase = await getSupabaseClient();
    if (!supabase) return;
    if (weightKg <= 20 || weightKg >= 300) return;
    await supabase.from('daily_weights').upsert(
      {
        user_id: userId,
        date,
        weight_kg: Number(weightKg.toFixed(2)),
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'user_id,date' }
    );
  },

  insertChat: async (userId: string, msg: ChatMessage) => {
    const supabase = await getSupabaseClient();
    if (!supabase) return;
    await supabase.from('chat_messages').upsert(
      {
        id: msg.id,
        user_id: userId,
        role: msg.role,
        content: msg.content,
        created_at: msg.createdAt,
        mode: msg.mode ?? null,
        sources: msg.sources ?? null,
      },
      { onConflict: 'id' }
    );
  },

  clearChats: async (userId: string) => {
    const supabase = await getSupabaseClient();
    if (!supabase) return;
    await supabase.from('chat_messages').delete().eq('user_id', userId);
  },

  upsertProfile: async (userId: string, settings: UserSettings) => {
    const supabase = await getSupabaseClient();
    if (!supabase) return;
    await supabase.from('profiles').upsert(
      {
        id: userId,
        name: settings.name,
        daily_calorie_goal: settings.dailyCalorieGoal,
        protein_goal: settings.proteinGoal,
        carbs_goal: settings.carbsGoal,
        fat_goal: settings.fatGoal,
        macro_split: settings.macroSplit ?? null,
        biometrics: settings.biometrics ?? null,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'id' }
    );
  },

  pushAllLocal: async (
    userId: string,
    payload: {
      entries: LogEntry[];
      diaries: DiaryEntry[];
      chats: ChatMessage[];
      steps: DailyStepsMap;
      catalog?: ExerciseDef[];
      strengthSessions?: StrengthSession[];
      workoutPlan?: WeeklyWorkoutPlan;
      weights?: DailyWeightMap;
      settings: UserSettings;
    }
  ): Promise<{
    updatedEntries: LogEntry[];
    updatedDiaries: DiaryEntry[];
    updatedStrengthSessions: StrengthSession[];
    failedPhotos: number;
  }> => {
    await cloudSync.upsertProfile(userId, payload.settings);
    let failedPhotos = 0;

    // Upload all collections in bounded parallel pools (4 concurrent workers)
    const [entryResults, diaryResults, strengthResults] = await Promise.all([
      runWithConcurrency(payload.entries, 4, async (e) => {
        const res = await cloudSync.upsertEntry(userId, e);
        if (!res.photoUploaded) failedPhotos++;
        return res.entry;
      }),
      runWithConcurrency(payload.diaries, 4, async (d) => {
        const res = await cloudSync.upsertDiary(userId, d);
        if (!res.photoUploaded) failedPhotos++;
        return res.diary;
      }),
      runWithConcurrency(payload.strengthSessions ?? [], 4, async (ss) => {
        const res = await cloudSync.upsertStrengthSession(userId, ss);
        if (!res.photoUploaded) failedPhotos++;
        return res.session;
      }),
    ]);

    const sideTasks: Array<Promise<unknown>> = [
      runWithConcurrency(payload.chats, 6, (c) => cloudSync.insertChat(userId, c)),
      runWithConcurrency(Object.entries(payload.steps), 6, ([date, count]) =>
        cloudSync.upsertSteps(userId, date, count, 'manual')
      ),
    ];
    if (payload.catalog) {
      const relevant = payload.catalog.filter((ex) => ex.isCustom || ex.aliases.length > 0);
      sideTasks.push(
        runWithConcurrency(relevant, 6, (ex) => cloudSync.upsertExercise(userId, ex))
      );
    }
    if (payload.workoutPlan) {
      sideTasks.push(cloudSync.upsertWorkoutPlan(userId, payload.workoutPlan));
    }
    if (payload.weights) {
      sideTasks.push(
        runWithConcurrency(Object.entries(payload.weights), 6, ([date, w]) =>
          cloudSync.upsertDailyWeight(userId, date, w)
        )
      );
    }
    await Promise.all(sideTasks);

    return {
      updatedEntries: entryResults,
      updatedDiaries: diaryResults,
      updatedStrengthSessions: strengthResults,
      failedPhotos,
    };
  },

  deleteMyAccount: async () => {
    const supabase = await getSupabaseClient();
    if (!supabase) throw new Error('Chưa kết nối Supabase.');
    const { error } = await supabase.rpc('delete_my_account');
    if (error) throw new Error(error.message);
    await supabase.auth.signOut().catch(() => {});
  },
};
