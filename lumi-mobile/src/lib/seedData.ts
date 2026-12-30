import type { ChatMessage, DiaryEntry, LogEntry } from '../types';
import { formatDateKey, shiftDateKey } from './dateUtils';

export function createSeedData(): {
  entries: LogEntry[];
  diaries: DiaryEntry[];
  chats: ChatMessage[];
} {
  const today = formatDateKey(new Date());
  const yesterday = shiftDateKey(today, -1);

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
      accentBg1: '#FFF3E6',
      accentBg2: '#FFD9B3',
      accentEmoji: '🥐',
    },
    {
      id: 'seed-2',
      type: 'moment',
      date: today,
      createdAt: atHour(today, 9, 20),
      title: 'Góc bàn làm việc buổi sáng',
      note: 'Nắng sớm xuyên qua cửa sổ, nghe nhạc nhẹ và tập trung làm việc.',
      mood: 'focused',
      location: 'Tại nhà',
      accentBg1: '#EBF3FF',
      accentBg2: '#CFE3FF',
      accentEmoji: '🌤️',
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
      accentBg1: '#EAF8EE',
      accentBg2: '#CBEED5',
      accentEmoji: '🥗',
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
      accentBg1: '#F3EEFF',
      accentBg2: '#E1D5FF',
      accentEmoji: '🌅',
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
      updatedAt: new Date().toISOString(),
      title: 'Một khởi đầu nhẹ nhàng hơn',
      content:
        'Hôm nay thử ghi lại cả bữa ăn lẫn vài khoảnh khắc nhỏ trong ngày. Cảm giác mọi thứ chậm lại và rõ ràng hơn một chút — chỉ cần đều đặn là đủ.',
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
        'Đi bộ khoảng 30 phút lúc hoàng hôn giúp đầu óc nhẹ hẳn. Tuần này cố gắng lặp lại ít nhất 3 buổi.',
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
      createdAt: new Date().toISOString(),
      content:
        'Chào bạn! Mình là **Vault AI** trên iPhone.\n\nMình có thể đọc calo hôm nay, tóm tắt nhật ký hành trình, **tư duy sâu**, và **research web** khi bạn gắn Gemini API Key trong mục **Cài đặt** (được mã hóa an toàn trong iOS Keychain).\n\nBạn muốn mình giúp gì hôm nay?',
    },
  ];

  return { entries, diaries, chats };
}
