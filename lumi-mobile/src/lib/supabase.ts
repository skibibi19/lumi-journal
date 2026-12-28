import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';

export interface SupabaseConfig {
  url: string;
  anonKey: string;
}

const CFG_KEY = 'lumi_supabase_config_v1';

let cachedClient: SupabaseClient | null = null;
let cachedKey = '';

export async function getSupabaseConfig(): Promise<SupabaseConfig> {
  const envUrl = process.env.EXPO_PUBLIC_SUPABASE_URL?.trim() ?? '';
  const envKey = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY?.trim() ?? '';
  if (envUrl && envKey) {
    return { url: envUrl, anonKey: envKey };
  }
  try {
    const raw = await AsyncStorage.getItem(CFG_KEY);
    if (!raw) return { url: '', anonKey: '' };
    const parsed = JSON.parse(raw) as Partial<SupabaseConfig>;
    return {
      url: parsed.url?.trim() ?? '',
      anonKey: parsed.anonKey?.trim() ?? '',
    };
  } catch {
    return { url: '', anonKey: '' };
  }
}

export async function saveSupabaseConfig(cfg: SupabaseConfig): Promise<void> {
  const clean: SupabaseConfig = {
    url: cfg.url.trim().replace(/\/+$/, ''),
    anonKey: cfg.anonKey.trim(),
  };
  await AsyncStorage.setItem(CFG_KEY, JSON.stringify(clean));
  cachedClient = null;
  cachedKey = '';
}

export async function getSupabaseClient(): Promise<SupabaseClient | null> {
  const cfg = await getSupabaseConfig();
  if (!cfg.url || !cfg.anonKey || !cfg.url.startsWith('http')) {
    return null;
  }
  const fingerprint = `${cfg.url}|${cfg.anonKey}`;
  if (cachedClient && cachedKey === fingerprint) {
    return cachedClient;
  }
  cachedClient = createClient(cfg.url, cfg.anonKey, {
    auth: {
      storage: AsyncStorage,
      autoRefreshToken: true,
      persistSession: true,
      detectSessionInUrl: false,
    },
  });
  cachedKey = fingerprint;
  return cachedClient;
}
