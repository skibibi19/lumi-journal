import type {
  AIModelProfile,
  CardioMetrics,
  CoachMemory,
  DailyWeightMap,
  DaySplitPlan,
  DiaryEntry,
  ExerciseDef,
  LogEntry,
  SportType,
  StrengthSession,
  UserSettings,
  WeekdayKey,
  WeeklyWorkoutPlan,
} from '../types';
import { matchExerciseByAlias, suggestExercises } from './exerciseCatalog';
import { shiftDateKey } from './dateUtils';
import { computeDailyTargets } from './tdee';
import { matchLocalFood } from './vietnameseFoods';
import {
  normalizeClipExercises,
  resolveClipMediaResolution,
  type RawClipExerciseInput,
  type VideoClipAnalysisResult,
  type VideoClipDetailMode,
  type VideoClipFormFix,
  type VideoClipMode,
} from './videoClipHelpers';

export interface EstimatedWorkoutResult {
  sport: SportType;
  title: string;
  durationMin: number;
  distanceKm?: number;
  pace?: string;
  avgHr?: number;
  maxHr?: number;
  caloriesBurned: number;
  note: string;
  usedLiveAI: boolean;
}

export interface EstimatedMealResult {
  title: string;
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
  note: string;
  usedLiveAI: boolean;
  modelUsed?: string;
}

export interface AIResponseResult {
  text: string;
  sources: Array<{ title: string; uri: string }>;
  usedLiveAI: boolean;
  modelUsed?: string;
}

interface GeminiPart {
  text?: string;
  thought?: boolean;
}

const API_BASE = 'https://generativelanguage.googleapis.com/v1beta';
const modelListCache = new Map<string, string[]>();

export type AITaskTier = 'fast' | 'balanced' | 'deep';

let activeAIProfile: AIModelProfile = 'auto';

export function configureAIService(opts: { profile?: AIModelProfile }): void {
  if (opts.profile === 'auto' || opts.profile === 'fast' || opts.profile === 'deep') {
    activeAIProfile = opts.profile;
  }
}

export function getActiveAIProfile(): AIModelProfile {
  return activeAIProfile;
}

export function resolveEffectiveTier(
  requested: AITaskTier,
  profile: AIModelProfile = activeAIProfile
): AITaskTier {
  if (profile === 'fast') return 'fast';
  if (profile === 'deep') return requested === 'fast' ? 'balanced' : 'deep';
  return requested;
}

export function isAbortOrTimeoutError(err: unknown): boolean {
  if (!err) return false;
  const name = err instanceof Error ? err.name : '';
  const msg = err instanceof Error ? err.message : String(err);
  return (
    name === 'AbortError' ||
    /abort|cancel(?:ed|led)?|timed?\s*out|timeout|quá thời gian/i.test(msg)
  );
}

function isRetryableStatus(status: number): boolean {
  return status === 503 || status === 429 || status === 404 || status === 500 || status === 504;
}

async function extractGeminiError(res: Response): Promise<{ status: number; message: string; raw: string }> {
  let detail = '';
  try {
    const json = await res.json();
    detail = json?.error?.message || json?.error?.status || '';
  } catch {
    try {
      detail = await res.text();
    } catch {
      detail = '';
    }
  }
  const cleanDetail = detail.trim();
  let message = cleanDetail
    ? `Gemini API lỗi (HTTP ${res.status}): ${cleanDetail}`
    : `Gemini API lỗi (HTTP ${res.status}).`;

  if (res.status === 400 && /api key/i.test(cleanDetail)) {
    message = `API Key không hợp lệ (${res.status}): ${cleanDetail}`;
  } else if (res.status === 403) {
    message = `API Key bị từ chối quyền (${res.status}): ${cleanDetail || 'Kiểm tra giới hạn key trên Google AI Studio.'}`;
  } else if (res.status === 429) {
    message = `Tạm hết lượt miễn phí (${res.status}). Thử lại sau vài giây hoặc chuyển sang model nhẹ hơn.`;
  } else if (res.status === 503) {
    message = `Máy chủ Google đang quá tải tạm thời (503). Đã thử các model dự phòng nhưng đều bận.`;
  } else if (res.status === 404) {
    message = `Model không tồn tại hoặc chưa mở cho key này (404).`;
  }
  return { status: res.status, message, raw: cleanDetail };
}

function isSuitableTextModel(name: string): boolean {
  const lower = name.toLowerCase();
  if (!lower.startsWith('models/gemini')) return false;
  const blocked = [
    'embedding',
    'imagen',
    'image',
    'veo',
    'tts',
    'audio',
    'live',
    'robotics',
    'computer-use',
    'aqa',
    'dialog',
    'thinking-exp',
  ];
  return !blocked.some((b) => lower.includes(b));
}

/**
 * Fetch wrapper with strict AbortController timeout so mobile network stalls
 * never freeze spinners, normalizing iOS NSURLSession "Fetch request has been canceled".
 */
async function fetchWithTimeout(
  url: string,
  init: RequestInit | undefined,
  timeoutMs: number
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } catch (err) {
    if (isAbortOrTimeoutError(err)) {
      const e = new Error(
        `Kết nối Gemini quá thời gian chờ (${Math.round(timeoutMs / 1000)}s).`
      );
      e.name = 'AbortError';
      throw e;
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * v3.3.1 Smart 3-Tier Model Router:
 * - 'fast': Flash-Lite / newest Flash first (sub-2s meal, OCR, omni parsing).
 * - 'balanced': Latest non-lite Flash first (Gemini 3.x Flash > 2.5 Flash for Chat, Vision, Audio).
 * - 'deep': Latest Pro & top non-lite Flash first (complex hybrid workout plans & deep coaching).
 */
export function rankGeminiModels(
  modelNames: string[],
  tierOrPreferNonLite: AITaskTier | boolean = 'balanced'
): string[] {
  const tier: AITaskTier =
    typeof tierOrPreferNonLite === 'boolean'
      ? tierOrPreferNonLite
        ? 'balanced'
        : 'fast'
      : tierOrPreferNonLite;

  const unique = Array.from(
    new Set(
      modelNames
        .filter(isSuitableTextModel)
        .map((n) => n.replace(/^models\//, ''))
    )
  );

  const score = (id: string): number => {
    const lower = id.toLowerCase();
    let s = 0;

    // Parse generation version (e.g. gemini-3.5 -> major 3, minor 5; gemini-2.5 -> major 2, minor 5)
    const match = lower.match(/gemini-(\d+)(?:\.(\d+))?/);
    const major = match ? Number(match[1]) : 2;
    const minor = match ? Number(match[2] ?? 0) : 0;
    s += major * 22 + minor * 3.5;

    const isLite = lower.includes('flash-lite');
    const isFlash = lower.includes('flash') && !isLite;
    const isPro = lower.includes('pro');

    if (tier === 'fast') {
      if (isLite) s += 125;
      else if (isFlash) s += 112;
      else if (isPro) s -= 45;
    } else if (tier === 'balanced') {
      if (isFlash) s += 125;
      else if (isLite) s += 88;
      else if (isPro) s += 68;
    } else {
      // 'deep' tier: prioritize Pro & latest flagship Flash (with Flash as fast failover!)
      if (isPro) s += 130;
      else if (isFlash) s += 120;
      else if (isLite) s += 60;
    }

    // Do NOT harshly penalize Gemini 3+ preview releases (they are current flagship endpoints!)
    if (lower.includes('exp')) s -= 28;
    else if (lower.includes('preview') && major < 3) s -= 25;
    else if (lower.includes('preview')) s -= 3;
    if (lower.includes('latest')) s += 5;

    return s;
  };

  unique.sort((a, b) => score(b) - score(a));
  return unique.slice(0, 6);
}

async function resolveGeminiModels(
  apiKey: string,
  tier: AITaskTier = 'balanced'
): Promise<string[]> {
  const key = apiKey.trim();
  const cached = modelListCache.get(key);
  if (cached && cached.length > 0) {
    return rankGeminiModels(
      cached.map((m) => `models/${m}`),
      tier
    );
  }

  const res = await fetchWithTimeout(
    `${API_BASE}/models?key=${encodeURIComponent(key)}`,
    undefined,
    12000
  );
  if (!res.ok) {
    throw new Error((await extractGeminiError(res)).message);
  }
  const json = await res.json();
  const models: Array<{ name?: string; supportedGenerationMethods?: string[] }> =
    json?.models ?? [];

  const supported = models
    .filter((m) => m.name && m.supportedGenerationMethods?.includes('generateContent'))
    .map((m) => m.name as string);

  const rawTextList = supported
    .filter(isSuitableTextModel)
    .map((n) => n.replace(/^models\//, ''));
  const fallback = ['gemini-3-flash-preview', 'gemini-2.5-flash', 'gemini-2.5-flash-lite'];
  const saved = rawTextList.length > 0 ? Array.from(new Set(rawTextList)) : fallback;
  modelListCache.set(key, saved);
  return rankGeminiModels(
    saved.map((m) => `models/${m}`),
    tier
  );
}

function isGemini3OrNewer(modelId: string): boolean {
  const m = modelId.toLowerCase().match(/gemini-(\d+)/);
  return Boolean(m && Number(m[1]) >= 3);
}

function extractVisibleText(parts: GeminiPart[]): string {
  return parts
    .filter((p) => !p.thought && typeof p.text === 'string' && p.text.length > 0)
    .map((p) => p.text as string)
    .join('\n')
    .trim();
}

function safeParseJsonObject(raw: string): Record<string, unknown> {
  const stripped = raw
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();
  try {
    return JSON.parse(stripped);
  } catch {
    const start = stripped.indexOf('{');
    const end = stripped.lastIndexOf('}');
    if (start >= 0 && end > start) {
      return JSON.parse(stripped.slice(start, end + 1));
    }
    throw new Error('AI trả về định dạng chưa hợp lệ, bạn thử bấm lại nhé.');
  }
}

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function buildFastThinkingConfig(modelId: string): Record<string, unknown> {
  return isGemini3OrNewer(modelId)
    ? { thinkingLevel: 'minimal' }
    : { thinkingBudget: 0 };
}

function buildDeepThinkingConfig(modelId: string): Record<string, unknown> {
  return isGemini3OrNewer(modelId)
    ? { thinkingLevel: 'medium' }
    : { thinkingBudget: 1024 };
}

async function generateWithFailover(
  apiKey: string,
  buildBody: (model: string, opts: { allowThinking: boolean; allowSearch: boolean }) => Record<string, unknown>,
  preferThinking: boolean,
  preferSearch: boolean,
  extra?: { preferNonLite?: boolean; timeoutMs?: number; tier?: AITaskTier }
): Promise<{ json: Record<string, unknown>; model: string }> {
  const key = apiKey.trim();
  const preferNonLite = Boolean(extra?.preferNonLite);
  const requestedTier: AITaskTier =
    extra?.tier ??
    (preferThinking ? 'deep' : preferNonLite ? 'balanced' : 'fast');
  const effectiveTier = resolveEffectiveTier(requestedTier);
  const timeoutMs =
    extra?.timeoutMs ??
    (effectiveTier === 'deep' ? 52000 : effectiveTier === 'balanced' ? 32000 : 18000);
  const models = await resolveGeminiModels(key, effectiveTier);
  let lastError = 'Không gọi được Gemini API.';

  for (let i = 0; i < models.length; i++) {
    const model = models[i];
    const endpoint = `${API_BASE}/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(key)}`;

    let res: Response;
    try {
      const baseBody = buildBody(model, {
        allowThinking: preferThinking && effectiveTier !== 'fast',
        allowSearch: preferSearch,
      });
      // Inject low-latency thinkingConfig on 'fast' tier unless caller already specified thinkingConfig
      const genCfg = (baseBody.generationConfig as Record<string, unknown> | undefined) ?? {};
      const injectedFastThinking =
        effectiveTier === 'fast' && !preferThinking && !genCfg.thinkingConfig;
      const bodyToSend = injectedFastThinking
        ? {
            ...baseBody,
            generationConfig: {
              ...genCfg,
              thinkingConfig: buildFastThinkingConfig(model),
            },
          }
        : baseBody;

      res = await fetchWithTimeout(
        endpoint,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(bodyToSend),
        },
        timeoutMs
      );

      // If a model rejects thinkingConfig, mediaResolution or google_search with 400, retry same model cleanly without them
      const hasMediaRes = Boolean(genCfg.mediaResolution);
      if (!res.ok && res.status === 400 && (preferThinking || preferSearch || injectedFastThinking || hasMediaRes)) {
        const cleanBody = buildBody(model, { allowThinking: false, allowSearch: false });
        const cleanCfg = { ...((cleanBody.generationConfig as Record<string, unknown>) ?? {}) };
        delete cleanCfg.thinkingConfig;
        delete cleanCfg.mediaResolution;
        res = await fetchWithTimeout(
          endpoint,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ ...cleanBody, generationConfig: cleanCfg }),
          },
          timeoutMs
        );
      }
    } catch (netErr) {
      const isTimeout = isAbortOrTimeoutError(netErr);
      lastError = isTimeout
        ? `Model ${model} phản hồi quá chậm (${Math.round(timeoutMs / 1000)}s), đang chuyển dự phòng...`
        : netErr instanceof Error
          ? netErr.message
          : 'Lỗi mạng khi gọi Gemini API.';
      if (i < models.length - 1) {
        await sleep(220 + i * 160);
        continue;
      }
      throw new Error(
        isTimeout
          ? `Kết nối Gemini quá thời gian chờ (${Math.round(timeoutMs / 1000)}s). Hãy thử lại hoặc chọn chế độ AI "Siêu tốc" trong CFG.`
          : lastError
      );
    }

    if (res.ok) {
      const json = (await res.json()) as Record<string, unknown>;
      return { json, model };
    }

    const err = await extractGeminiError(res);
    lastError = err.message;

    // Immediate hard-stop on bad key / permission denied
    if (err.status === 400 || err.status === 401 || err.status === 403) {
      if ((preferNonLite || effectiveTier === 'deep') && /mime|audio|unsupported|invalid argument|thinking/i.test(err.raw) && i < models.length - 1) {
        await sleep(200);
        continue;
      }
      throw new Error(err.message);
    }

    // Wait briefly before failing over to next model on 503/429
    if (isRetryableStatus(err.status) && i < models.length - 1) {
      await sleep(260 + i * 180);
      continue;
    }
  }

  throw new Error(lastError);
}

export async function testGeminiApiKey(
  apiKey: string
): Promise<{ model: string; fallbackCount: number }> {
  const key = apiKey.trim();
  if (!key) throw new Error('Bạn chưa nhập API Key.');
  modelListCache.delete(key);
  const models = await resolveGeminiModels(key);
  const { model } = await generateWithFailover(
    key,
    () => ({
      contents: [{ role: 'user', parts: [{ text: 'Trả lời 1 chữ: OK' }] }],
      generationConfig: { maxOutputTokens: 16 },
    }),
    false,
    false
  );
  return { model, fallbackCount: Math.max(0, models.length - 1) };
}

export async function estimateMealWithAI(opts: {
  title?: string;
  description: string;
  imageBase64?: string;
  mimeType?: string;
  apiKey?: string;
}): Promise<EstimatedMealResult> {
  const key = opts.apiKey?.trim();
  const cleanTitle = opts.title?.trim() ?? '';
  const cleanDesc = opts.description?.trim() ?? '';

  if (key) {
    const hasExplicitDesc = cleanDesc.length > 0;
    const instructions = hasExplicitDesc
      ? `Bạn là chuyên gia dinh dưỡng chính xác cao.
Người dùng đã cung cấp TÊN MÓN và MÔ TẢ / ĐỊNH LƯỢNG CỤ THỂ:
- Tên món: "${cleanTitle || '(chưa đặt tên)'}"
- Mô tả / định lượng (ƯU TIÊN SỐ 1): "${cleanDesc}"

QUY TẮC BẮT BUỘC:
1. PHẢI tính calo và macro (đạm/carb/béo) DỰA TRÊN ĐÚNG định lượng/nguyên liệu người dùng đã ghi ở phần mô tả (ví dụ 300g cơm trắng, 350g thịt bò kho...). KHÔNG tự đoán khác với số liệu người dùng đưa.
2. ${opts.imageBase64 ? 'Ảnh đính kèm chỉ dùng để tham khảo bổ sung nếu có món phụ chưa ghi trong mô tả.' : 'Không có ảnh đính kèm.'}
3. Trong trường "note", giải thích ngắn gọn phép tính (VD: "Cơm ~390 kcal + Bò kho ~560 kcal").

Trả lời DUY NHẤT một JSON hợp lệ, không markdown, cấu trúc:
{"title":"tên món ngắn gọn tiếng Việt","calories":number,"protein":number,"carbs":number,"fat":number,"note":"tóm tắt cách tính ngắn gọn 1 câu"}`
      : `Bạn là chuyên gia dinh dưỡng. Hãy ước lượng calo và macro cho món ăn sau (ưu tiên món ăn Việt Nam nếu có).
- Tên món người dùng nhập: "${cleanTitle || '(phân tích qua ảnh món ăn)'}"
- Mô tả định lượng: không có (hãy ước lượng hợp lý theo tên món${opts.imageBase64 ? ' và hình ảnh đính kèm' : ''}).

Trả lời DUY NHẤT một JSON hợp lệ, không markdown, cấu trúc:
{"title":"tên món ngắn gọn tiếng Việt","calories":number,"protein":number,"carbs":number,"fat":number,"note":"nhận xét/ước lượng khẩu phần ngắn gọn 1 câu"}`;

    const parts: Array<Record<string, unknown>> = [{ text: instructions }];

    if (opts.imageBase64) {
      parts.push({
        inline_data: {
          mime_type: opts.mimeType || 'image/jpeg',
          data: opts.imageBase64,
        },
      });
    }

    const { json, model } = await generateWithFailover(
      key,
      () => ({
        contents: [{ role: 'user', parts }],
        generationConfig: {
          temperature: 0.15,
          responseMimeType: 'application/json',
        },
      }),
      false,
      false
    );

    const candidates = (json.candidates as Array<{ content?: { parts?: GeminiPart[] } }>) ?? [];
    const resParts = candidates[0]?.content?.parts ?? [];
    const parsed = safeParseJsonObject(extractVisibleText(resParts));
    return {
      title: String(cleanTitle || parsed.title || 'Món ăn'),
      calories: Math.max(0, Math.round(Number(parsed.calories) || 0)),
      protein: Math.max(0, Math.round(Number(parsed.protein) || 0)),
      carbs: Math.max(0, Math.round(Number(parsed.carbs) || 0)),
      fat: Math.max(0, Math.round(Number(parsed.fat) || 0)),
      note: String(
        parsed.note ||
          (hasExplicitDesc
            ? `Tính theo định lượng bạn nhập bằng ${model}.`
            : `Ước lượng tự động bằng ${model}.`)
      ),
      usedLiveAI: true,
      modelUsed: model,
    };
  }

  const combined = `${cleanTitle} ${cleanDesc}`.trim();
  const matched = matchLocalFood(combined);
  if (matched) {
    return {
      title: cleanTitle || matched.name,
      calories: matched.calories,
      protein: matched.protein,
      carbs: matched.carbs,
      fat: matched.fat,
      note: cleanDesc
        ? 'Đang ở chế độ nội bộ nên chưa tính chi tiết theo gram — gắn Gemini API Key để AI tính chính xác mô tả của bạn.'
        : 'Ước lượng từ thư viện món Việt nội bộ (thêm Gemini API Key để phân tích ảnh & định lượng thật).',
      usedLiveAI: false,
    };
  }

  return {
    title: cleanTitle || 'Món ăn mới',
    calories: 400,
    protein: 20,
    carbs: 45,
    fat: 14,
    note: 'Gợi ý tạm 400 kcal. Bạn có thể tự chỉnh hoặc gắn Gemini API Key để AI tính đúng theo mô tả/ảnh.',
    usedLiveAI: false,
  };
}

function buildContextSummary(
  entries: LogEntry[],
  diaries: DiaryEntry[],
  settings: UserSettings,
  todayKey: string
): string {
  const todayMeals = entries.filter((e) => e.date === todayKey && e.type === 'meal');
  const todayCals = todayMeals.reduce((acc, m) => acc + (m.calories ?? 0), 0);
  const todayProtein = todayMeals.reduce((acc, m) => acc + (m.macros?.protein ?? 0), 0);
  const todayCarbs = todayMeals.reduce((acc, m) => acc + (m.macros?.carbs ?? 0), 0);
  const todayFat = todayMeals.reduce((acc, m) => acc + (m.macros?.fat ?? 0), 0);
  const mealList =
    todayMeals.length > 0
      ? todayMeals.map((m) => `- ${m.title}: ${m.calories ?? 0} kcal`).join('\n')
      : '- Chưa ghi món ăn nào hôm nay.';

  const recentDiaries = [...diaries]
    .sort((a, b) => b.date.localeCompare(a.date))
    .slice(0, 3)
    .map((d) => `- [${d.date}] ${d.title}: ${d.content.slice(0, 140)}`)
    .join('\n');

  return `Dữ liệu cá nhân của ${settings.name} (ngày ${todayKey}):
- Mục tiêu calo: ${settings.dailyCalorieGoal} kcal/ngày
- Đã nạp hôm nay: ${todayCals} kcal (còn lại: ${Math.max(0, settings.dailyCalorieGoal - todayCals)} kcal)
- Macro hôm nay: Đạm ${todayProtein}g/${settings.proteinGoal}g | Carb ${todayCarbs}g/${settings.carbsGoal}g | Béo ${todayFat}g/${settings.fatGoal}g
- Các bữa hôm nay:
${mealList}
- Nhật ký gần đây:
${recentDiaries || '- Chưa có nhật ký.'}`;
}

export async function askLumiAI(opts: {
  prompt: string;
  mode: 'standard' | 'thinking' | 'research';
  includeContext: boolean;
  entries: LogEntry[];
  diaries: DiaryEntry[];
  settings: UserSettings;
  todayKey: string;
}): Promise<AIResponseResult> {
  const key = opts.settings.geminiApiKey?.trim();
  const contextText = opts.includeContext
    ? buildContextSummary(opts.entries, opts.diaries, opts.settings, opts.todayKey)
    : '';

  if (key) {
    const { json, model } = await generateWithFailover(
      key,
      (modelId, { allowThinking, allowSearch }) => {
        const generationConfig: Record<string, unknown> = {
          temperature: opts.mode === 'thinking' ? 0.5 : 0.7,
        };
        if (allowThinking) {
          generationConfig.thinkingConfig = isGemini3OrNewer(modelId)
            ? { thinkingLevel: 'medium' }
            : { thinkingBudget: 2048 };
        }
        return {
          system_instruction: {
            parts: [
              {
                text: `Bạn là Vault AI — trợ lý cá nhân tối giản, ấm áp, tinh tế kiểu Apple. Trả lời ngắn gọn, rõ ràng bằng tiếng Việt, thực tế và có chiều sâu.
${contextText ? `\nDưới đây là dữ liệu cá nhân hiện tại để tham khảo:\n${contextText}` : ''}`,
              },
            ],
          },
          contents: [{ role: 'user', parts: [{ text: opts.prompt }] }],
          generationConfig,
          ...(allowSearch ? { tools: [{ google_search: {} }] } : {}),
        };
      },
      opts.mode === 'thinking',
      opts.mode === 'research',
      {
        tier: opts.mode === 'thinking' ? 'deep' : opts.mode === 'research' ? 'balanced' : 'fast',
        timeoutMs: opts.mode === 'thinking' ? 48000 : 24000,
      }
    );

    const candidates =
      (json.candidates as Array<{
        content?: { parts?: GeminiPart[] };
        groundingMetadata?: {
          groundingChunks?: Array<{ web?: { title?: string; uri?: string } }>;
        };
      }>) ?? [];

    const parts = candidates[0]?.content?.parts ?? [];
    const text = extractVisibleText(parts);
    const chunks = candidates[0]?.groundingMetadata?.groundingChunks ?? [];
    const sources = chunks
      .map((c) => c.web)
      .filter((w): w is { title: string; uri: string } => Boolean(w?.uri))
      .map((w) => ({ title: w.title || w.uri, uri: w.uri }));

    return {
      text: text || 'Mình chưa nhận được nội dung phản hồi rõ ràng, bạn thử hỏi lại nhé.',
      sources,
      usedLiveAI: true,
      modelUsed: model,
    };
  }

  const todayMeals = opts.entries.filter(
    (e) => e.date === opts.todayKey && e.type === 'meal'
  );
  const eaten = todayMeals.reduce((acc, m) => acc + (m.calories ?? 0), 0);
  const remaining = opts.settings.dailyCalorieGoal - eaten;
  const protein = todayMeals.reduce((acc, m) => acc + (m.macros?.protein ?? 0), 0);
  const q = opts.prompt.toLowerCase();

  let reply = '';
  if (q.includes('calo') || q.includes('ăn') || q.includes('tối') || q.includes('bữa')) {
    reply = `Hôm nay bạn đã nạp **${eaten} kcal** trên mục tiêu **${opts.settings.dailyCalorieGoal} kcal** (${remaining >= 0 ? `còn lại **${remaining} kcal**` : `vượt nhẹ **${Math.abs(remaining)} kcal**`}), với **${protein}g đạm**.\n\n`;
    if (remaining >= 500) {
      reply +=
        'Gợi ý nhanh:\n- Ức gà / cá hồi áp chảo + cơm gạo lứt + rau xanh (~480 kcal)\n- Phở bò tái ít bánh (~410 kcal)\n- Salad trứng luộc + bơ (~360 kcal)';
    } else if (remaining > 150) {
      reply +=
        'Gợi ý bữa nhẹ: sữa chua Hy Lạp + trái cây, 2 trứng luộc hoặc ly matcha latte ít đường.';
    } else {
      reply += 'Lượng calo hôm nay gần chạm mục tiêu rồi — ưu tiên uống nước lọc và vận động nhẹ nhé.';
    }
  } else if (q.includes('nhật ký') || q.includes('tóm tắt') || q.includes('hôm nay')) {
    const todayMoments = opts.entries.filter((e) => e.date === opts.todayKey);
    const diaryToday = opts.diaries.find((d) => d.date === opts.todayKey);
    reply = `Tóm tắt ngày **${opts.todayKey}**:\n- **${todayMoments.length}** mục đã ghi (${todayMeals.length} bữa ăn)\n- Tổng calo: **${eaten} kcal**\n${diaryToday ? `- Nhật ký: *"${diaryToday.title}"*` : '- Chưa có dòng nhật ký hôm nay.'}`;
  } else {
    reply =
      'Mình đang chạy ở **chế độ nội bộ (chưa gắn API Key)**.\n\nVào **Cài đặt → Gemini API Key** để mở khóa **Tư duy sâu**, **nhìn ảnh món ăn tính calo** và **Research web** nhé!';
  }

  return { text: reply, sources: [], usedLiveAI: false };
}

/**
 * Parse a workout screenshot (Garmin Connect / Strava / Apple Watch) or text description
 * into structured workout telemetry.
 */
export async function estimateWorkoutWithAI(opts: {
  sport: SportType;
  title?: string;
  description?: string;
  imageBase64?: string;
  mimeType?: string;
  apiKey?: string;
}): Promise<EstimatedWorkoutResult> {
  const key = opts.apiKey?.trim();
  if (!key) {
    return {
      sport: opts.sport,
      title: opts.title?.trim() || (opts.sport === 'swim' ? 'Buổi bơi' : opts.sport === 'run' ? 'Buổi chạy bộ' : 'Buổi tập'),
      durationMin: 35,
      caloriesBurned: opts.sport === 'run' ? 320 : opts.sport === 'swim' ? 290 : 220,
      note: 'Đang dùng ước lượng nội bộ (thêm Gemini API Key để đọc thẳng ảnh Garmin / Strava).',
      usedLiveAI: false,
    };
  }

  const prompt = `Bạn là chuyên gia phân tích dữ liệu thể thao (Garmin Connect, Strava, Apple Watch).
Hãy đọc thông tin buổi tập từ mô tả và/hoặc ảnh chụp màn hình dưới đây:
- Môn gợi ý: ${opts.sport}
- Tiêu đề gợi ý: "${opts.title?.trim() || ''}"
- Ghi chú người dùng: "${opts.description?.trim() || ''}"

Trả lời DUY NHẤT một JSON hợp lệ, không markdown, cấu trúc:
{"sport":"run"|"swim"|"cycle"|"gym"|"other","title":"tên buổi tập ngắn gọn tiếng Việt","durationMin":number,"distanceKm":number|null,"pace":"chuỗi pace vd 5:25 /km hoặc 1:55 /100m hoặc null","avgHr":number|null,"maxHr":number|null,"caloriesBurned":number,"note":"tóm tắt ngắn 1 câu"}`;

  const parts: Array<Record<string, unknown>> = [{ text: prompt }];
  if (opts.imageBase64) {
    parts.push({
      inline_data: {
        mime_type: opts.mimeType || 'image/jpeg',
        data: opts.imageBase64,
      },
    });
  }

  const { json, model } = await generateWithFailover(
    key,
    () => ({
      contents: [{ role: 'user', parts }],
      generationConfig: {
        temperature: 0.1,
        responseMimeType: 'application/json',
      },
    }),
    false,
    false
  );

  const candidates = (json.candidates as Array<{ content?: { parts?: GeminiPart[] } }>) ?? [];
  const resParts = candidates[0]?.content?.parts ?? [];
  const parsed = safeParseJsonObject(extractVisibleText(resParts));

  const validSports: SportType[] = ['run', 'swim', 'cycle', 'gym', 'other'];
  const sportRaw = String(parsed.sport ?? opts.sport);
  const sport: SportType = validSports.includes(sportRaw as SportType)
    ? (sportRaw as SportType)
    : opts.sport;

  return {
    sport,
    title: String(opts.title?.trim() || parsed.title || 'Buổi tập'),
    durationMin: Math.max(1, Math.round(Number(parsed.durationMin) || 30)),
    distanceKm:
      parsed.distanceKm !== null && parsed.distanceKm !== undefined && Number(parsed.distanceKm) > 0
        ? Number(Number(parsed.distanceKm).toFixed(2))
        : undefined,
    pace: parsed.pace ? String(parsed.pace) : undefined,
    avgHr: parsed.avgHr ? Math.round(Number(parsed.avgHr)) : undefined,
    maxHr: parsed.maxHr ? Math.round(Number(parsed.maxHr)) : undefined,
    caloriesBurned: Math.max(10, Math.round(Number(parsed.caloriesBurned) || 200)),
    note: String(parsed.note || `Đã bóc tách thông số buổi tập bằng ${model}.`),
    usedLiveAI: true,
  };
}

/** Read daily step count from a Garmin Connect / Health screenshot via Gemini Vision. */
export async function estimateStepsFromImageWithAI(opts: {
  imageBase64: string;
  mimeType?: string;
  apiKey: string;
}): Promise<{ steps: number; note: string }> {
  const key = opts.apiKey.trim();
  if (!key) throw new Error('Cần gắn Gemini API Key trong Cài đặt để đọc ảnh bước chân.');

  const { json, model } = await generateWithFailover(
    key,
    () => ({
      contents: [
        {
          role: 'user',
          parts: [
            {
              text: 'Đọc tổng số bước chân (steps) hằng ngày từ ảnh chụp màn hình ứng dụng Garmin Connect / Apple Health / Google Fit. Trả lời DUY NHẤT JSON: {"steps":number,"note":"ngắn gọn 1 câu"}',
            },
            {
              inline_data: {
                mime_type: opts.mimeType || 'image/jpeg',
                data: opts.imageBase64,
              },
            },
          ],
        },
      ],
      generationConfig: {
        temperature: 0.1,
        responseMimeType: 'application/json',
      },
    }),
    false,
    false
  );

  const candidates = (json.candidates as Array<{ content?: { parts?: GeminiPart[] } }>) ?? [];
  const resParts = candidates[0]?.content?.parts ?? [];
  const parsed = safeParseJsonObject(extractVisibleText(resParts));
  const steps = Math.max(0, Math.round(Number(parsed.steps) || 0));
  return {
    steps,
    note: String(parsed.note || `Đã đọc ${steps.toLocaleString('vi-VN')} bước bằng ${model}.`),
  };
}

// ============================================================
// v2.2.0: STRENGTH LOG VOICE/TEXT AI, EXERCISE CANONICALIZATION,
//         WEEKLY SPLIT GENERATOR, AND AI WEEKLY COACH
// ============================================================

export interface ParsedStrengthExerciseItem {
  rawName: string;
  exerciseId?: string; // matched id from catalog if confident
  canonicalName: string;
  confidence: number; // 0..1
  needsConfirmation: boolean;
  candidates: Array<{ id: string; name: string; confidence: number }>;
  sets: Array<{ weightKg: number; reps: number; rpe?: number }>;
  isCardio?: boolean;
  cardio?: CardioMetrics;
  note?: string;
}

export interface ParsedStrengthResult {
  transcript?: string;
  exercises: ParsedStrengthExerciseItem[];
  note: string;
  usedLiveAI: boolean;
}

const CARDIO_HINT_RE =
  /(chạy(?:\s*bộ|\s*máy|\s+\d|\s|$)|chay\s*bo|treadmill|\brun\b|running|bơi|\bswim|đạp\s*xe|dap\s*xe|\bbike\b|cycling|cardio|hiit|đi\s*bộ|di\s*bo|\bwalk\b|nhảy\s*dây|rowing|chèo\s*thuyền|elliptical)/i;

export function parseCardioMetricsFromText(chunk: string): { cardio: CardioMetrics; cleaned: string } {
  let working = chunk;
  let pace: string | undefined;
  const paceMatch = working.match(/pace\s*([0-9]+:[0-9]{2}(?:\s*\/(?:km|100m))?)/i);
  if (paceMatch) {
    pace = paceMatch[1].trim();
    working = working.replace(paceMatch[0], ' ');
  }

  let avgHr: number | undefined;
  const hrMatch =
    working.match(/(?:hr|nhịp\s*tim|nhip\s*tim)\s*(\d{2,3})/i) ??
    working.match(/(\d{2,3})\s*bpm\b/i);
  if (hrMatch) {
    avgHr = Math.min(230, Math.max(40, Math.round(Number(hrMatch[1]))));
    working = working.replace(hrMatch[0], ' ');
  }

  let caloriesBurned: number | undefined;
  const calMatch = working.match(/(\d+(?:[.,]\d+)?)\s*(?:kcal|calo|cal)\b/i);
  if (calMatch) {
    caloriesBurned = Math.max(1, Math.round(Number(calMatch[1].replace(',', '.'))));
    working = working.replace(calMatch[0], ' ');
  }

  let distanceKm: number | undefined;
  const kmMatch = working.match(/(\d+(?:[.,]\d+)?)\s*km\b/i);
  if (kmMatch) {
    distanceKm = Number(Number(kmMatch[1].replace(',', '.')).toFixed(2));
    working = working.replace(kmMatch[0], ' ');
  } else {
    const mMatch = working.match(/(\d+(?:[.,]\d+)?)\s*m\b/i);
    if (mMatch) {
      const meters = Number(mMatch[1].replace(',', '.'));
      if (meters > 0) distanceKm = Number((meters / 1000).toFixed(2));
      working = working.replace(mMatch[0], ' ');
    }
  }

  let durationMin: number | undefined;
  const hMatch = working.match(/(\d+)\s*(?:h|giờ|gio)\s*(\d+)?/i);
  if (hMatch) {
    durationMin = Number(hMatch[1]) * 60 + (hMatch[2] ? Number(hMatch[2]) : 0);
    working = working.replace(hMatch[0], ' ');
  } else {
    const minMatch = working.match(/(\d+(?:[.,]\d+)?)\s*(?:phút|phut|mins?|p\b|')/i);
    if (minMatch) {
      durationMin = Math.max(1, Math.round(Number(minMatch[1].replace(',', '.'))));
      working = working.replace(minMatch[0], ' ');
    }
  }

  return {
    cardio: {
      durationMin: durationMin ?? 30,
      distanceKm,
      pace: pace ?? '',
      avgHr,
      caloriesBurned,
      completed: false,
    },
    cleaned: working.replace(/[-–:]+/g, ' ').replace(/\s+/g, ' ').trim(),
  };
}

const PURE_CARDIO_METRIC_CHUNK_RE =
  /^(?:pace\s*[0-9]+:[0-9]{2}(?:\s*\/(?:km|100m))?|(?:hr|nhịp\s*tim|nhip\s*tim)\s*\d{2,3}|\d{2,3}\s*bpm|\d+(?:[.,]\d+)?\s*(?:kcal|calo|cal|km|m|phút|phut|mins?|p|'))$/i;

/** Deterministic local fallback parser for Vietnamese/English strength & cardio logs. */
export function parseStrengthLocally(text: string, catalog: ExerciseDef[]): ParsedStrengthExerciseItem[] {
  // Preserve Vietnamese decimal commas like "82,5kg" or "5,2km" while splitting list items
  const rawChunks = text
    .split(/[\n;]+|(?<!\d),|,(?!\d)/g)
    .map((c) => c.trim())
    .filter(Boolean);

  // Merge trailing comma-separated cardio telemetry (e.g. "chạy 5 km, pace 5:30, hr 150")
  const chunks: string[] = [];
  for (const rc of rawChunks) {
    if (
      chunks.length > 0 &&
      CARDIO_HINT_RE.test(chunks[chunks.length - 1]) &&
      PURE_CARDIO_METRIC_CHUNK_RE.test(rc)
    ) {
      chunks[chunks.length - 1] = `${chunks[chunks.length - 1]} ${rc}`;
    } else {
      chunks.push(rc);
    }
  }

  const items: ParsedStrengthExerciseItem[] = [];
  for (const chunk of chunks) {
    const looksCardio = CARDIO_HINT_RE.test(chunk);
    if (looksCardio) {
      const { cardio, cleaned } = parseCardioMetricsFromText(chunk);
      const rawName = cleaned || chunk;
      const direct = matchExerciseByAlias(rawName, catalog);
      if (direct && direct.muscleGroup === 'cardio') {
        items.push({
          rawName,
          exerciseId: direct.id,
          canonicalName: direct.canonicalName,
          confidence: 0.96,
          needsConfirmation: false,
          candidates: [{ id: direct.id, name: direct.canonicalName, confidence: 0.96 }],
          sets: [],
          isCardio: true,
          cardio,
        });
        continue;
      }
      if (/chạy|chay|treadmill|\brun\b/i.test(chunk)) {
        const runDef = catalog.find((c) => c.id === 'treadmill_run');
        if (runDef) {
          items.push({
            rawName,
            exerciseId: runDef.id,
            canonicalName: runDef.canonicalName,
            confidence: 0.92,
            needsConfirmation: false,
            candidates: [{ id: runDef.id, name: runDef.canonicalName, confidence: 0.92 }],
            sets: [],
            isCardio: true,
            cardio,
          });
          continue;
        }
      }
      if (direct) {
        // Explicit cardio hint didn't point at a non-cardio item; prefer cardio suggestions
        const cardioCatalog = catalog.filter((c) => c.muscleGroup === 'cardio');
        const cardioDirect = matchExerciseByAlias(rawName, cardioCatalog);
        if (cardioDirect) {
          items.push({
            rawName,
            exerciseId: cardioDirect.id,
            canonicalName: cardioDirect.canonicalName,
            confidence: 0.92,
            needsConfirmation: false,
            candidates: [{ id: cardioDirect.id, name: cardioDirect.canonicalName, confidence: 0.92 }],
            sets: [],
            isCardio: true,
            cardio,
          });
          continue;
        }
      }
      const suggested = suggestExercises(rawName, catalog, 3);
      const cardioFirst = suggested.find((s) => s.muscleGroup === 'cardio') ?? suggested[0];
      items.push({
        rawName,
        exerciseId: cardioFirst?.id,
        canonicalName: cardioFirst?.canonicalName ?? rawName,
        confidence: cardioFirst?.muscleGroup === 'cardio' ? 0.65 : 0.35,
        needsConfirmation: true,
        candidates: suggested.map((s, idx) => ({
          id: s.id,
          name: s.canonicalName,
          confidence: Math.max(0.35, 0.72 - idx * 0.16),
        })),
        sets: [],
        isCardio: true,
        cardio,
      });
      continue;
    }

    // Match patterns like "60kg 8x3", "60 kg x 8 x 3", "3x10 40kg", "8 reps 60kg"
    // Strict \b prevents "5 km" or "340 kcal" from ever matching bare "k" as weight!
    const weightMatch = chunk.match(/(\d+(?:[.,]\d+)?)\s*(?:kg|kí|ký|k)\b/i);
    const pairMatch = chunk.match(/(\d+)\s*[x×*]\s*(\d+)/i);
    const repsOnlyMatch = !pairMatch ? chunk.match(/(\d+)\s*(?:rep|reps|cái|lần)/i) : null;

    const weightKg = weightMatch ? Number(weightMatch[1].replace(',', '.')) : 0;
    let setsCount = 3;
    let reps = 10;
    if (pairMatch) {
      const a = Number(pairMatch[1]);
      const b = Number(pairMatch[2]);
      // "3x10" -> 3 sets x 10 reps; "10x3" -> 3 sets x 10 reps
      if (a <= 6 && b > a) {
        setsCount = Math.max(1, a);
        reps = Math.max(1, b);
      } else if (b <= 6 && a > b) {
        reps = Math.max(1, a);
        setsCount = Math.max(1, b);
      } else {
        setsCount = Math.max(1, Math.min(10, a));
        reps = Math.max(1, b);
      }
    } else if (repsOnlyMatch) {
      setsCount = 1;
      reps = Math.max(1, Number(repsOnlyMatch[1]));
    }

    const rawName = chunk
      .replace(/(\d+(?:[.,]\d+)?)\s*(?:kg|kí|ký|k)\b/gi, '')
      .replace(/(\d+)\s*[x×*]\s*(\d+)/gi, '')
      .replace(/(\d+)\s*(?:rep|reps|cái|lần|set|hiệp)\b/gi, '')
      .replace(/[-–:]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();

    if (!rawName) continue;
    const direct = matchExerciseByAlias(rawName, catalog);
    if (direct && direct.muscleGroup === 'cardio') {
      const { cardio } = parseCardioMetricsFromText(chunk);
      items.push({
        rawName,
        exerciseId: direct.id,
        canonicalName: direct.canonicalName,
        confidence: 0.96,
        needsConfirmation: false,
        candidates: [{ id: direct.id, name: direct.canonicalName, confidence: 0.96 }],
        sets: [],
        isCardio: true,
        cardio,
      });
    } else if (direct) {
      items.push({
        rawName,
        exerciseId: direct.id,
        canonicalName: direct.canonicalName,
        confidence: 0.96,
        needsConfirmation: false,
        candidates: [{ id: direct.id, name: direct.canonicalName, confidence: 0.96 }],
        sets: Array.from({ length: setsCount }, () => ({ weightKg, reps })),
      });
    } else {
      const suggested = suggestExercises(rawName, catalog, 3);
      items.push({
        rawName,
        exerciseId: suggested[0]?.id,
        canonicalName: suggested[0]?.canonicalName ?? rawName,
        confidence: suggested.length > 0 ? 0.58 : 0.25,
        needsConfirmation: true,
        candidates: suggested.map((s, idx) => ({
          id: s.id,
          name: s.canonicalName,
          confidence: Math.max(0.35, 0.72 - idx * 0.16),
        })),
        sets: Array.from({ length: setsCount }, () => ({ weightKg, reps })),
      });
    }
  }
  return items;
}

/**
 * Parse natural text OR native recorded audio (.m4a base64) into structured strength exercises & sets,
 * canonicalized against the user's Exercise Catalog (alias-aware).
 */
export async function parseStrengthWithAI(opts: {
  text?: string;
  audioBase64?: string;
  audioMimeType?: string;
  catalog: ExerciseDef[];
  apiKey?: string;
}): Promise<ParsedStrengthResult> {
  const key = opts.apiKey?.trim();
  const cleanText = opts.text?.trim() ?? '';

  if (!key) {
    if (opts.audioBase64 && !cleanText) {
      throw new Error('Cần gắn Gemini API Key trong Cài đặt để giải mã ghi âm giọng nói.');
    }
    const local = parseStrengthLocally(cleanText, opts.catalog);
    return {
      transcript: cleanText,
      exercises: local,
      note:
        local.length > 0
          ? 'Đã tách bài bằng bộ phân tích nội bộ (gắn Gemini Key để hiểu câu nói tự nhiên & giọng nói).'
          : 'Chưa nhận diện được bài tập. Thử ghi dạng: "Bench press 60kg 8x3, bay vai 10kg 12x3".',
      usedLiveAI: false,
    };
  }

  const catalogLines = opts.catalog
    .slice(0, 80)
    .map((e) => `${e.id}: ${e.canonicalName} (${e.muscleGroup}) [${e.aliases.slice(0, 5).join(', ')}]`)
    .join('\n');

  const prompt = `Bạn là trợ lý nhật ký tập tạ & cardio (Strength & Conditioning Coach).
${cleanText ? `Nội dung người dùng nhập:\n"${cleanText}"` : 'Hãy nghe kỹ file ghi âm giọng nói tiếng Việt/Anh đính kèm (người dùng đang đọc tên bài tập tạ hoặc buổi cardio cùng thông số).'}

Dưới đây là DANH MỤC BÀI TẬP CHUẨN (id: tên (nhóm cơ) [alias]):
${catalogLines}

Hãy trả lời DUY NHẤT JSON hợp lệ, không markdown:
{
  "transcript": "lời người dùng đã nói hoặc nhập",
  "exercises": [
    {
      "rawName": "tên thô người dùng gọi",
      "exerciseId": "id khớp trong danh mục hoặc null nếu bài mới/không chắc",
      "canonicalName": "tên chuẩn",
      "confidence": 0.95,
      "isCardio": false,
      "candidates": [{"id":"id_trong_danh_muc","name":"tên chuẩn","confidence":0.85}],
      "sets": [{"weightKg":60,"reps":8,"rpe":null}],
      "cardio": null,
      "note": ""
    }
  ]
}
Quy tắc:
- Bài tập sức mạnh (chest/back/legs/shoulders/arms/core): "isCardio": false, "cardio": null. Nếu câu nói là "8 reps 3 hiệp" hoặc "8x3", tạo ĐỦ 3 phần tử set trong "sets". Nếu "100kg 5 cái rồi hạ 90kg 8 cái", tạo 2 set riêng.
- Bài tập CARDIO (muscleGroup === "cardio" như chạy bộ, bơi lội, đạp xe, HIIT, đi bộ): "isCardio": true, "sets": [], điền "cardio": {"durationMin":30,"distanceKm":5,"pace":"5:30 /km","avgHr":148,"caloriesBurned":320} (trường nào không nhắc tới thì để null).
- "confidence" < 0.85 hoặc không chắc bài nào => điền 2-3 "candidates" gần nhất từ danh mục.`;

  const parts: Array<Record<string, unknown>> = [{ text: prompt }];
  if (opts.audioBase64) {
    parts.push({
      inline_data: {
        mime_type: opts.audioMimeType || 'audio/mp4',
        data: opts.audioBase64,
      },
    });
  }

  const { json, model } = await generateWithFailover(
    key,
    () => ({
      contents: [{ role: 'user', parts }],
      generationConfig: {
        temperature: 0.12,
        responseMimeType: 'application/json',
      },
    }),
    false,
    false,
    opts.audioBase64
      ? { preferNonLite: true, timeoutMs: 32000 }
      : { timeoutMs: 22000 }
  );

  const candidatesRes = (json.candidates as Array<{ content?: { parts?: GeminiPart[] } }>) ?? [];
  const parsed = safeParseJsonObject(extractVisibleText(candidatesRes[0]?.content?.parts ?? []));
  const rawList = Array.isArray(parsed.exercises) ? (parsed.exercises as Array<Record<string, unknown>>) : [];

  const exercises: ParsedStrengthExerciseItem[] = rawList.map((item) => {
    const rawName = String(item.rawName ?? item.canonicalName ?? '').trim();
    const aliasHit = matchExerciseByAlias(rawName, opts.catalog);
    const modelId = item.exerciseId ? String(item.exerciseId) : undefined;
    const matchedDef =
      opts.catalog.find((e) => e.id === modelId) ?? aliasHit ?? undefined;
    const conf = matchedDef ? Math.max(Number(item.confidence ?? 0.9), aliasHit ? 0.95 : 0) : Number(item.confidence ?? 0.5);

    const rawCardio =
      item.cardio && typeof item.cardio === 'object'
        ? (item.cardio as Record<string, unknown>)
        : null;
    const hasMeaningfulCardio = Boolean(
      rawCardio &&
        Object.values(rawCardio).some(
          (v) => v !== null && v !== undefined && v !== '' && v !== 0
        )
    );
    const isCardio =
      matchedDef?.muscleGroup === 'cardio' ||
      (matchedDef ? false : Boolean(item.isCardio) || hasMeaningfulCardio);

    const parsedCardio: CardioMetrics | undefined = isCardio
      ? {
          durationMin:
            rawCardio?.durationMin !== null && rawCardio?.durationMin !== undefined && Number(rawCardio.durationMin) > 0
              ? Math.round(Number(rawCardio.durationMin))
              : 30,
          distanceKm:
            rawCardio?.distanceKm !== null && rawCardio?.distanceKm !== undefined && Number(rawCardio.distanceKm) > 0
              ? Number(Number(rawCardio.distanceKm).toFixed(2))
              : undefined,
          pace: rawCardio?.pace ? String(rawCardio.pace) : '',
          avgHr:
            rawCardio?.avgHr !== null && rawCardio?.avgHr !== undefined && Number(rawCardio.avgHr) > 0
              ? Math.round(Number(rawCardio.avgHr))
              : undefined,
          maxHr:
            rawCardio?.maxHr !== null && rawCardio?.maxHr !== undefined && Number(rawCardio.maxHr) > 0
              ? Math.round(Number(rawCardio.maxHr))
              : undefined,
          caloriesBurned:
            rawCardio?.caloriesBurned !== null &&
            rawCardio?.caloriesBurned !== undefined &&
            Number(rawCardio.caloriesBurned) > 0
              ? Math.round(Number(rawCardio.caloriesBurned))
              : undefined,
          completed: false,
        }
      : undefined;

    const parsedSets = isCardio
      ? []
      : Array.isArray(item.sets)
      ? (item.sets as Array<Record<string, unknown>>).map((s) => ({
          weightKg: Math.max(0, Number(s.weightKg) || 0),
          reps: Math.max(1, Math.round(Number(s.reps) || 10)),
          rpe: s.rpe !== null && s.rpe !== undefined && Number(s.rpe) > 0 ? Number(s.rpe) : undefined,
        }))
      : [{ weightKg: 0, reps: 10 }];

    const candList = Array.isArray(item.candidates)
      ? (item.candidates as Array<Record<string, unknown>>)
          .map((c) => ({
            id: String(c.id ?? ''),
            name: String(c.name ?? ''),
            confidence: Number(c.confidence ?? 0.6),
          }))
          .filter((c) => c.id && c.name)
      : [];

    if (candList.length === 0) {
      const localSugg = suggestExercises(rawName, opts.catalog, 3);
      for (const s of localSugg) {
        candList.push({ id: s.id, name: s.canonicalName, confidence: matchedDef?.id === s.id ? conf : 0.62 });
      }
    }

    return {
      rawName: rawName || matchedDef?.canonicalName || 'Bài tập',
      exerciseId: matchedDef?.id,
      canonicalName: matchedDef?.canonicalName ?? String(item.canonicalName ?? rawName),
      confidence: Math.min(1, Math.max(0, conf)),
      needsConfirmation: !matchedDef || conf < 0.85,
      candidates: candList.slice(0, 3),
      sets: parsedSets,
      isCardio,
      cardio: parsedCardio,
      note: item.note ? String(item.note) : undefined,
    };
  });

  return {
    transcript: parsed.transcript ? String(parsed.transcript) : cleanText,
    exercises,
    note:
      exercises.length > 0
        ? `Đã phân tích ${exercises.length} bài tập bằng ${model}.`
        : 'AI chưa nhận diện được bài tập từ câu nói/văn bản vừa rồi. Bạn thử nói rõ tên bài + mức tạ/reps hoặc thời gian nhé.',
    usedLiveAI: true,
  };
}

/** Tier-2 canonical exercise matcher returning top 3 candidates with confidence scores. */
export async function matchExerciseWithAI(opts: {
  rawName: string;
  catalog: ExerciseDef[];
  apiKey?: string;
}): Promise<Array<{ id: string; name: string; confidence: number }>> {
  const localDirect = matchExerciseByAlias(opts.rawName, opts.catalog);
  if (localDirect) {
    return [{ id: localDirect.id, name: localDirect.canonicalName, confidence: 0.98 }];
  }
  const key = opts.apiKey?.trim();
  if (!key) {
    return suggestExercises(opts.rawName, opts.catalog, 3).map((s, i) => ({
      id: s.id,
      name: s.canonicalName,
      confidence: Math.max(0.4, 0.78 - i * 0.14),
    }));
  }
  try {
    const catalogLines = opts.catalog.map((e) => `${e.id}: ${e.canonicalName}`).join('\n');
    const { json } = await generateWithFailover(
      key,
      () => ({
        contents: [
          {
            role: 'user',
            parts: [
              {
                text: `Người dùng nhập tên bài tập: "${opts.rawName}".\nChọn tối đa 3 bài chuẩn gần nhất từ danh mục sau và trả về DUY NHẤT JSON: {"matches":[{"id":"...","name":"...","confidence":0.9}]}\n\n${catalogLines}`,
              },
            ],
          },
        ],
        generationConfig: { temperature: 0.1, responseMimeType: 'application/json' },
      }),
      false,
      false
    );
    const cands = (json.candidates as Array<{ content?: { parts?: GeminiPart[] } }>) ?? [];
    const parsed = safeParseJsonObject(extractVisibleText(cands[0]?.content?.parts ?? []));
    if (Array.isArray(parsed.matches)) {
      return (parsed.matches as Array<Record<string, unknown>>)
        .map((m) => ({
          id: String(m.id ?? ''),
          name: String(m.name ?? ''),
          confidence: Number(m.confidence ?? 0.6),
        }))
        .filter((m) => opts.catalog.some((e) => e.id === m.id))
        .slice(0, 3);
    }
  } catch {
    // fall back to local fuzzy
  }
  return suggestExercises(opts.rawName, opts.catalog, 3).map((s, i) => ({
    id: s.id,
    name: s.canonicalName,
    confidence: Math.max(0.4, 0.72 - i * 0.14),
  }));
}

/** Generate a custom weekly split schedule mapped to canonical IDs in the user's catalog. */
export async function generateWeeklySplitWithAI(opts: {
  goalText: string;
  daysPerWeek: number;
  catalog: ExerciseDef[];
  apiKey?: string;
}): Promise<WeeklyWorkoutPlan> {
  const key = opts.apiKey?.trim();
  if (!key) {
    throw new Error('Cần gắn Gemini API Key trong Cài đặt để AI thiết kế lịch tập riêng (hoặc chọn 1 trong 3 mẫu PPL / Upper-Lower / Full Body có sẵn).');
  }

  const catalogIds = opts.catalog.map((e) => `${e.id}: ${e.canonicalName} (${e.muscleGroup})`).join('\n');
  const prompt = `Thiết kế lịch tập tuần (T2->CN, key "1","2","3","4","5","6","0") dựa trên mục tiêu: "${opts.goalText}" (${opts.daysPerWeek} buổi/tuần).
CHỈ chọn exerciseIds có trong danh mục sau:
${catalogIds}

Trả lời DUY NHẤT JSON:
{"reminderTime":"17:30","schedule":{"1":{"label":"...","type":"strength"|"run"|"swim"|"cycle"|"rest","exerciseIds":["id1"],"targetNote":"..."},"2":{...},"3":{...},"4":{...},"5":{...},"6":{...},"0":{...}}}`;

  const { json } = await generateWithFailover(
    key,
    () => ({
      contents: [{ role: 'user', parts: [{ text: prompt }] }],
      generationConfig: { temperature: 0.35, responseMimeType: 'application/json' },
    }),
    false,
    false
  );
  const cands = (json.candidates as Array<{ content?: { parts?: GeminiPart[] } }>) ?? [];
  const parsed = safeParseJsonObject(extractVisibleText(cands[0]?.content?.parts ?? []));
  const schedRaw = (parsed.schedule ?? {}) as Record<string, Record<string, unknown>>;
  const validIds = new Set(opts.catalog.map((e) => e.id));
  const keys: WeekdayKey[] = ['1', '2', '3', '4', '5', '6', '0'];
  const schedule = {} as Record<WeekdayKey, DaySplitPlan>;
  const validTypes = ['strength', 'run', 'swim', 'cycle', 'rest'];

  for (const k of keys) {
    const row = schedRaw[k] ?? {};
    const t = String(row.type ?? 'rest');
    schedule[k] = {
      label: String(row.label ?? 'Nghỉ ngơi'),
      type: validTypes.includes(t) ? (t as DaySplitPlan['type']) : 'rest',
      exerciseIds: Array.isArray(row.exerciseIds)
        ? row.exerciseIds.map(String).filter((id) => validIds.has(id))
        : [],
      targetNote: row.targetNote ? String(row.targetNote) : undefined,
    };
  }
  return {
    reminderTime: String(parsed.reminderTime ?? '17:30'),
    schedule,
  };
}

/**
 * AI Weekly Coach: synthesizes 7-day nutrition, discipline, cardio km, strength volume/PRs,
 * and weight trend into concise, actionable Vietnamese advice.
 */
export async function generateWeeklyCoachWithAI(opts: {
  entries: LogEntry[];
  strengthSessions: StrengthSession[];
  weights: DailyWeightMap;
  settings: UserSettings;
  todayKey: string;
}): Promise<{ summary: string; usedLiveAI: boolean }> {
  const startKey = shiftDateKey(opts.todayKey, -6);
  const weekMeals = opts.entries.filter(
    (e) => e.type === 'meal' && e.date >= startKey && e.date <= opts.todayKey
  );
  const weekWorkouts = opts.entries.filter(
    (e) => e.type === 'workout' && e.date >= startKey && e.date <= opts.todayKey
  );
  const weekStrength = opts.strengthSessions.filter(
    (s) => s.date >= startKey && s.date <= opts.todayKey
  );

  const dayMap = new Map<string, { cal: number; p: number; burn: number }>();
  for (let i = 0; i < 7; i++) {
    dayMap.set(shiftDateKey(opts.todayKey, -i), { cal: 0, p: 0, burn: 0 });
  }
  for (const m of weekMeals) {
    const slot = dayMap.get(m.date);
    if (slot) {
      slot.cal += m.calories ?? 0;
      slot.p += m.macros?.protein ?? 0;
    }
  }
  for (const w of weekWorkouts) {
    const slot = dayMap.get(w.date);
    if (slot) slot.burn += w.workout?.caloriesBurned ?? w.calories ?? 0;
  }

  const activeMealDays = Array.from(dayMap.values()).filter((d) => d.cal > 0);
  const avgCal =
    activeMealDays.length > 0
      ? Math.round(activeMealDays.reduce((s, d) => s + d.cal, 0) / activeMealDays.length)
      : 0;
  const avgP =
    activeMealDays.length > 0
      ? Math.round(activeMealDays.reduce((s, d) => s + d.p, 0) / activeMealDays.length)
      : 0;
  const totalBurn = Array.from(dayMap.values()).reduce((s, d) => s + d.burn, 0);
  const totalRunSwimKm = weekWorkouts.reduce((s, w) => s + (w.workout?.distanceKm ?? 0), 0);
  const totalVolume = weekStrength.reduce((s, x) => s + (x.totalVolume ?? 0), 0);
  const prCount = weekStrength.reduce(
    (s, x) =>
      s + x.exercises.reduce((es, ex) => es + ex.sets.filter((st) => st.isPR).length, 0),
    0
  );
  const baseTargets = computeDailyTargets(opts.settings, 0);
  const discipline = Math.round((activeMealDays.length / 7) * 100);

  const wDates = Object.keys(opts.weights).sort().slice(-7);
  const weightDelta =
    wDates.length >= 2
      ? (opts.weights[wDates[wDates.length - 1]] - opts.weights[wDates[0]]).toFixed(2)
      : null;

  const statsBrief = `7 ngày (${startKey} → ${opts.todayKey}):
- Kỷ luật log ăn: ${activeMealDays.length}/7 ngày (${discipline}%)
- TB Calo nạp: ${avgCal} kcal/ngày (nền ${opts.settings.dailyCalorieGoal} kcal)
- TB Đạm: ${avgP}g / ${baseTargets.proteinGoal}g
- Cardio/Tập: ${weekWorkouts.length} buổi, tổng đốt +${totalBurn} kcal, ${totalRunSwimKm.toFixed(1)} km
- Tập tạ: ${weekStrength.length} buổi, tổng Volume ${totalVolume.toLocaleString('vi-VN')} kg, ${prCount} kỷ lục PR mới
- Cân nặng 7 ngày: ${weightDelta !== null ? `${Number(weightDelta) >= 0 ? '+' : ''}${weightDelta} kg` : 'chưa đủ dữ liệu cân sáng'}`;

  const key = opts.settings.geminiApiKey?.trim();
  if (key) {
    try {
      const { json } = await generateWithFailover(
        key,
        () => ({
          contents: [
            {
              role: 'user',
              parts: [
                {
                  text: `Bạn là Coach dinh dưỡng & tập luyện cá nhân ngắn gọn, súc tích.\nĐọc số liệu tuần qua của ${opts.settings.name} và viết nhận xét tối đa 5 dòng tiếng Việt gồm: 1 điểm làm tốt, 1 điểm cần chú ý, và 2 hành động cụ thể cho tuần tới.\n\n${statsBrief}`,
                },
              ],
            },
          ],
          generationConfig: { temperature: 0.4 },
        }),
        false,
        false
      );
      const cands = (json.candidates as Array<{ content?: { parts?: GeminiPart[] } }>) ?? [];
      const text = extractVisibleText(cands[0]?.content?.parts ?? []);
      if (text) return { summary: text, usedLiveAI: true };
    } catch {
      // fall through to crisp local coaching
    }
  }

  const tips: string[] = [];
  if (avgP > 0 && avgP < baseTargets.proteinGoal * 0.85) {
    tips.push(`Tăng thêm ~${Math.round(baseTargets.proteinGoal - avgP)}g đạm/ngày (trứng, ức gà, sữa chua Hy Lạp) để phục hồi cơ.`);
  } else if (avgP >= baseTargets.proteinGoal * 0.85) {
    tips.push(`Giữ vững mức đạm tốt (${avgP}g/ngày) — rất ổn cho phục hồi sau chạy/bơi/tạ.`);
  }
  if (discipline < 75) {
    tips.push(`Mục tiêu tuần tới: log tối thiểu 6/7 ngày (hiện đạt ${discipline}%).`);
  }
  if (weekStrength.length === 0) {
    tips.push('Ghi thử 1–2 buổi tạ ở mục JRN → TẬP TẠ để theo dõi PR và tổng Volume.');
  } else if (prCount > 0) {
    tips.push(`Chúc mừng đạt ${prCount} PR mới tuần này! Tăng tạ +1–2.5kg ở buổi kế tiếp khi đủ reps.`);
  }
  if (tips.length === 0) {
    tips.push('Nhịp độ cân bằng rất tốt — duy trì thêm cân sáng đều để mở khóa Adaptive TDEE.');
  }

  return {
    summary: `• TB nạp: ${avgCal.toLocaleString('vi-VN')} kcal · Đạm: ${avgP}g/${baseTargets.proteinGoal}g · Kỷ luật ${discipline}%\n• Tập: ${weekWorkouts.length} buổi (+${totalBurn} kcal${totalRunSwimKm > 0 ? `, ${totalRunSwimKm.toFixed(1)} km` : ''}) · Volume tạ ${totalVolume.toLocaleString('vi-VN')} kg (${prCount} PR)\n${tips.map((t) => `→ ${t}`).join('\n')}`,
    usedLiveAI: false,
  };
}

/**
 * Gemini Vision OCR dedicated to packaged food Nutrition Facts tables (whey, yogurt, bars, drinks).
 * Reads exact per-serving calories & P/C/F instead of eyeballing food volume.
 */
export async function readNutritionLabelWithAI(opts: {
  imageBase64?: string;
  mimeType?: string;
  portionNote?: string;
  apiKey?: string;
}): Promise<EstimatedMealResult> {
  const key = opts.apiKey?.trim();
  if (!opts.imageBase64) {
    throw new Error('Hãy chụp hoặc chọn ảnh bảng thành phần dinh dưỡng (Nutrition Facts) trên bao bì trước nhé.');
  }
  if (!key) {
    throw new Error('Cần gắn Gemini API Key trong Cài đặt để đọc chữ trên bảng Nutrition Facts.');
  }

  const noteHint = opts.portionNote?.trim()
    ? `Người dùng ghi chú khẩu phần ăn thực tế: "${opts.portionNote.trim()}" (hãy nhân/chia đúng tỷ lệ khẩu phần này so với Serving Size trên nhãn!).`
    : 'Tính đúng cho 1 khẩu phần (1 serving) ghi trên nhãn.';

  const prompt = `Đọc chính xác bảng Nutrition Facts / Thành phần dinh dưỡng trên bao bì trong ảnh.
${noteHint}
Trả lời DUY NHẤT JSON hợp lệ, không markdown:
{"title":"tên sản phẩm + khẩu phần (VD: Whey Gold 1 muỗng 30g)","calories":number,"protein":number,"carbs":number,"fat":number,"note":"ghi rõ Serving Size đọc được từ nhãn"}`;

  const { json, model } = await generateWithFailover(
    key,
    () => ({
      contents: [
        {
          role: 'user',
          parts: [
            { text: prompt },
            {
              inline_data: {
                mime_type: opts.mimeType || 'image/jpeg',
                data: opts.imageBase64,
              },
            },
          ],
        },
      ],
      generationConfig: { temperature: 0.05, responseMimeType: 'application/json' },
    }),
    false,
    false
  );

  const cands = (json.candidates as Array<{ content?: { parts?: GeminiPart[] } }>) ?? [];
  const parsed = safeParseJsonObject(extractVisibleText(cands[0]?.content?.parts ?? []));
  return {
    title: String(parsed.title || 'Thực phẩm đóng gói'),
    calories: Math.max(0, Math.round(Number(parsed.calories) || 0)),
    protein: Math.max(0, Math.round(Number(parsed.protein) || 0)),
    carbs: Math.max(0, Math.round(Number(parsed.carbs) || 0)),
    fat: Math.max(0, Math.round(Number(parsed.fat) || 0)),
    note: String(parsed.note || `Đã đọc nhãn dinh dưỡng bằng ${model}.`),
    usedLiveAI: true,
    modelUsed: model,
  };
}

/**
 * Gemini multi-intent Omni-Capture parser (with seamless local fallback when offline or key empty).
 */
export async function parseOmniWithGemini(opts: {
  text: string;
  imageBase64?: string;
  mimeType?: string;
  apiKey?: string;
}): Promise<{
  meals: Array<{
    title: string;
    mealCategory: 'breakfast' | 'lunch' | 'dinner' | 'snack';
    calories: number;
    protein: number;
    carbs: number;
    fat: number;
  }>;
  weightKg?: number;
  workouts: Array<{
    title: string;
    sport: 'run' | 'swim' | 'cycle' | 'gym' | 'other';
    durationMin?: number;
    distanceKm?: number;
    pace?: string;
    avgHr?: number;
    caloriesBurned: number;
  }>;
  diary?: { noteLine: string; mood: 'happy' | 'calm' | 'focused' | 'tired' | 'grateful' };
  modelUsed: string;
}> {
  const key = opts.apiKey?.trim();
  if (!key) {
    throw new Error('Chưa có Gemini API Key — dùng bộ tách tức thì trên máy.');
  }
  const prompt = `Tách câu nhật ký tổng hợp của người dùng thành các mục dữ liệu riêng biệt (chỉ tạo mục nào thực sự được nhắc tới hoặc có trong ảnh):
Câu nhập: "${opts.text.trim() || '(phân tích ảnh đính kèm)'}"

Trả lời DUY NHẤT JSON hợp lệ, không markdown:
{
  "meals":[{"title":"...","mealCategory":"breakfast"|"lunch"|"dinner"|"snack","calories":450,"protein":25,"carbs":50,"fat":14}],
  "weightKg": null,
  "workouts":[{"title":"...","sport":"run"|"swim"|"cycle"|"gym"|"other","durationMin":30,"distanceKm":5,"pace":"5:30","avgHr":150,"caloriesBurned":320}],
  "diary": null
}
Lưu ý: "weightKg" chỉ điền khi người dùng nói về cân nặng cơ thể (25-250), KHÔNG lấy mức tạ bài tập. "diary" có dạng {"noteLine":"...","mood":"happy"|"calm"|"focused"|"tired"|"grateful"} nếu có cảm xúc/tâm sự.`;

  const parts: Array<Record<string, unknown>> = [{ text: prompt }];
  if (opts.imageBase64) {
    parts.push({
      inline_data: {
        mime_type: opts.mimeType || 'image/jpeg',
        data: opts.imageBase64,
      },
    });
  }

  const { json, model } = await generateWithFailover(
    key,
    () => ({
      contents: [{ role: 'user', parts }],
      generationConfig: { temperature: 0.12, responseMimeType: 'application/json' },
    }),
    false,
    false
  );
  const cands = (json.candidates as Array<{ content?: { parts?: GeminiPart[] } }>) ?? [];
  const parsed = safeParseJsonObject(extractVisibleText(cands[0]?.content?.parts ?? []));
  const validCats = ['breakfast', 'lunch', 'dinner', 'snack'];
  const validSports = ['run', 'swim', 'cycle', 'gym', 'other'];
  const validMoods = ['happy', 'calm', 'focused', 'tired', 'grateful'];

  const meals = Array.isArray(parsed.meals)
    ? (parsed.meals as Array<Record<string, unknown>>).map((m) => ({
        title: String(m.title || 'Bữa ăn'),
        mealCategory: (validCats.includes(String(m.mealCategory))
          ? String(m.mealCategory)
          : 'lunch') as 'breakfast' | 'lunch' | 'dinner' | 'snack',
        calories: Math.max(0, Math.round(Number(m.calories) || 0)),
        protein: Math.max(0, Math.round(Number(m.protein) || 0)),
        carbs: Math.max(0, Math.round(Number(m.carbs) || 0)),
        fat: Math.max(0, Math.round(Number(m.fat) || 0)),
      }))
    : [];

  const rawW = Number(parsed.weightKg);
  const weightKg = Number.isFinite(rawW) && rawW > 25 && rawW < 250 ? Number(rawW.toFixed(2)) : undefined;

  const workouts = Array.isArray(parsed.workouts)
    ? (parsed.workouts as Array<Record<string, unknown>>).map((w) => ({
        title: String(w.title || 'Tập luyện'),
        sport: (validSports.includes(String(w.sport))
          ? String(w.sport)
          : 'other') as 'run' | 'swim' | 'cycle' | 'gym' | 'other',
        durationMin: Number(w.durationMin) > 0 ? Math.round(Number(w.durationMin)) : undefined,
        distanceKm: Number(w.distanceKm) > 0 ? Number(Number(w.distanceKm).toFixed(2)) : undefined,
        pace: w.pace ? String(w.pace) : undefined,
        avgHr: Number(w.avgHr) > 0 ? Math.round(Number(w.avgHr)) : undefined,
        caloriesBurned: Math.max(20, Math.round(Number(w.caloriesBurned) || 200)),
      }))
    : [];

  const rawD = parsed.diary && typeof parsed.diary === 'object' ? (parsed.diary as Record<string, unknown>) : null;
  const diary =
    rawD && rawD.noteLine && String(rawD.noteLine).trim()
      ? {
          noteLine: String(rawD.noteLine).trim(),
          mood: (validMoods.includes(String(rawD.mood))
            ? String(rawD.mood)
            : 'calm') as 'happy' | 'calm' | 'focused' | 'tired' | 'grateful',
        }
      : undefined;

  return { meals, weightKg, workouts, diary, modelUsed: model };
}

/**
 * v3.3.0: Self-learning AI Workout Architect inside Unified Training Log.
 */
export async function askWorkoutCoachWithAI(opts: {
  question: string;
  history: Array<{ role: 'user' | 'assistant'; content: string }>;
  catalog: ExerciseDef[];
  workoutPlan: WeeklyWorkoutPlan;
  coachMemory?: CoachMemory;
  muscleSummary?: string;
  apiKey?: string;
}): Promise<{
  reply: string;
  suggestedPlan?: WeeklyWorkoutPlan;
  suggestedExerciseIds?: string[];
  learnedFact?: string;
  modelUsed?: string;
  usedLiveAI: boolean;
}> {
  const q = opts.question.trim();
  const key = opts.apiKey?.trim();

  if (!key) {
    const low = q.toLowerCase();
    const wantsPlan = /lịch|giáo án|split|buổi\/tuần|tuần|bơi|chạy/.test(low);
    const wantsSwap = /đau|mỏi|thay|bài|vai|lưng|ngực|chân|tay/.test(low);
    if (wantsPlan) {
      const includeSwim = /bơi|swim/.test(low);
      const includeRun = /chạy|run/.test(low);
      const base = opts.workoutPlan;
      const nextSchedule: Record<WeekdayKey, WeeklyWorkoutPlan['schedule'][WeekdayKey]> = {
        ...base.schedule,
        '1': {
          label: 'Push · Ngực Vai Tay sau',
          type: 'strength',
          exerciseIds: ['barbell_bench_press', 'incline_db_press', 'db_lateral_raise', 'triceps_pushdown'],
          targetNote: 'Tập trung kỹ thuật & Progressive Overload',
        },
        '2': includeSwim
          ? {
              label: 'Bơi tự do 1000m',
              type: 'swim',
              exerciseIds: ['swimming'],
              targetDistanceKm: 1,
              targetDurationMin: 30,
              targetNote: 'Giữ nhịp thở đều 1000m',
            }
          : {
              label: 'Pull · Lưng Xô Tay trước',
              type: 'strength',
              exerciseIds: ['pull_up', 'lat_pulldown', 'barbell_row', 'barbell_curl'],
            },
        '3': {
          label: 'Legs · Đùi Mông Core',
          type: 'strength',
          exerciseIds: ['barbell_squat', 'romanian_deadlift', 'leg_press', 'plank'],
        },
        '4': {
          label: 'Nghỉ phục hồi',
          type: 'rest',
          exerciseIds: [],
          targetNote: 'Giãn cơ, ngủ đủ & nạp đủ Đạm',
        },
        '5': {
          label: 'Upper · Thân trên cân bằng',
          type: 'strength',
          exerciseIds: ['overhead_press', 'cable_row', 'db_bench_press', 'face_pull'],
        },
        '6': includeRun
          ? {
              label: 'Chạy bộ Zone 2 · 5km',
              type: 'run',
              exerciseIds: ['treadmill_run'],
              targetDistanceKm: 5,
              targetDurationMin: 32,
            }
          : includeSwim
            ? {
                label: 'Bơi bền 1000m',
                type: 'swim',
                exerciseIds: ['swimming'],
                targetDistanceKm: 1,
                targetDurationMin: 30,
              }
            : {
                label: 'Cardio 5km hoặc Core',
                type: 'run',
                exerciseIds: ['treadmill_run'],
                targetDistanceKm: 5,
                targetDurationMin: 30,
              },
        '0': {
          label: 'Nghỉ phục hồi',
          type: 'rest',
          exerciseIds: [],
        },
      };
      return {
        reply:
          'Mình đã dựng sẵn giáo án cân bằng Tạ + Cardio (có ngày nghỉ phục hồi rõ ràng, tự đồng bộ Daily Quest). Bạn bấm "Áp dụng vào Lịch Tuần" bên dưới để nạp ngay — gắn thêm Gemini API Key trong CFG nếu muốn AI tùy biến sâu hơn nhé!',
        suggestedPlan: { reminderTime: base.reminderTime || '17:30', schedule: nextSchedule },
        learnedFact: includeSwim ? 'Ưu tiên giáo án kết hợp Tạ + Bơi 1000m' : undefined,
        usedLiveAI: false,
      };
    }

    if (wantsSwap) {
      const hits = suggestExercises(q, opts.catalog, 3);
      return {
        reply:
          hits.length > 0
            ? `Gợi ý nhanh từ danh mục chuẩn của bạn: ${hits.map((h) => h.canonicalName).join(', ')}. ${opts.muscleSummary ?? ''}`
            : `Bạn có thể chọn bài nhẹ khớp hơn từ danh mục bài tập. ${opts.muscleSummary ?? ''}`,
        suggestedExerciseIds: hits.map((h) => h.id),
        usedLiveAI: false,
      };
    }

    return {
      reply: `Trợ lý cục bộ sẵn sàng! ${opts.muscleSummary ?? ''} Hãy hỏi kiểu: "Lên lịch 4 buổi tạ + 2 buổi bơi 1000m" hoặc "Đau vai nên thay bài ngực nào?".`,
      usedLiveAI: false,
    };
  }

  // 65% smaller compact catalog & schedule payload for 2-3x faster response!
  const byGroup = new Map<string, string[]>();
  for (const e of opts.catalog) {
    const arr = byGroup.get(e.muscleGroup) ?? [];
    arr.push(e.id);
    byGroup.set(e.muscleGroup, arr);
  }
  const compactCatalog = Array.from(byGroup.entries())
    .map(([g, ids]) => `${g}: ${ids.join(', ')}`)
    .join('\n');

  const dayNames: Record<WeekdayKey, string> = {
    '1': 'T2', '2': 'T3', '3': 'T4', '4': 'T5', '5': 'T6', '6': 'T7', '0': 'CN',
  };
  const compactSchedule = (['1', '2', '3', '4', '5', '6', '0'] as WeekdayKey[])
    .map((dk) => {
      const d = opts.workoutPlan?.schedule?.[dk];
      return `${dayNames[dk]}(${dk}): ${d?.label ?? 'Nghỉ'} [${d?.type ?? 'rest'}]`;
    })
    .join(' | ');

  const memoryLines =
    opts.coachMemory?.learnedFacts?.length
      ? opts.coachMemory.learnedFacts.slice(-5).join('; ')
      : 'Chưa có';
  const recentHist = opts.history
    .slice(-4)
    .map((m) => `${m.role === 'user' ? 'U' : 'C'}: ${m.content.slice(0, 260)}`)
    .join('\n');

  const needsDeepPlan = /lịch|giáo án|sắp xếp|tuần|norwegian|4x4|long run|zone 2|plyo|explosive|iso|split|buổi/i.test(q);

  const prompt = `Bạn là AI Workout Architect đẳng cấp thể thao thành tích cao trong app Vault. Trả lời thực chiến, khoa học, tiếng Việt.
NHỚ VỀ USER: ${memoryLines}
CƠ HIỆN TẠI: ${opts.muscleSummary || 'Sẵn sàng'}
LỊCH HIỆN TẠI: ${compactSchedule}
GẦN ĐÂY:
${recentHist}

USER HỎI: "${q}"

ID BÀI TẬP CHUẨN (chỉ dùng ID có sẵn khi gắn exerciseIds):
${compactCatalog}

QUY TẮC LÊN LỊCH HYBRID (nếu user yêu cầu >7 buổi/tuần như chạy + tạ):
- Tách ngày chân nặng / plyometrics cách ngày chạy cường độ cao (Norwegian 4x4 / Long Run) ≥24-48h.
- Nếu cần tập kép Sáng/Chiều trong 1 ngày, ghi rõ vào "label" (VD: "Sáng: Chạy Zone 2 6km · Chiều: Upper Body") và ghi chi tiết bài plyo/iso/explosive + pace vào "targetNote".

Trả lời DUY NHẤT JSON hợp lệ, không markdown:
{
  "reply": "Tư vấn súc tích, rõ ràng theo từng gạch đầu dòng",
  "learnedFact": "1 ghi nhớ ngắn cần lưu nếu có, ngược lại null",
  "suggestedExerciseIds": ["id1"],
  "suggestedPlan": null hoặc {"reminderTime":"17:30","schedule":{"1":{"label":"...","type":"strength"|"run"|"swim"|"cycle"|"rest","exerciseIds":["..."],"targetDistanceKm":null,"targetDurationMin":null,"targetNote":"..."},"2":...,"3":...,"4":...,"5":...,"6":...,"0":...}}
}`;

  const { json, model } = await generateWithFailover(
    key,
    (modelId, { allowThinking }) => {
      const generationConfig: Record<string, unknown> = {
        temperature: 0.25,
        responseMimeType: 'application/json',
      };
      if (allowThinking && needsDeepPlan) {
        generationConfig.thinkingConfig = buildDeepThinkingConfig(modelId);
      }
      return {
        contents: [{ role: 'user', parts: [{ text: prompt }] }],
        generationConfig,
      };
    },
    needsDeepPlan,
    false,
    {
      tier: needsDeepPlan ? 'deep' : 'balanced',
      timeoutMs: needsDeepPlan ? 55000 : 28000,
    }
  );

  const cands = (json.candidates as Array<{ content?: { parts?: GeminiPart[] } }>) ?? [];
  const parsed = safeParseJsonObject(extractVisibleText(cands[0]?.content?.parts ?? []));
  const reply = String(parsed.reply || 'Mình đã cập nhật phân tích buổi tập cho bạn.');
  const learnedFact =
    typeof parsed.learnedFact === 'string' && parsed.learnedFact.trim().length >= 4
      ? parsed.learnedFact.trim()
      : undefined;

  const validCatIds = new Set(opts.catalog.map((e) => e.id));
  const suggestedExerciseIds = Array.isArray(parsed.suggestedExerciseIds)
    ? (parsed.suggestedExerciseIds as unknown[])
        .map((x) => String(x))
        .filter((id) => validCatIds.has(id))
        .slice(0, 4)
    : undefined;

  let suggestedPlan: WeeklyWorkoutPlan | undefined;
  const rawPlan = parsed.suggestedPlan as Record<string, unknown> | null | undefined;
  if (rawPlan && typeof rawPlan === 'object' && rawPlan.schedule && typeof rawPlan.schedule === 'object') {
    const rawSched = rawPlan.schedule as Record<string, Record<string, unknown>>;
    const days: WeekdayKey[] = ['1', '2', '3', '4', '5', '6', '0'];
    const validTypes = ['strength', 'run', 'swim', 'cycle', 'rest'];
    const built = {} as Record<WeekdayKey, WeeklyWorkoutPlan['schedule'][WeekdayKey]>;
    for (const dk of days) {
      const d = rawSched[dk] ?? {};
      const t = validTypes.includes(String(d.type)) ? String(d.type) : 'rest';
      const exIds = Array.isArray(d.exerciseIds)
        ? (d.exerciseIds as unknown[]).map((x) => String(x)).filter((id) => validCatIds.has(id))
        : [];
      const distKm = Number(d.targetDistanceKm);
      const durMin = Number(d.targetDurationMin);
      built[dk] = {
        label: String(d.label || (t === 'rest' ? 'Nghỉ phục hồi' : 'Buổi tập')),
        type: t as WeeklyWorkoutPlan['schedule'][WeekdayKey]['type'],
        exerciseIds: exIds,
        targetDistanceKm: Number.isFinite(distKm) && distKm > 0 ? Number(distKm.toFixed(2)) : undefined,
        targetDurationMin: Number.isFinite(durMin) && durMin > 0 ? Math.round(durMin) : undefined,
        targetNote: d.targetNote ? String(d.targetNote) : undefined,
      };
    }
    suggestedPlan = {
      reminderTime:
        typeof rawPlan.reminderTime === 'string' && rawPlan.reminderTime.includes(':')
          ? rawPlan.reminderTime
          : opts.workoutPlan.reminderTime || '17:30',
      schedule: built,
    };
  }

  return {
    reply,
    suggestedPlan,
    suggestedExerciseIds,
    learnedFact,
    modelUsed: model,
    usedLiveAI: true,
  };
}

/**
 * AI Engine v3 — Native Video Clip Coach & Form Checker:
 * Watches both visual movement/on-screen text AND spoken audio from:
 * - Uploaded local video clips (TikTok / Instagram Reels / Self-recorded form check via Gemini Files API)
 * - Public YouTube / YouTube Shorts URLs (direct zero-upload fileUri!)
 * Evaluates scientific validity, compares directly with user's WeeklyWorkoutPlan, MuscleRecovery & CoachMemory,
 * and returns 1-tap structured exercises ready to add into Exercise Catalog & Weekly Plan.
 */
export async function analyzeWorkoutVideoClipWithAI(opts: {
  source:
    | { kind: 'uploaded_file'; fileUri: string; mimeType: string; label?: string }
    | { kind: 'youtube_url'; url: string; label?: string };
  mode: VideoClipMode;
  detailMode?: VideoClipDetailMode;
  userNote?: string;
  catalog: ExerciseDef[];
  workoutPlan: WeeklyWorkoutPlan;
  coachMemory?: CoachMemory;
  muscleSummary?: string;
  apiKey?: string;
}): Promise<VideoClipAnalysisResult> {
  const key = opts.apiKey?.trim() || '';
  const detailMode: VideoClipDetailMode = opts.detailMode ?? 'fast';

  if (!key) {
    // Rich offline demo preview so UI & 1-tap import can still be inspected without an API key
    const demoExercises = normalizeClipExercises(
      opts.mode === 'form_check'
        ? [
            {
              name: 'Barbell Squat',
              muscleGroup: 'legs',
              equipment: 'barbell',
              setsRepsHint: '4×5 @ RPE 7.5',
              techniqueCue: 'Giữ gồng core (brace), gối mở theo mũi chân và hạ hông song song.',
            },
          ]
        : [
            {
              name: 'Plyo Depth Jump',
              muscleGroup: 'legs',
              equipment: 'bodyweight',
              setsRepsHint: '3×5 · nghỉ 120s',
              techniqueCue: 'Tiếp đất êm bằng nửa trước bàn chân, bật ngay lên cao nhất có thể.',
            },
            {
              name: 'Nordic Hamstring Curl',
              muscleGroup: 'legs',
              equipment: 'bodyweight',
              setsRepsHint: '3×6 · hạ chậm 3s',
              techniqueCue: 'Giữ thẳng trục vai-hông-gối, kiểm soát pha hạ gân kheo.',
            },
          ],
      opts.catalog
    );
    return {
      clipTitle:
        opts.mode === 'form_check'
          ? 'Demo Chấm Form Video (Chưa gắn Gemini API Key)'
          : 'Demo Phân Tích Clip Giáo Án (Chưa gắn Gemini API Key)',
      mode: opts.mode,
      verdictScore: 8,
      verdictBadge: opts.mode === 'form_check' ? 'CẦN KEY ĐỂ SOI FORM THẬT' : 'BẢN XEM TRƯỚC OFFLINE',
      summary:
        opts.mode === 'form_check'
          ? 'Gắn Gemini API Key trong Cài đặt (CFG) để AI Engine v3 xem trực tiếp video tự quay, chấm góc lưng/gối/quỹ đạo tạ và chỉ từng lỗi cần sửa.'
          : 'Gắn Gemini API Key trong Cài đặt (CFG) để AI Engine v3 xem trọn hình động tác + chữ + lời giảng trong clip TikTok/Reels/Shorts rồi so sánh thẳng với lịch tuần của bạn.',
      pros: [
        'Hỗ trợ nạp clip trực tiếp từ Ảnh iPhone qua Gemini Files API (không tràn RAM)',
        'Hỗ trợ dán thẳng link YouTube Shorts (0 MB upload)',
      ],
      risksOrMyths: [
        'Chưa có API Key nên kết quả trên là mẫu minh họa nút bấm 1 chạm.',
      ],
      fitWithUserSchedule:
        'Sau khi gắn Gemini Key, AI sẽ đối chiếu clip với lịch T2–CN và trạng thái phục hồi cơ của bạn để cảnh báo trùng tải hoặc quá tải gân kheo/khớp.',
      recommendedWeekday: '4',
      recommendedAction: 'append',
      extractedExercises: demoExercises,
      formFixes:
        opts.mode === 'form_check'
          ? [
              {
                area: 'Góc thân & Core',
                issue: 'Mẫu minh họa: cần gắn Gemini Key để soi khung hình thật',
                fix: 'Quay ngang 45°–90°, đủ sáng, dài 10–20 giây để AI chấm chuẩn nhất.',
              },
            ]
          : undefined,
      learnedFact: undefined,
      usedLiveAI: false,
    };
  }

  const dayNames: Record<WeekdayKey, string> = {
    '1': 'T2', '2': 'T3', '3': 'T4', '4': 'T5', '5': 'T6', '6': 'T7', '0': 'CN',
  };
  const compactSchedule = (['1', '2', '3', '4', '5', '6', '0'] as WeekdayKey[])
    .map((dk) => {
      const d = opts.workoutPlan?.schedule?.[dk];
      return `${dayNames[dk]}(${dk}): ${d?.label ?? 'Nghỉ'} [${d?.type ?? 'rest'}] (${d?.exerciseIds?.length ?? 0} bài)`;
    })
    .join(' | ');

  const memoryLines = opts.coachMemory?.learnedFacts?.length
    ? opts.coachMemory.learnedFacts.slice(-6).join('; ')
    : 'Chưa có';

  const mediaResolution = resolveClipMediaResolution(detailMode, opts.mode);
  const filePart: Record<string, unknown> =
    opts.source.kind === 'youtube_url'
      ? {
          file_data: {
            file_uri: opts.source.url,
          },
        }
      : {
          file_data: {
            file_uri: opts.source.fileUri,
            mime_type: opts.source.mimeType || 'video/mp4',
          },
        };

  const modeInstruction =
    opts.mode === 'form_check'
      ? `CHẾ ĐỘ: CHẤM FORM CÁ NHÂN (FORM CHECK) — Đây là clip user tự quay khi tập tạ hoặc chạy bộ/bơi.
Hãy quan sát kỹ từng khung hình động tác: trục cột sống/lưng, góc gối/hông, độ sâu (ROM), quỹ đạo thanh đòn/bước chân, tốc độ kiểm soát (tempo) và đối xứng trái-phải.
Liệt kê cụ thể các lỗi form + cách sửa thực chiến trong "formFixes", đồng thời nhận diện bài tập đang thực hiện vào "extractedExercises".`
      : `CHẾ ĐỘ: HỌC & PHẢN BIỆN CLIP GIÁO ÁN (TIKTOK / REELS / SHORTS) — Xem cả động tác, chữ trên màn hình và nghe lời giảng trong clip.
Hãy:
1. Bóc tách chính xác các bài tập / giáo án trong clip (tên tiếng Anh hoặc Việt chuẩn, nhóm cơ, dụng cụ, gợi ý sets×reps/pace, cue kỹ thuật).
2. Kiểm định khoa học nghiêm túc: vạch rõ điểm hay đáng học VÀ điểm thổi phồng / bro-science / rủi ro chấn thương nếu có.
3. So sánh trực tiếp với LỊCH TẬP HIỆN TẠI, TRẠNG THÁI CƠ & TRÍ NHỚ CỦA USER để kết luận bài này có hợp không và nên xếp vào thứ nào ("1".."6","0") để không bị chồng tải (VD tách chân nặng/plyo khỏi chạy Norwegian 4x4 hoặc Long Run).`;

  const prompt = `Bạn là Tiến sĩ Khoa học Thể thao & AI Workout Architect trong app Vault. Trả lời 100% tiếng Việt súc tích, sắc bén, thực chiến.
${modeInstruction}

HỒ SƠ USER:
- Trí nhớ & tiền sử: ${memoryLines}
- Trạng thái cơ hiện tại: ${opts.muscleSummary || 'Sẵn sàng'}
- Lịch tuần hiện tại: ${compactSchedule}
${opts.userNote?.trim() ? `- Câu hỏi thêm của user: "${opts.userNote.trim()}"` : ''}

Trả lời DUY NHẤT JSON hợp lệ, không markdown:
{
  "clipTitle": "Tiêu đề ngắn gọn mô tả nội dung clip",
  "verdictScore": 1 đến 10,
  "verdictBadge": "Nhãn ngắn IN HOA 2-4 từ (VD: RẤT ĐÁNG TẬP / CẦN ĐIỀU CHỈNH / CẨN THẬN BRO-SCIENCE / FORM TỐT)",
  "summary": "Tóm tắt 2-3 câu về nội dung/động tác chính trong clip",
  "pros": ["Điểm tốt 1", "Điểm tốt 2"],
  "risksOrMyths": ["Cảnh báo/lỗi/bro-science 1 (nếu có)"],
  "fitWithUserSchedule": "So sánh trực tiếp với lịch T2-CN & cơ hiện tại của user: nên dùng hay bỏ, tránh xếp sát ngày nào",
  "recommendedWeekday": "1"|"2"|"3"|"4"|"5"|"6"|"0"|null,
  "recommendedAction": "append"|"replace",
  "extractedExercises": [
    {
      "name": "Tên bài tập chuẩn (EN hoặc VI phổ biến)",
      "muscleGroup": "chest"|"back"|"legs"|"shoulders"|"arms"|"core"|"cardio"|"other",
      "equipment": "barbell"|"dumbbell"|"machine"|"cable"|"bodyweight"|"other",
      "setsRepsHint": "VD: 3×8-10 hoặc 4×4p 90% HR",
      "techniqueCue": "1 câu kỹ thuật đắt giá nhất rút từ clip"
    }
  ],
  "formFixes": [
    {"area": "Vùng cơ thể (VD: Lưng dưới / Gối / Đáp chân)", "issue": "Lỗi quan sát thấy", "fix": "Cách sửa cụ thể"}
  ],
  "learnedFact": "1 ghi nhớ ngắn cần lưu vào trí nhớ AI Coach nếu hữu ích, ngược lại null"
}`;

  const { json, model } = await generateWithFailover(
    key,
    (modelId, { allowThinking }) => {
      const generationConfig: Record<string, unknown> = {
        temperature: 0.22,
        responseMimeType: 'application/json',
        mediaResolution,
      };
      if (allowThinking) {
        generationConfig.thinkingConfig = buildDeepThinkingConfig(modelId);
      }
      return {
        contents: [
          {
            role: 'user',
            parts: [filePart, { text: prompt }],
          },
        ],
        generationConfig,
      };
    },
    opts.mode === 'form_check' || detailMode === 'detailed',
    false,
    {
      tier: opts.mode === 'form_check' || detailMode === 'detailed' ? 'deep' : 'balanced',
      timeoutMs: 75000,
    }
  );

  const cands = (json.candidates as Array<{ content?: { parts?: GeminiPart[] } }>) ?? [];
  const parsed = safeParseJsonObject(extractVisibleText(cands[0]?.content?.parts ?? []));

  const validDays: WeekdayKey[] = ['1', '2', '3', '4', '5', '6', '0'];
  const rawDay = String(parsed.recommendedWeekday ?? '');
  const recommendedWeekday = validDays.includes(rawDay as WeekdayKey)
    ? (rawDay as WeekdayKey)
    : undefined;

  const rawExercises = Array.isArray(parsed.extractedExercises)
    ? (parsed.extractedExercises as RawClipExerciseInput[])
    : [];
  const extractedExercises = normalizeClipExercises(rawExercises, opts.catalog);

  const formFixes: VideoClipFormFix[] | undefined = Array.isArray(parsed.formFixes)
    ? (parsed.formFixes as Array<Record<string, unknown>>)
        .map((x) => ({
          area: String(x?.area ?? '').trim(),
          issue: String(x?.issue ?? '').trim(),
          fix: String(x?.fix ?? '').trim(),
        }))
        .filter((x) => x.area && (x.issue || x.fix))
        .slice(0, 6)
    : undefined;

  const rawScore = Number(parsed.verdictScore);
  const verdictScore = Number.isFinite(rawScore)
    ? Math.max(1, Math.min(10, Math.round(rawScore)))
    : 7;

  return {
    clipTitle: String(parsed.clipTitle || opts.source.label || 'Phân tích Clip tập luyện'),
    mode: opts.mode,
    verdictScore,
    verdictBadge: String(parsed.verdictBadge || (verdictScore >= 8 ? 'RẤT ĐÁNG TẬP' : 'CẦN ĐIỀU CHỈNH')),
    summary: String(parsed.summary || 'Đã phân tích xong nội dung video.'),
    pros: Array.isArray(parsed.pros)
      ? (parsed.pros as unknown[]).map((s) => String(s).trim()).filter(Boolean).slice(0, 5)
      : [],
    risksOrMyths: Array.isArray(parsed.risksOrMyths)
      ? (parsed.risksOrMyths as unknown[]).map((s) => String(s).trim()).filter(Boolean).slice(0, 5)
      : [],
    fitWithUserSchedule: String(
      parsed.fitWithUserSchedule || 'Hãy kiểm tra lại mức hồi phục cơ trước khi chèn vào lịch tuần.'
    ),
    recommendedWeekday,
    recommendedAction: parsed.recommendedAction === 'replace' ? 'replace' : 'append',
    extractedExercises,
    formFixes: formFixes && formFixes.length > 0 ? formFixes : undefined,
    learnedFact:
      typeof parsed.learnedFact === 'string' && parsed.learnedFact.trim().length >= 4
        ? parsed.learnedFact.trim()
        : undefined,
    modelUsed: model,
    usedLiveAI: true,
  };
}
