import type { DiaryEntry, LogEntry, UserSettings } from '../types';
import { extractBase64Parts } from './imageUtils';
import { matchLocalFood } from './vietnameseFoods';

export interface EstimatedMealResult {
  title: string;
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
  note: string;
  usedLiveAI: boolean;
}

export interface AIResponseResult {
  text: string;
  sources: Array<{ title: string; uri: string }>;
  usedLiveAI: boolean;
}

interface GeminiPart {
  text?: string;
  thought?: boolean;
}

const API_BASE = 'https://generativelanguage.googleapis.com/v1beta';

// Cache resolved model per API key for this browser session
const modelCache = new Map<string, string>();

async function extractGeminiError(res: Response): Promise<string> {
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
  if (res.status === 400 && /api key/i.test(cleanDetail)) {
    return `API Key không hợp lệ (${res.status}): ${cleanDetail}`;
  }
  if (res.status === 403) {
    return `API Key bị từ chối quyền truy cập (${res.status}): ${cleanDetail || 'Kiểm tra giới hạn key trên Google AI Studio.'}`;
  }
  if (res.status === 429) {
    return `Hết lượt miễn phí tạm thời / quá tốc độ (${res.status}): ${cleanDetail || 'Thử lại sau vài giây.'}`;
  }
  if (res.status === 404) {
    return `Model không tồn tại hoặc chưa mở cho key này (${res.status}): ${cleanDetail}`;
  }
  return cleanDetail
    ? `Gemini API lỗi (HTTP ${res.status}): ${cleanDetail}`
    : `Gemini API lỗi (HTTP ${res.status}).`;
}

function isSuitableTextModel(name: string): boolean {
  const lower = name.toLowerCase();
  if (!lower.startsWith('models/gemini')) return false;
  const blocked = [
    'embedding',
    'imagen',
    'veo',
    'tts',
    'audio',
    'live',
    'robotics',
    'computer-use',
    'aqa',
  ];
  return !blocked.some((b) => lower.includes(b));
}

function pickBestFlashModel(modelNames: string[]): string | null {
  const clean = modelNames
    .filter(isSuitableTextModel)
    .map((n) => n.replace(/^models\//, ''));

  if (clean.length === 0) return null;

  // Prefer modern fast Flash models that are stable and generous on free tier
  const score = (id: string): number => {
    const lower = id.toLowerCase();
    let s = 0;
    if (lower.includes('flash')) s += 100;
    if (lower.includes('lite')) s -= 5;
    if (lower.includes('exp') || lower.includes('preview')) s -= 15;
    const match = lower.match(/gemini-(\d+)(?:\.(\d+))?/);
    if (match) {
      s += Number(match[1]) * 20 + Number(match[2] ?? 0) * 2;
    }
    if (lower.includes('pro')) s -= 10;
    return s;
  };

  clean.sort((a, b) => score(b) - score(a));
  return clean[0] ?? null;
}

async function resolveGeminiModel(apiKey: string): Promise<string> {
  const key = apiKey.trim();
  const cached = modelCache.get(key);
  if (cached) return cached;

  const res = await fetch(`${API_BASE}/models?key=${encodeURIComponent(key)}`);
  if (!res.ok) {
    throw new Error(await extractGeminiError(res));
  }
  const json = await res.json();
  const models: Array<{ name?: string; supportedGenerationMethods?: string[] }> =
    json?.models ?? [];

  const supported = models
    .filter((m) => m.name && m.supportedGenerationMethods?.includes('generateContent'))
    .map((m) => m.name as string);

  const chosen = pickBestFlashModel(supported) ?? 'gemini-2.5-flash';
  modelCache.set(key, chosen);
  return chosen;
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

export async function testGeminiApiKey(apiKey: string): Promise<{ model: string }> {
  const key = apiKey.trim();
  if (!key) {
    throw new Error('Bạn chưa nhập API Key.');
  }
  modelCache.delete(key);
  const model = await resolveGeminiModel(key);
  const res = await fetch(
    `${API_BASE}/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(key)}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ role: 'user', parts: [{ text: 'Trả lời 1 chữ: OK' }] }],
        generationConfig: { maxOutputTokens: 16 },
      }),
    }
  );
  if (!res.ok) {
    throw new Error(await extractGeminiError(res));
  }
  return { model };
}

export async function estimateMealWithAI(opts: {
  description: string;
  photoDataUrl?: string;
  apiKey?: string;
}): Promise<EstimatedMealResult> {
  const key = opts.apiKey?.trim();
  const base64 = opts.photoDataUrl ? extractBase64Parts(opts.photoDataUrl) : null;

  if (key) {
    const model = await resolveGeminiModel(key);
    const parts: Array<Record<string, unknown>> = [
      {
        text: `Bạn là chuyên gia dinh dưỡng. Hãy ước lượng calo và macro cho món ăn sau (ưu tiên món ăn Việt Nam nếu có).
Mô tả của người dùng: "${opts.description || 'Phân tích qua ảnh món ăn'}"
Trả lời DUY NHẤT một JSON hợp lệ, không markdown, với cấu trúc:
{"title":"tên món ngắn gọn tiếng Việt","calories":number,"protein":number,"carbs":number,"fat":number,"note":"nhận xét ngắn gọn 1 câu"}`,
      },
    ];

    if (base64) {
      parts.push({
        inline_data: {
          mime_type: base64.mimeType,
          data: base64.data,
        },
      });
    }

    const res = await fetch(
      `${API_BASE}/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(key)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ role: 'user', parts }],
          generationConfig: {
            temperature: 0.2,
            responseMimeType: 'application/json',
          },
        }),
      }
    );

    if (!res.ok) {
      throw new Error(await extractGeminiError(res));
    }

    const json = await res.json();
    const resParts: GeminiPart[] = json?.candidates?.[0]?.content?.parts ?? [];
    const rawText = extractVisibleText(resParts);
    const parsed = safeParseJsonObject(rawText);
    return {
      title: String(parsed.title || opts.description || 'Món ăn'),
      calories: Math.max(0, Math.round(Number(parsed.calories) || 0)),
      protein: Math.max(0, Math.round(Number(parsed.protein) || 0)),
      carbs: Math.max(0, Math.round(Number(parsed.carbs) || 0)),
      fat: Math.max(0, Math.round(Number(parsed.fat) || 0)),
      note: String(parsed.note || `Ước lượng tự động bằng ${model}.`),
      usedLiveAI: true,
    };
  }

  // Friendly offline fallback using Vietnamese food dictionary
  const matched = matchLocalFood(opts.description);
  if (matched) {
    return {
      title: matched.name,
      calories: matched.calories,
      protein: matched.protein,
      carbs: matched.carbs,
      fat: matched.fat,
      note: 'Ước lượng nhanh từ thư viện món Việt nội bộ (thêm Gemini API Key để phân tích ảnh thật).',
      usedLiveAI: false,
    };
  }

  return {
    title: opts.description.trim() || 'Món ăn mới',
    calories: 400,
    protein: 20,
    carbs: 45,
    fat: 14,
    note: 'Gợi ý tạm 400 kcal. Bạn có thể tự chỉnh số liệu hoặc gắn Gemini API Key để AI nhìn ảnh ước lượng chính xác.',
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
- Macro hôm nay: Đạm ${todayProtein}g/${settings.proteinGoal}g | Tinh bột ${todayCarbs}g/${settings.carbsGoal}g | Béo ${todayFat}g/${settings.fatGoal}g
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
    const model = await resolveGeminiModel(key);
    const endpoint = `${API_BASE}/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(key)}`;

    const buildBody = (withThinking: boolean, withSearch: boolean) => {
      const generationConfig: Record<string, unknown> = {
        temperature: opts.mode === 'thinking' ? 0.5 : 0.7,
      };
      if (withThinking) {
        generationConfig.thinkingConfig = isGemini3OrNewer(model)
          ? { thinkingLevel: 'medium' }
          : { thinkingBudget: 2048 };
      }

      return {
        system_instruction: {
          parts: [
            {
              text: `Bạn là Lumi AI — trợ lý cá nhân tối giản, ấm áp, tinh tế như phong cách Apple. Hãy trả lời ngắn gọn, rõ ràng bằng tiếng Việt, thực tế và có chiều sâu.
${contextText ? `\nDưới đây là dữ liệu cá nhân hiện tại để tham khảo khi phù hợp:\n${contextText}` : ''}`,
            },
          ],
        },
        contents: [
          {
            role: 'user',
            parts: [{ text: opts.prompt }],
          },
        ],
        generationConfig,
        ...(withSearch ? { tools: [{ google_search: {} }] } : {}),
      };
    };

    let res = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(
        buildBody(opts.mode === 'thinking', opts.mode === 'research')
      ),
    });

    // If thinkingConfig or google_search fails with 400 on a model variant, retry gracefully
    if (!res.ok && res.status === 400 && opts.mode !== 'standard') {
      res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(buildBody(false, false)),
      });
    }

    if (!res.ok) {
      throw new Error(await extractGeminiError(res));
    }

    const json = await res.json();
    const parts: GeminiPart[] = json?.candidates?.[0]?.content?.parts ?? [];
    const text = extractVisibleText(parts);

    const chunks: Array<{ web?: { title?: string; uri?: string } }> =
      json?.candidates?.[0]?.groundingMetadata?.groundingChunks ?? [];
    const sources = chunks
      .map((c) => c.web)
      .filter((w): w is { title: string; uri: string } => Boolean(w?.uri))
      .map((w) => ({ title: w.title || w.uri, uri: w.uri }));

    return {
      text: text || 'Mình chưa nhận được nội dung phản hồi rõ ràng, bạn thử hỏi lại nhé.',
      sources,
      usedLiveAI: true,
    };
  }

  // Helpful local fallback when no API key is set yet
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
        'Gợi ý nhanh cho bữa tiếp theo:\n- Ức gà/cá hồi áp chảo + cơm gạo lứt + rau xanh (~480 kcal)\n- Phở bò tái ít bánh (~410 kcal)\n- Salad trứng luộc + bơ (~360 kcal)';
    } else if (remaining > 150) {
      reply +=
        'Bạn còn khoảng vừa cho 1 bữa nhẹ: sữa chua Hy Lạp + trái cây, 2 quả trứng luộc hoặc ly matcha latte ít đường.';
    } else {
      reply += 'Lượng calo hôm nay gần chạm mục tiêu rồi — ưu tiên uống nước lọc và vận động nhẹ nhé.';
    }
  } else if (q.includes('nhật ký') || q.includes('tóm tắt') || q.includes('hôm nay')) {
    const todayMoments = opts.entries.filter((e) => e.date === opts.todayKey);
    const diaryToday = opts.diaries.find((d) => d.date === opts.todayKey);
    reply = `Tóm tắt nhanh ngày **${opts.todayKey}**:\n- **${todayMoments.length}** mục đã ghi (${todayMeals.length} bữa ăn)\n- Tổng calo: **${eaten} kcal**\n${diaryToday ? `- Nhật ký: *"${diaryToday.title}"* — ${diaryToday.content.slice(0, 100)}...` : '- Chưa có dòng nhật ký hôm nay.'}`;
  } else {
    reply =
      'Mình đang chạy ở **chế độ nội bộ (chưa gắn API Key)** nên chỉ đọc trực tiếp được calo & nhật ký của bạn.\n\nĐể mở khóa **AI tư duy sâu**, **nhìn ảnh món ăn tính calo** và **Research tìm kiếm web**, bạn chỉ cần vào **Cài đặt → Gemini API Key** (lấy miễn phí trên Google AI Studio) và dán vào là xong!';
  }

  return {
    text: reply,
    sources: [],
    usedLiveAI: false,
  };
}
