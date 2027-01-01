import type {
  BeverageType,
  ExerciseDef,
  MealCategory,
  MoodType,
  SportType,
} from '../types';
import { matchLocalFood } from './vietnameseFoods';
import { parseStrengthLocally, type ParsedStrengthExerciseItem } from './aiService';
import { estimateCardioCalories, estimateStrengthCalories, computeExerciseVolume } from './exerciseCatalog';
import { detectBeverageFromMealTitle } from './hydrationEngine';

export interface OmniMealDraft {
  kind: 'meal';
  title: string;
  mealCategory: MealCategory;
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
}

export interface OmniWeightDraft {
  kind: 'weight';
  weightKg: number;
}

export interface OmniWorkoutDraft {
  kind: 'workout';
  title: string;
  sport: SportType;
  durationMin?: number;
  distanceKm?: number;
  pace?: string;
  avgHr?: number;
  caloriesBurned: number;
  strengthItems?: ParsedStrengthExerciseItem[];
}

export interface OmniDiaryDraft {
  kind: 'diary';
  noteLine: string;
  mood: MoodType;
}

export interface OmniWaterDraft {
  kind: 'water';
  beverageType: BeverageType;
  label: string;
  volumeMl: number;
  effectiveMl: number;
  caffeineMg?: number;
  hasElectrolytes?: boolean;
}

export type OmniParsedItem =
  | OmniMealDraft
  | OmniWeightDraft
  | OmniWorkoutDraft
  | OmniDiaryDraft
  | OmniWaterDraft;

export interface OmniParseResult {
  items: OmniParsedItem[];
  usedLiveAI: boolean;
  summary: string;
}

function guessMealCategory(segment: string, nowHour = new Date().getHours()): MealCategory {
  const s = segment.toLowerCase();
  if (/(?:^|[\s,;])(sáng|bữa sáng|ăn sáng|breakfast)(?=$|[\s,;:.!?])/i.test(s)) return 'breakfast';
  if (/(?:^|[\s,;])(trưa|bữa trưa|ăn trưa|lunch)(?=$|[\s,;:.!?])/i.test(s)) return 'lunch';
  if (/(?:^|[\s,;])(tối|chiều tối|bữa tối|ăn tối|dinner)(?=$|[\s,;:.!?])/i.test(s)) return 'dinner';
  if (/(?:^|[\s,;])(xế|ăn vặt|ăn nhẹ|phụ|snack|cà phê|trà)(?=$|[\s,;:.!?])/i.test(s)) return 'snack';
  return nowHour < 10 ? 'breakfast' : nowHour < 14 ? 'lunch' : nowHour < 17 ? 'snack' : 'dinner';
}

function detectMood(text: string): MoodType | null {
  const s = text.toLowerCase();
  if (/(?:^|[\s,;])(mệt|đuối|kiệt sức|buồn ngủ|oải|đau cơ)(?=$|[\s,;:.!?])/i.test(s)) return 'tired';
  if (/(?:^|[\s,;])(biết ơn|hạnh phúc|may mắn|ấm áp)(?=$|[\s,;:.!?])/i.test(s)) return 'grateful';
  if (/(?:^|[\s,;])(tập trung|năng suất|hiệu quả|xong việc|deep work)(?=$|[\s,;:.!?])/i.test(s)) return 'focused';
  if (/(?:^|[\s,;])(vui|tuyệt|sảng khoái|hứng khởi|phấn chấn|ngon)(?=$|[\s,;:.!?])/i.test(s)) return 'happy';
  if (/(?:^|[\s,;])(thư thả|nhẹ nhàng|bình yên|thoải mái|chill|dễ chịu)(?=$|[\s,;:.!?])/i.test(s)) return 'calm';
  return null;
}

const FOOD_HINT_RE =
  /(?:^|[\s,;])(ăn|uống|bữa|cơm|phở|bún|miến|bánh|trứng|ức gà|thịt|cá|tôm|bò|heo|rau|sữa|whey|yến mạch|chuối|táo|cà phê|trà|xôi|cháo|hủ tiếu|mì|lẩu|salad|yogurt)(?=$|[\s,;:.!?])/i;

const BODY_WEIGHT_RE =
  /(?:^|[\s,;])(?:cân(?:\s+nặng|\s+sáng)?|nặng|sáng\s+nay(?:\s+cân)?|sáng\s+cân|weight|bw)\s*[:=]?\s*(\d{2,3}(?:[.,]\d{1,2})?)\s*(?:kg|kí|ký)(?=$|[\s,;.!?)])/i;

const STANDALONE_MORNING_KG_RE =
  /^\s*(?:sáng(?:\s+nay)?\s+)?(\d{2,3}[.,]\d{1,2})\s*(?:kg|kí|ký)\s*$/i;

const DIARY_EXPLICIT_RE =
  /(?:^|[\s,;])(?:nhật ký|ghi sổ|sổ|cảm thấy|tâm trạng)\s*[:\-]?\s*(.+)$/i;

/**
 * Deterministic zero-latency offline parser splitting 1 natural Vietnamese/English
 * sentence into Weight + Meal(s) + Workout/Strength + Diary mood/note!
 */
export function parseOmniTextLocally(
  rawText: string,
  catalog: ExerciseDef[],
  nowHour = new Date().getHours()
): OmniParseResult {
  if (!rawText || typeof rawText !== 'string' || !rawText.trim()) {
    return { items: [], usedLiveAI: false, summary: '' };
  }

  const items: OmniParsedItem[] = [];
  let working = rawText.trim();

  // 1. Extract explicit body weight first so "sáng 68.2kg" isn't confused with barbell kg
  const bwMatch = BODY_WEIGHT_RE.exec(working);
  if (bwMatch) {
    const w = Number(bwMatch[1].replace(',', '.'));
    if (Number.isFinite(w) && w > 25 && w < 260) {
      items.push({ kind: 'weight', weightKg: Number(w.toFixed(2)) });
      working = working.replace(bwMatch[0], ' , ');
    }
  }

  // Split remaining text on semicolons, newlines, or commas NOT inside decimal numbers (e.g. 68,2)
  const rawChunks = working
    .split(/[\n;]+|(?<!\d),|,(?!\d)/g)
    .map((c) => c.trim())
    .filter(Boolean);

  const workoutCandidateChunks: string[] = [];

  for (const chunk of rawChunks) {
    // Standalone decimal body weight like "68.2kg"
    const sw = STANDALONE_MORNING_KG_RE.exec(chunk);
    if (sw && !items.some((x) => x.kind === 'weight')) {
      const w = Number(sw[1].replace(',', '.'));
      if (Number.isFinite(w) && w > 30 && w < 220) {
        items.push({ kind: 'weight', weightKg: Number(w.toFixed(2)) });
        continue;
      }
    }

    // Explicit diary note chunk
    const dm = DIARY_EXPLICIT_RE.exec(chunk);
    if (dm && dm[1]?.trim()) {
      items.push({
        kind: 'diary',
        noteLine: dm[1].trim(),
        mood: detectMood(dm[1]) ?? 'calm',
      });
      continue;
    }

    // Explicit water / zero-cal hydration chunk (e.g. "uống 500ml nước", "2 ly nước", "1 bình 750ml", "uống điện giải")
    const isZeroCalDrinkChunk =
      /(?:nước lọc|nước suối|nước khoáng|nước ấm|\bwater\b|điện giải|oresol|revive|pocari|electrolyte)/i.test(chunk) ||
      /(?:uống|nạp)\s+(?:\d+\s*(?:ml|lít|lit|l\b|ly|cốc|chai|bình)|nước\b)/i.test(chunk);
    if (isZeroCalDrinkChunk) {
      const bev = detectBeverageFromMealTitle(chunk) ?? detectBeverageFromMealTitle(`${chunk} nước lọc`);
      if (bev && (bev.type === 'water' || bev.type === 'electrolyte')) {
        items.push({
          kind: 'water',
          beverageType: bev.type,
          label: bev.label,
          volumeMl: bev.volumeMl,
          effectiveMl: bev.effectiveMl,
          caffeineMg: bev.caffeineMg > 0 ? bev.caffeineMg : undefined,
          hasElectrolytes: bev.hasElectrolytes || undefined,
        });
        continue;
      }
    }

    // Check if chunk is strength/cardio first (unless it clearly starts with eating verbs)
    const startsWithEat = /^\s*(?:sáng\s+|trưa\s+|tối\s+|chiều\s+)?(?:ăn|uống|bữa)\b/i.test(chunk);
    if (!startsWithEat) {
      const parsedEx = parseStrengthLocally(chunk, catalog);
      if (
        parsedEx.length > 0 &&
        (parsedEx.some((p) => p.exerciseId || p.isCardio) ||
          /\b(\d+\s*x\s*\d+|chạy|bơi|đạp xe|pace|km\b)/i.test(chunk))
      ) {
        workoutCandidateChunks.push(chunk);
        continue;
      }
    }

    // Check food match (Vietnamese food DB or explicit kcal / food keywords)
    const matchedFood = matchLocalFood(chunk);
    const kcalMatch = /(\d{2,4})\s*(?:kcal|calo|cal)\b/i.exec(chunk);
    if (matchedFood || FOOD_HINT_RE.test(chunk) || kcalMatch) {
      const cat = guessMealCategory(chunk, nowHour);
      const cleanTitle = chunk
        .replace(/^\s*(?:sáng(?:\s+nay)?|trưa(?:\s+nay)?|tối(?:\s+nay)?|chiều(?:\s+nay)?)\s+/i, '')
        .replace(/^\s*(?:ăn|uống)\s+/i, '')
        .replace(/\(\s*\d+\s*(?:kcal|calo|cal)\s*\)/gi, '')
        .trim();

      const explicitKcal = kcalMatch ? Number(kcalMatch[1]) : undefined;
      const pMatch = /(\d{1,3})\s*g?\s*(?:đạm|protein|pro)(?=$|[\s,;:.!?)])/i.exec(chunk);
      const cMatch = /(\d{1,3})\s*g?\s*(?:carb|tinh bột)(?=$|[\s,;:.!?)])/i.exec(chunk);
      const fMatch = /(\d{1,3})\s*g?\s*(?:béo|fat)(?=$|[\s,;:.!?)])/i.exec(chunk);

      const cal =
        explicitKcal && explicitKcal > 0
          ? explicitKcal
          : matchedFood
            ? matchedFood.calories
            : 400;
      const pro = pMatch
        ? Number(pMatch[1])
        : matchedFood
          ? matchedFood.protein
          : Math.round((cal * 0.25) / 4);
      const carb = cMatch
        ? Number(cMatch[1])
        : matchedFood
          ? matchedFood.carbs
          : Math.round((cal * 0.48) / 4);
      const fat = fMatch
        ? Number(fMatch[1])
        : matchedFood
          ? matchedFood.fat
          : Math.round((cal * 0.27) / 9);

      items.push({
        kind: 'meal',
        title: (cleanTitle || matchedFood?.name || 'Bữa ăn').slice(0, 80),
        mealCategory: cat,
        calories: cal,
        protein: pro,
        carbs: carb,
        fat,
      });
      continue;
    }

    // Check pure mood / reflection chunk
    const moodHit = detectMood(chunk);
    if (moodHit && chunk.length >= 6) {
      items.push({
        kind: 'diary',
        noteLine: chunk,
        mood: moodHit,
      });
    }
  }

  // Merge workout chunks together so "chạy 5km, pace 5:30, hr 150" stays 1 unified workout!
  if (workoutCandidateChunks.length > 0) {
    const joinedWorkout = workoutCandidateChunks.join(', ');
    const exList = parseStrengthLocally(joinedWorkout, catalog);
    const cardioItems = exList.filter((e) => e.isCardio);
    const strengthItems = exList.filter((e) => !e.isCardio);

    for (const c of cardioItems) {
      const sport: SportType =
        c.exerciseId === 'swimming'
          ? 'swim'
          : c.exerciseId === 'cycling'
            ? 'cycle'
            : 'run';
      const kcal = estimateCardioCalories(c.exerciseId || 'treadmill_run', c.cardio);
      items.push({
        kind: 'workout',
        title: c.canonicalName || 'Cardio',
        sport,
        durationMin: c.cardio?.durationMin,
        distanceKm: c.cardio?.distanceKm,
        pace: c.cardio?.pace || undefined,
        avgHr: c.cardio?.avgHr,
        caloriesBurned: Math.max(40, kcal || 220),
      });
    }

    if (strengthItems.length > 0) {
      const vol = strengthItems.reduce(
        (s, x) => s + computeExerciseVolume(x.sets),
        0
      );
      const dur = Math.max(25, strengthItems.length * 14);
      const kcal = estimateStrengthCalories(dur, vol);
      items.push({
        kind: 'workout',
        title:
          strengthItems.length === 1
            ? strengthItems[0].canonicalName
            : `Tập tạ (${strengthItems.length} bài)`,
        sport: 'gym',
        durationMin: dur,
        caloriesBurned: kcal,
        strengthItems,
      });
    }
  }

  // If user mentioned a strong mood inside a workout/meal sentence without a separate diary item, capture a subtle note
  if (!items.some((i) => i.kind === 'diary') && items.length > 0) {
    const overallMood = detectMood(rawText);
    if (
      overallMood &&
      /(?:^|[\s,;])(nhưng|cảm thấy|tâm trạng|hôm nay|sảng khoái|đuối|kiệt sức|biết ơn)(?=$|[\s,;:.!?])/i.test(rawText)
    ) {
      items.push({
        kind: 'diary',
        noteLine: rawText.trim(),
        mood: overallMood,
      });
    }
  }

  return {
    items,
    usedLiveAI: false,
    summary:
      items.length > 0
        ? `Tách nhanh ${items.length} mục (chế độ tức thì trên máy).`
        : 'Chưa nhận ra mục cụ thể — thử ghi rõ món ăn, số kg cân nặng, hoặc bài tập nhé.',
  };
}
