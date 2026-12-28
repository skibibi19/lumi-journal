import type { ChatMessage, DiaryEntry, LogEntry } from '../types';

export function formatDateKey(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function shiftDateKey(dateKey: string, deltaDays: number): string {
  const [y, m, d] = dateKey.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  dt.setDate(dt.getDate() + deltaDays);
  return formatDateKey(dt);
}

/** Generate clean soft Apple-like SVG data URLs for initial sample photos */
function makeCardImage(
  bg1: string,
  bg2: string,
  accent: string,
  emoji: string
): string {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 600">
    <defs>
      <linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="${bg1}"/>
        <stop offset="100%" stop-color="${bg2}"/>
      </linearGradient>
    </defs>
    <rect width="600" height="600" fill="url(#g)"/>
    <circle cx="480" cy="120" r="140" fill="${accent}" fill-opacity="0.22"/>
    <circle cx="130" cy="490" r="170" fill="#ffffff" fill-opacity="0.28"/>
    <text x="300" y="275" font-size="168" text-anchor="middle" dominant-baseline="middle">${emoji}</text>
  </svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

export function createSeedData(): {
  entries: LogEntry[];
  diaries: DiaryEntry[];
  chats: ChatMessage[];
} {
  const today = formatDateKey(new Date());
  const yesterday = shiftDateKey(today, -1);

  const now = new Date();
  const atHour = (baseDate: string, h: number, m: number) => {
    const [y, mo, d] = baseDate.split('-').map(Number);
    return new Date(y, mo - 1, d, h, m).toISOString();
  };

  const entries: LogEntry[] = [
    {
      id: 'seed-1',
      type: 'meal',
      date: today,
      createdAt: atHour(today, 7, 45),
      title: 'Bánh mì trứng ốp la & cà phê sữa',
      note: 'Bữa sáng gọn nhẹ trước khi bắt đầu ngày mới.',
      calories: 480,
      mealCategory: 'breakfast',
      macros: { protein: 20, carbs: 56, fat: 18 },
      mood: 'happy',
      photoDataUrl: makeCardImage('#FFF3E6', '#FFE0C2', '#FF9F0A', '🥐'),
    },
    {
      id: 'seed-2',
      type: 'moment',
      date: today,
      createdAt: atHour(today, 9, 20),
      title: 'Góc bàn làm việc buổi sáng',
      note: 'Nắng sớm xuyên qua cửa sổ, nghe nhạc nhẹ và tập trung xử lý công việc.',
      mood: 'focused',
      location: 'Tại nhà',
      photoDataUrl: makeCardImage('#EBF3FF', '#D6E8FF', '#0071E3', '🌤️'),
    },
    {
      id: 'seed-3',
      type: 'meal',
      date: today,
      createdAt: atHour(today, 12, 15),
      title: 'Cơm gà áp chảo & rau xanh',
      note: 'Ước lượng phần cơm vừa, ưu tiên nhiều đạm.',
      calories: 560,
      mealCategory: 'lunch',
      macros: { protein: 38, carbs: 62, fat: 16 },
      mood: 'calm',
      photoDataUrl: makeCardImage('#EAF8EE', '#D3F1DC', '#34C759', '🥗'),
    },
    {
      id: 'seed-4',
      type: 'moment',
      date: yesterday,
      createdAt: atHour(yesterday, 17, 30),
      title: 'Đi bộ hoàng hôn cuối ngày',
      note: 'Thư giãn đầu óc sau một ngày ngồi máy tính.',
      mood: 'grateful',
      location: 'Công viên gần nhà',
      photoDataUrl: makeCardImage('#F3EEFF', '#E5DCFF', '#5E5CE6', '🌅'),
    },
    {
      id: 'seed-5',
      type: 'meal',
      date: yesterday,
      createdAt: atHour(yesterday, 19, 10),
      title: 'Phở bò tái (ít bánh)',
      note: 'Ăn ấm bụng và rất dễ chịu.',
      calories: 410,
      mealCategory: 'dinner',
      macros: { protein: 26, carbs: 48, fat: 11 },
      mood: 'calm',
    },
  ];

  const diaries: DiaryEntry[] = [
    {
      id: 'diary-seed-1',
      date: today,
      updatedAt: now.toISOString(),
      title: 'Một khởi đầu nhẹ nhàng hơn',
      content:
        'Hôm nay thử ghi lại cả bữa ăn lẫn vài khoảnh khắc nhỏ trong ngày. Cảm giác mọi thứ chậm lại và rõ ràng hơn một chút — không cần quá hoàn hảo, chỉ cần đều đặn là đủ.',
      mood: 'happy',
      tag: 'Hằng ngày',
      highlight: 'Uống đủ nước & ngủ trước 23:30',
    },
    {
      id: 'diary-seed-2',
      date: yesterday,
      updatedAt: atHour(yesterday, 21, 45),
      title: 'Buổi chiều ra ngoài hít thở',
      content:
        'Đi bộ khoảng 30 phút lúc hoàng hôn giúp đầu óc nhẹ hẳn. Ghi nhớ để tuần này lặp lại ít nhất 3 buổi.',
      mood: 'grateful',
      tag: 'Sức khỏe',
      highlight: '30 phút đi bộ buổi chiều',
    },
  ];

  const chats: ChatMessage[] = [
    {
      id: 'chat-welcome',
      role: 'assistant',
      mode: 'standard',
      createdAt: now.toISOString(),
      content:
        'Chào bạn! Mình là **Lumi AI**.\n\nMình có thể đọc lượng calo hôm nay, nhìn lại nhật ký hành trình của bạn để gợi ý thực đơn, tóm tắt tuần, hoặc **research** thông tin thực tế khi bạn gắn Gemini API Key trong mục **Cài đặt**.\n\nBạn muốn mình giúp gì lúc này?',
    },
  ];

  return { entries, diaries, chats };
}
