export interface FoodPreset {
  keywords: string[];
  name: string;
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
}

export const VIETNAMESE_FOOD_PRESETS: FoodPreset[] = [
  {
    keywords: ['phở', 'pho'],
    name: 'Phở bò tái (1 tô vừa)',
    calories: 450,
    protein: 28,
    carbs: 58,
    fat: 12,
  },
  {
    keywords: ['bún bò', 'bun bo'],
    name: 'Bún bò Huế (1 tô)',
    calories: 520,
    protein: 30,
    carbs: 62,
    fat: 16,
  },
  {
    keywords: ['cơm tấm', 'com tam'],
    name: 'Cơm tấm sườn bì chả',
    calories: 680,
    protein: 34,
    carbs: 82,
    fat: 24,
  },
  {
    keywords: ['bánh mì', 'banh mi'],
    name: 'Bánh mì thịt trứng',
    calories: 420,
    protein: 18,
    carbs: 48,
    fat: 17,
  },
  {
    keywords: ['cà phê sữa', 'ca phe sua', 'bạc xỉu', 'bac xiu'],
    name: 'Cà phê sữa đá',
    calories: 180,
    protein: 4,
    carbs: 28,
    fat: 6,
  },
  {
    keywords: ['trà sữa', 'tra sua'],
    name: 'Trà sữa trân châu (M)',
    calories: 340,
    protein: 4,
    carbs: 58,
    fat: 10,
  },
  {
    keywords: ['salad', 'ức gà', 'uc ga'],
    name: 'Salad ức gà áp chảo',
    calories: 320,
    protein: 36,
    carbs: 18,
    fat: 11,
  },
  {
    keywords: ['cơm gà', 'com ga'],
    name: 'Cơm gà xối mỡ / luộc',
    calories: 580,
    protein: 32,
    carbs: 68,
    fat: 20,
  },
  {
    keywords: ['trứng', 'trung', 'ốp la', 'op la'],
    name: '2 trứng ốp la + bánh mì',
    calories: 330,
    protein: 16,
    carbs: 32,
    fat: 15,
  },
  {
    keywords: ['yến mạch', 'yen mach', 'oatmeal'],
    name: 'Yến mạch sữa chua & trái cây',
    calories: 290,
    protein: 12,
    carbs: 44,
    fat: 7,
  },
  {
    keywords: ['bún thịt nướng', 'bun thit nuong'],
    name: 'Bún thịt nướng',
    calories: 510,
    protein: 26,
    carbs: 60,
    fat: 18,
  },
  {
    keywords: ['hủ tiếu', 'hu tieu'],
    name: 'Hủ tiếu nam vang',
    calories: 440,
    protein: 25,
    carbs: 56,
    fat: 12,
  },
  {
    keywords: ['mì quảng', 'mi quang'],
    name: 'Mì Quảng gà / thịt',
    calories: 480,
    protein: 26,
    carbs: 58,
    fat: 15,
  },
  {
    keywords: ['matcha', 'latte'],
    name: 'Matcha Latte ít đường',
    calories: 140,
    protein: 6,
    carbs: 18,
    fat: 5,
  },
];

export function matchLocalFood(input: string): FoodPreset | null {
  const lower = input.toLowerCase().trim();
  if (!lower) return null;
  return (
    VIETNAMESE_FOOD_PRESETS.find((item) =>
      item.keywords.some((kw) => lower.includes(kw))
    ) ?? null
  );
}
