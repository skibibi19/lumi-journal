import { getSupabaseClient } from './supabase';

export interface AccountBackupMeta {
  id: string;
  backup_type: 'manual' | 'auto' | 'pre_restore';
  label: string | null;
  entry_count: number;
  diary_count: number;
  chat_count: number;
  step_days_count: number;
  photo_count: number;
  total_photo_bytes: number;
  created_at: string;
}

export interface ExportedBackupPayload {
  id: string;
  created_at: string;
  backup_type: string;
  snapshot: Record<string, unknown>;
  photos: Array<{
    filename: string;
    backup_path: string;
    size: number;
    signed_url: string | null;
  }>;
}

async function invokeBackup(body: Record<string, unknown>) {
  const supabase = await getSupabaseClient();
  if (!supabase) throw new Error('Chưa kết nối tài khoản Supabase.');
  const { data, error } = await supabase.functions.invoke('account-backup', { body });
  if (error) throw new Error(error.message || 'Không gọi được dịch vụ Backup.');
  const payload = (data ?? {}) as Record<string, unknown>;
  if (payload.error) throw new Error(String(payload.error));
  return payload;
}

export const backupService = {
  list: async (): Promise<AccountBackupMeta[]> => {
    const data = await invokeBackup({ action: 'list' });
    return Array.isArray(data.backups) ? (data.backups as AccountBackupMeta[]) : [];
  },

  create: async (
    backupType: 'manual' | 'auto' = 'manual',
    label?: string
  ): Promise<AccountBackupMeta> => {
    const data = await invokeBackup({ action: 'create', backupType, label });
    return data.backup as AccountBackupMeta;
  },

  restore: async (
    backupId: string
  ): Promise<{ restored: boolean; restoredPhotos: number; entryCount: number; diaryCount: number }> => {
    const data = await invokeBackup({ action: 'restore', backupId });
    return {
      restored: Boolean(data.restored),
      restoredPhotos: Number(data.restoredPhotos ?? 0),
      entryCount: Number(data.entryCount ?? 0),
      diaryCount: Number(data.diaryCount ?? 0),
    };
  },

  exportWithSignedPhotos: async (backupId: string): Promise<ExportedBackupPayload> => {
    const data = await invokeBackup({ action: 'export', backupId });
    return data as unknown as ExportedBackupPayload;
  },

  remove: async (backupId: string): Promise<void> => {
    await invokeBackup({ action: 'delete', backupId });
  },
};
