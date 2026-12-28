import type {
  Biometrics,
  ChatMessage,
  DailyStepsMap,
  DiaryEntry,
  LogEntry,
  MacroSplit,
  UserSettings,
  WorkoutMetrics,
} from '../types';
import { getSupabaseClient } from './supabase';

const PHOTO_BUCKET = 'lumi-photos';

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
    photo_url: photoUrl ?? entry.photoUri ?? null,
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

async function maybeUploadPhoto(
  userId: string,
  entryId: string,
  uri?: string
): Promise<string | undefined> {
  if (!uri) return undefined;
  if (/^https?:\/\//i.test(uri)) return uri;

  const supabase = await getSupabaseClient();
  if (!supabase) return uri;

  try {
    const res = await fetch(uri);
    const buffer = await res.arrayBuffer();
    const path = `${userId}/${entryId}.jpg`;
    const { error } = await supabase.storage
      .from(PHOTO_BUCKET)
      .upload(path, buffer, { contentType: 'image/jpeg', upsert: true });

    if (error) return uri;
    const { data } = supabase.storage.from(PHOTO_BUCKET).getPublicUrl(path);
    return data.publicUrl;
  } catch {
    return uri;
  }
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

    const [profileRes, entriesRes, diariesRes, chatsRes, stepsRes] = await Promise.all([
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
      supabase
        .from('daily_steps')
        .select('date, steps')
        .eq('user_id', userId),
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
    };
  },

  upsertEntry: async (userId: string, entry: LogEntry): Promise<LogEntry> => {
    const supabase = await getSupabaseClient();
    if (!supabase) return entry;
    const remotePhoto = await maybeUploadPhoto(userId, entry.id, entry.photoUri);
    const { error } = await supabase
      .from('log_entries')
      .upsert(toDbEntry(entry, userId, remotePhoto), { onConflict: 'id' });
    if (error) throw new Error(error.message);
    return remotePhoto && remotePhoto !== entry.photoUri
      ? { ...entry, photoUri: remotePhoto }
      : entry;
  },

  deleteEntry: async (userId: string, id: string) => {
    const supabase = await getSupabaseClient();
    if (!supabase) return;
    await supabase.from('log_entries').delete().eq('id', id).eq('user_id', userId);
  },

  upsertDiary: async (userId: string, diary: DiaryEntry) => {
    const supabase = await getSupabaseClient();
    if (!supabase) return;
    await supabase.from('diary_entries').upsert(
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
      },
      { onConflict: 'user_id,date' }
    );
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
      settings: UserSettings;
    }
  ) => {
    await cloudSync.upsertProfile(userId, payload.settings);
    for (const e of payload.entries) {
      await cloudSync.upsertEntry(userId, e);
    }
    for (const d of payload.diaries) {
      await cloudSync.upsertDiary(userId, d);
    }
    for (const c of payload.chats) {
      await cloudSync.insertChat(userId, c);
    }
    for (const [date, count] of Object.entries(payload.steps)) {
      await cloudSync.upsertSteps(userId, date, count, 'manual');
    }
  },

  deleteMyAccount: async () => {
    const supabase = await getSupabaseClient();
    if (!supabase) throw new Error('Chưa kết nối Supabase.');
    const { error } = await supabase.rpc('delete_my_account');
    if (error) throw new Error(error.message);
    await supabase.auth.signOut().catch(() => {});
  },
};
