import type { LogEntry } from '../types';
import { getSupabaseClient } from './supabase';

export interface StravaStatus {
  configured: boolean;
  connected: boolean;
  athleteName: string | null;
  athleteId: number | null;
  updatedAt: string | null;
}

async function invokeStrava(body: Record<string, unknown>) {
  const supabase = await getSupabaseClient();
  if (!supabase) throw new Error('Chưa kết nối tài khoản Supabase.');
  const { data, error } = await supabase.functions.invoke('strava-sync', { body });
  if (error) {
    throw new Error(error.message || 'Không gọi được dịch vụ Strava Sync.');
  }
  const payload = (data ?? {}) as Record<string, unknown>;
  if (payload.error) {
    const err = String(payload.message || payload.error);
    throw new Error(err);
  }
  return payload;
}

function fromSyncedRow(row: Record<string, unknown>): LogEntry {
  return {
    id: String(row.id),
    type: 'workout',
    date: String(row.date),
    createdAt: String(row.created_at),
    title: String(row.title),
    note: row.note ? String(row.note) : undefined,
    accentBg1: row.accent_bg1 ? String(row.accent_bg1) : undefined,
    accentBg2: row.accent_bg2 ? String(row.accent_bg2) : undefined,
    accentEmoji: row.accent_emoji ? String(row.accent_emoji) : undefined,
    calories: row.calories !== undefined ? Number(row.calories) : undefined,
    workout: (row.workout as LogEntry['workout']) ?? undefined,
    isFavorite: Boolean(row.is_favorite),
  };
}

export const stravaService = {
  getStatus: async (): Promise<StravaStatus> => {
    const data = await invokeStrava({ action: 'status' });
    return {
      configured: Boolean(data.configured),
      connected: Boolean(data.connected),
      athleteName: data.athleteName ? String(data.athleteName) : null,
      athleteId: data.athleteId ? Number(data.athleteId) : null,
      updatedAt: data.updatedAt ? String(data.updatedAt) : null,
    };
  },

  getAuthUrl: async (redirectUri?: string): Promise<string> => {
    const data = await invokeStrava({ action: 'auth_url', redirectUri });
    return String(data.url);
  },

  exchangeCode: async (code: string): Promise<{ athleteName: string }> => {
    const data = await invokeStrava({ action: 'exchange', code });
    return { athleteName: String(data.athleteName ?? 'Strava Athlete') };
  },

  syncActivities: async (daysBack = 14): Promise<{ syncedCount: number; entries: LogEntry[] }> => {
    const data = await invokeStrava({ action: 'sync', daysBack });
    const rows = Array.isArray(data.entries)
      ? (data.entries as Array<Record<string, unknown>>).map(fromSyncedRow)
      : [];
    return {
      syncedCount: Number(data.syncedCount ?? rows.length),
      entries: rows,
    };
  },

  disconnect: async (): Promise<void> => {
    await invokeStrava({ action: 'disconnect' });
  },
};
