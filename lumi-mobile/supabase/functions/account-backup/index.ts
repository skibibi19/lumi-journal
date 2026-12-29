// Supabase Edge Function: account-backup
// Per-account full database snapshot + full image backup into private bucket `lumi-photos-backups`.
// Includes v2.2 strength_sessions, exercise_catalog, workout_plans, daily_weights + AUTO-PRUNE (max 7 backups/user).
// Actions: list | create | restore | export | delete

import { createClient } from 'jsr:@supabase/supabase-js@2';

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

const LIVE_BUCKET = 'lumi-photos';
const BACKUP_BUCKET = 'lumi-photos-backups';
const MAX_BACKUPS_PER_USER = 7;

function jsonRes(body: Record<string, unknown>, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' },
  });
}

interface PhotoManifestItem {
  filename: string;
  source_path: string;
  backup_path: string;
  size: number;
}

async function listAllUserFiles(
  admin: ReturnType<typeof createClient>,
  bucket: string,
  prefix: string
): Promise<Array<{ name: string; size: number }>> {
  const results: Array<{ name: string; size: number }> = [];
  let offset = 0;
  const limit = 100;

  while (true) {
    const { data, error } = await admin.storage.from(bucket).list(prefix, {
      limit,
      offset,
      sortBy: { column: 'name', order: 'asc' },
    });
    if (error || !data || data.length === 0) break;
    for (const obj of data) {
      if (!obj.name || obj.name === '.emptyFolderPlaceholder') continue;
      const meta = (obj.metadata ?? {}) as Record<string, unknown>;
      if (obj.id) {
        results.push({
          name: obj.name,
          size: Number(meta.size ?? meta.contentLength ?? 0),
        });
      }
    }
    if (data.length < limit) break;
    offset += limit;
  }
  return results;
}

/** Auto-prune: keep only the newest MAX_BACKUPS_PER_USER backups per user (DB rows + Storage objects). */
async function pruneOldBackups(
  admin: ReturnType<typeof createClient>,
  userId: string
): Promise<number> {
  const { data: allRows, error } = await admin
    .from('account_backups')
    .select('id, photo_manifest, created_at')
    .eq('user_id', userId)
    .order('created_at', { ascending: false });

  if (error || !Array.isArray(allRows) || allRows.length <= MAX_BACKUPS_PER_USER) {
    return 0;
  }

  const toDelete = allRows.slice(MAX_BACKUPS_PER_USER);
  let pruned = 0;

  for (const row of toDelete) {
    if (Array.isArray(row.photo_manifest) && row.photo_manifest.length > 0) {
      const paths = (row.photo_manifest as PhotoManifestItem[])
        .map((p) => p.backup_path)
        .filter(Boolean);
      if (paths.length > 0) {
        await admin.storage.from(BACKUP_BUCKET).remove(paths).catch(() => {});
      }
    }
    const { error: delErr } = await admin
      .from('account_backups')
      .delete()
      .eq('id', row.id)
      .eq('user_id', userId);
    if (!delErr) pruned++;
  }
  return pruned;
}

async function createAccountBackup(
  admin: ReturnType<typeof createClient>,
  userId: string,
  backupType: 'manual' | 'auto' | 'pre_restore',
  label?: string
) {
  const backupId = crypto.randomUUID();

  // 1. Snapshot every user-owned table (core + v2.2 strength/catalog/plans/weights)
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
    admin.from('profiles').select('*').eq('id', userId).maybeSingle(),
    admin.from('log_entries').select('*').eq('user_id', userId).order('created_at', { ascending: false }),
    admin.from('diary_entries').select('*').eq('user_id', userId).order('date', { ascending: false }),
    admin.from('chat_messages').select('*').eq('user_id', userId).order('created_at', { ascending: true }),
    admin.from('daily_steps').select('*').eq('user_id', userId).order('date', { ascending: false }),
    admin.from('exercise_catalog').select('*').eq('user_id', userId),
    admin.from('strength_sessions').select('*').eq('user_id', userId).order('date', { ascending: false }),
    admin.from('workout_plans').select('*').eq('user_id', userId).maybeSingle(),
    admin.from('daily_weights').select('*').eq('user_id', userId).order('date', { ascending: false }),
  ]);

  if (entriesRes.error) throw new Error(`entries: ${entriesRes.error.message}`);
  if (diariesRes.error) throw new Error(`diaries: ${diariesRes.error.message}`);
  if (chatsRes.error) throw new Error(`chats: ${chatsRes.error.message}`);
  if (stepsRes.error) throw new Error(`steps: ${stepsRes.error.message}`);

  const profile = profileRes.data ?? null;
  const entries = entriesRes.data ?? [];
  const diaries = diariesRes.data ?? [];
  const chats = chatsRes.data ?? [];
  const steps = stepsRes.data ?? [];
  const exerciseCatalog = catalogRes.data ?? [];
  const strengthSessions = strengthRes.data ?? [];
  const workoutPlan = planRes.data ?? null;
  const dailyWeights = weightsRes.data ?? [];

  // 2. Copy all live photos for this user into private backup bucket
  const liveFiles = await listAllUserFiles(admin, LIVE_BUCKET, userId);
  const manifest: PhotoManifestItem[] = [];
  let totalBytes = 0;

  for (const file of liveFiles) {
    const sourcePath = `${userId}/${file.name}`;
    const backupPath = `${userId}/${backupId}/${file.name}`;
    try {
      const { data: blob, error: dlErr } = await admin.storage
        .from(LIVE_BUCKET)
        .download(sourcePath);
      if (dlErr || !blob) continue;

      const bytes = new Uint8Array(await blob.arrayBuffer());
      if (bytes.byteLength === 0) continue;

      const { error: upErr } = await admin.storage
        .from(BACKUP_BUCKET)
        .upload(backupPath, bytes, {
          contentType: blob.type || 'image/jpeg',
          upsert: true,
        });
      if (upErr) continue;

      manifest.push({
        filename: file.name,
        source_path: sourcePath,
        backup_path: backupPath,
        size: bytes.byteLength,
      });
      totalBytes += bytes.byteLength;
    } catch {
      // Skip individual transient error while preserving rest of backup
    }
  }

  // 3. Persist snapshot row in public.account_backups
  const snapshot = {
    version: 3,
    created_at: new Date().toISOString(),
    user_id: userId,
    profile,
    log_entries: entries,
    diary_entries: diaries,
    chat_messages: chats,
    daily_steps: steps,
    exercise_catalog: exerciseCatalog,
    strength_sessions: strengthSessions,
    workout_plan: workoutPlan,
    daily_weights: dailyWeights,
  };

  const { data: inserted, error: insErr } = await admin
    .from('account_backups')
    .insert({
      id: backupId,
      user_id: userId,
      backup_type: backupType,
      label: label ?? null,
      snapshot,
      photo_manifest: manifest,
      entry_count: entries.length,
      diary_count: diaries.length,
      chat_count: chats.length,
      step_days_count: steps.length,
      photo_count: manifest.length,
      total_photo_bytes: totalBytes,
    })
    .select('id, backup_type, label, entry_count, diary_count, chat_count, step_days_count, photo_count, total_photo_bytes, created_at')
    .single();

  if (insErr) throw new Error(`insert backup: ${insErr.message}`);

  // 4. Enforce rolling cap (max 7 backups per user)
  const prunedCount = await pruneOldBackups(admin, userId);

  return { backup: inserted, prunedCount };
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: CORS_HEADERS });
  }

  try {
    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const anonKey = Deno.env.get('SUPABASE_ANON_KEY')!;
    const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;

    const authHeader = req.headers.get('Authorization');
    if (!authHeader) {
      return jsonRes({ error: 'Thiếu Authorization token.' }, 401);
    }

    const userClient = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: authHeader } },
    });
    const { data: userData, error: userErr } = await userClient.auth.getUser();
    if (userErr || !userData?.user) {
      return jsonRes({ error: 'Chưa đăng nhập hoặc phiên hết hạn.' }, 401);
    }
    const userId = userData.user.id;
    const admin = createClient(supabaseUrl, serviceKey);

    const payload = (await req.json().catch(() => ({}))) as {
      action?: string;
      backupId?: string;
      backupType?: 'manual' | 'auto';
      label?: string;
    };
    const action = payload.action ?? 'list';

    if (action === 'list') {
      const { data, error } = await admin
        .from('account_backups')
        .select('id, backup_type, label, entry_count, diary_count, chat_count, step_days_count, photo_count, total_photo_bytes, created_at')
        .eq('user_id', userId)
        .order('created_at', { ascending: false })
        .limit(MAX_BACKUPS_PER_USER + 5);
      if (error) return jsonRes({ error: error.message }, 500);
      return jsonRes({ backups: data ?? [], maxRetained: MAX_BACKUPS_PER_USER });
    }

    if (action === 'create') {
      const bType = payload.backupType === 'auto' ? 'auto' : 'manual';
      const { backup, prunedCount } = await createAccountBackup(admin, userId, bType, payload.label);
      return jsonRes({ backup, prunedCount, maxRetained: MAX_BACKUPS_PER_USER });
    }

    if (action === 'restore') {
      const backupId = (payload.backupId ?? '').trim();
      if (!backupId) return jsonRes({ error: 'Thiếu backupId.' }, 400);

      const { data: target, error: getErr } = await admin
        .from('account_backups')
        .select('*')
        .eq('id', backupId)
        .eq('user_id', userId)
        .single();
      if (getErr || !target) return jsonRes({ error: 'Không tìm thấy bản backup.' }, 404);

      // 1. Safety pre-restore snapshot
      await createAccountBackup(admin, userId, 'pre_restore', `Trước khi khôi phục ${backupId.slice(0, 8)}`);

      // 2. Restore backed-up images into live bucket
      const manifest = (Array.isArray(target.photo_manifest) ? target.photo_manifest : []) as PhotoManifestItem[];
      let restoredPhotos = 0;
      for (const item of manifest) {
        try {
          const { data: blob, error: dlErr } = await admin.storage
            .from(BACKUP_BUCKET)
            .download(item.backup_path);
          if (dlErr || !blob) continue;
          const bytes = new Uint8Array(await blob.arrayBuffer());
          const { error: upErr } = await admin.storage
            .from(LIVE_BUCKET)
            .upload(item.source_path, bytes, {
              contentType: blob.type || 'image/jpeg',
              upsert: true,
            });
          if (!upErr) restoredPhotos++;
        } catch {
          // continue restoring other photos
        }
      }

      // 3. Upsert DB rows from snapshot
      const snap = (target.snapshot ?? {}) as Record<string, unknown>;
      if (snap.profile && typeof snap.profile === 'object') {
        await admin.from('profiles').upsert({ ...(snap.profile as Record<string, unknown>), id: userId }, { onConflict: 'id' });
      }
      const entries = (Array.isArray(snap.log_entries) ? snap.log_entries : []) as Array<Record<string, unknown>>;
      if (entries.length > 0) {
        await admin.from('log_entries').upsert(
          entries.map((r) => ({ ...r, user_id: userId })),
          { onConflict: 'id' }
        );
      }
      const diaries = (Array.isArray(snap.diary_entries) ? snap.diary_entries : []) as Array<Record<string, unknown>>;
      if (diaries.length > 0) {
        await admin.from('diary_entries').upsert(
          diaries.map((r) => ({ ...r, user_id: userId })),
          { onConflict: 'user_id,date' }
        );
      }
      const chats = (Array.isArray(snap.chat_messages) ? snap.chat_messages : []) as Array<Record<string, unknown>>;
      if (chats.length > 0) {
        await admin.from('chat_messages').upsert(
          chats.map((r) => ({ ...r, user_id: userId })),
          { onConflict: 'id' }
        );
      }
      const steps = (Array.isArray(snap.daily_steps) ? snap.daily_steps : []) as Array<Record<string, unknown>>;
      if (steps.length > 0) {
        await admin.from('daily_steps').upsert(
          steps.map((r) => ({ ...r, user_id: userId })),
          { onConflict: 'user_id,date' }
        );
      }
      const catalog = (Array.isArray(snap.exercise_catalog) ? snap.exercise_catalog : []) as Array<Record<string, unknown>>;
      if (catalog.length > 0) {
        await admin.from('exercise_catalog').upsert(
          catalog.map((r) => ({ ...r, user_id: userId })),
          { onConflict: 'user_id,id' }
        );
      }
      const strength = (Array.isArray(snap.strength_sessions) ? snap.strength_sessions : []) as Array<Record<string, unknown>>;
      if (strength.length > 0) {
        await admin.from('strength_sessions').upsert(
          strength.map((r) => ({ ...r, user_id: userId })),
          { onConflict: 'id' }
        );
      }
      if (snap.workout_plan && typeof snap.workout_plan === 'object') {
        await admin.from('workout_plans').upsert(
          { ...(snap.workout_plan as Record<string, unknown>), user_id: userId },
          { onConflict: 'user_id' }
        );
      }
      const weights = (Array.isArray(snap.daily_weights) ? snap.daily_weights : []) as Array<Record<string, unknown>>;
      if (weights.length > 0) {
        await admin.from('daily_weights').upsert(
          weights.map((r) => ({ ...r, user_id: userId })),
          { onConflict: 'user_id,date' }
        );
      }

      return jsonRes({
        restored: true,
        restoredPhotos,
        entryCount: entries.length,
        diaryCount: diaries.length,
      });
    }

    if (action === 'export') {
      const backupId = (payload.backupId ?? '').trim();
      if (!backupId) return jsonRes({ error: 'Thiếu backupId.' }, 400);

      const { data: target, error: getErr } = await admin
        .from('account_backups')
        .select('*')
        .eq('id', backupId)
        .eq('user_id', userId)
        .single();
      if (getErr || !target) return jsonRes({ error: 'Không tìm thấy bản backup.' }, 404);

      const manifest = (Array.isArray(target.photo_manifest) ? target.photo_manifest : []) as PhotoManifestItem[];
      const signedPhotos: Array<{ filename: string; backup_path: string; size: number; signed_url: string | null }> = [];

      for (const item of manifest) {
        const { data: sData } = await admin.storage
          .from(BACKUP_BUCKET)
          .createSignedUrl(item.backup_path, 3600);
        signedPhotos.push({
          filename: item.filename,
          backup_path: item.backup_path,
          size: item.size,
          signed_url: sData?.signedUrl ?? null,
        });
      }

      return jsonRes({
        id: target.id,
        created_at: target.created_at,
        backup_type: target.backup_type,
        snapshot: target.snapshot,
        photos: signedPhotos,
      });
    }

    if (action === 'delete') {
      const backupId = (payload.backupId ?? '').trim();
      if (!backupId) return jsonRes({ error: 'Thiếu backupId.' }, 400);

      const { data: target } = await admin
        .from('account_backups')
        .select('photo_manifest')
        .eq('id', backupId)
        .eq('user_id', userId)
        .maybeSingle();

      if (target && Array.isArray(target.photo_manifest) && target.photo_manifest.length > 0) {
        const paths = (target.photo_manifest as PhotoManifestItem[]).map((p) => p.backup_path);
        await admin.storage.from(BACKUP_BUCKET).remove(paths).catch(() => {});
      }

      await admin.from('account_backups').delete().eq('id', backupId).eq('user_id', userId);
      return jsonRes({ deleted: true });
    }

    return jsonRes({ error: 'Action không hợp lệ.' }, 400);
  } catch (err) {
    return jsonRes(
      { error: err instanceof Error ? err.message : 'Lỗi máy chủ backup.' },
      500
    );
  }
});
