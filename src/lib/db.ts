import type { ChatMessage, DiaryEntry, LogEntry, UserSettings } from '../types';

const DB_NAME = 'lumi-personal-db';
const DB_VERSION = 1;

const STORES = {
  entries: 'entries',
  diaries: 'diaries',
  chats: 'chats',
  meta: 'meta',
} as const;

export const DEFAULT_SETTINGS: UserSettings = {
  name: 'Bạn',
  dailyCalorieGoal: 2000,
  proteinGoal: 110,
  carbsGoal: 230,
  fatGoal: 65,
  geminiApiKey: '',
};

let dbPromise: Promise<IDBDatabase> | null = null;

function openDB(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORES.entries)) {
        db.createObjectStore(STORES.entries, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORES.diaries)) {
        db.createObjectStore(STORES.diaries, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORES.chats)) {
        db.createObjectStore(STORES.chats, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORES.meta)) {
        db.createObjectStore(STORES.meta, { keyPath: 'key' });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
  return dbPromise;
}

async function getAll<T>(storeName: string): Promise<T[]> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readonly');
    const req = tx.objectStore(storeName).getAll();
    req.onsuccess = () => resolve(req.result as T[]);
    req.onerror = () => reject(req.error);
  });
}

async function putItem<T>(storeName: string, value: T): Promise<void> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readwrite');
    tx.objectStore(storeName).put(value);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

async function deleteItem(storeName: string, id: string): Promise<void> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readwrite');
    tx.objectStore(storeName).delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

async function clearStore(storeName: string): Promise<void> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readwrite');
    tx.objectStore(storeName).clear();
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function getMeta<T>(key: string): Promise<T | undefined> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORES.meta, 'readonly');
    const req = tx.objectStore(STORES.meta).get(key);
    req.onsuccess = () => resolve(req.result?.value as T | undefined);
    req.onerror = () => reject(req.error);
  });
}

export async function setMeta<T>(key: string, value: T): Promise<void> {
  await putItem(STORES.meta, { key, value });
}

export const dbApi = {
  getEntries: () => getAll<LogEntry>(STORES.entries),
  saveEntry: (entry: LogEntry) => putItem(STORES.entries, entry),
  deleteEntry: (id: string) => deleteItem(STORES.entries, id),

  getDiaries: () => getAll<DiaryEntry>(STORES.diaries),
  saveDiary: (diary: DiaryEntry) => putItem(STORES.diaries, diary),
  deleteDiary: (id: string) => deleteItem(STORES.diaries, id),

  getChats: () => getAll<ChatMessage>(STORES.chats),
  saveChat: (msg: ChatMessage) => putItem(STORES.chats, msg),
  clearChats: () => clearStore(STORES.chats),

  getSettings: async (): Promise<UserSettings> => {
    const saved = await getMeta<Partial<UserSettings>>('settings');
    return { ...DEFAULT_SETTINGS, ...(saved ?? {}) };
  },
  saveSettings: (settings: UserSettings) => setMeta('settings', settings),

  isSeeded: async (): Promise<boolean> => {
    return Boolean(await getMeta<boolean>('seeded'));
  },
  markSeeded: () => setMeta('seeded', true),

  exportAll: async () => {
    const [entries, diaries, chats, settings] = await Promise.all([
      getAll<LogEntry>(STORES.entries),
      getAll<DiaryEntry>(STORES.diaries),
      getAll<ChatMessage>(STORES.chats),
      dbApi.getSettings(),
    ]);
    return {
      version: 1,
      exportedAt: new Date().toISOString(),
      entries,
      diaries,
      chats,
      settings: { ...settings, geminiApiKey: '' }, // never export API key
    };
  },

  replaceAll: async (payload: {
    entries: LogEntry[];
    diaries: DiaryEntry[];
    chats?: ChatMessage[];
    settings?: Partial<UserSettings>;
  }) => {
    await Promise.all([
      clearStore(STORES.entries),
      clearStore(STORES.diaries),
      clearStore(STORES.chats),
    ]);
    for (const e of payload.entries ?? []) await putItem(STORES.entries, e);
    for (const d of payload.diaries ?? []) await putItem(STORES.diaries, d);
    for (const c of payload.chats ?? []) await putItem(STORES.chats, c);
    if (payload.settings) {
      const current = await dbApi.getSettings();
      await dbApi.saveSettings({
        ...current,
        ...payload.settings,
        geminiApiKey: current.geminiApiKey,
      });
    }
    await dbApi.markSeeded();
  },
};
