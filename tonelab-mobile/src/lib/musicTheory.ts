import type { TheoryLesson } from '../types';

export const NOTE_NAMES_SHARP = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'] as const;
export const NOTE_NAMES_FLAT = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'] as const;
export const NOTE_NAMES_VI = ['Đô', 'Đô#', 'Rê', 'Rê#', 'Mi', 'Pha', 'Pha#', 'Sol', 'Sol#', 'La', 'La#', 'Si'] as const;

export const GUITAR_TUNING = [
  { string: 6, label: 'E2', labelVi: 'Dây 6 · Mi trầm', midi: 40 },
  { string: 5, label: 'A2', labelVi: 'Dây 5 · La', midi: 45 },
  { string: 4, label: 'D3', labelVi: 'Dây 4 · Rê', midi: 50 },
  { string: 3, label: 'G3', labelVi: 'Dây 3 · Sol', midi: 55 },
  { string: 2, label: 'B3', labelVi: 'Dây 2 · Si', midi: 59 },
  { string: 1, label: 'E4', labelVi: 'Dây 1 · Mi cao', midi: 64 },
] as const;

export const UKULELE_TUNING = [
  { string: 4, label: 'G4', labelVi: 'Dây 4 · Sol cao', midi: 67 },
  { string: 3, label: 'C4', labelVi: 'Dây 3 · Đô', midi: 60 },
  { string: 2, label: 'E4', labelVi: 'Dây 2 · Mi', midi: 64 },
  { string: 1, label: 'A4', labelVi: 'Dây 1 · La', midi: 69 },
] as const;

export const BASS_TUNING = [
  { string: 4, label: 'E1', labelVi: 'Dây 4 · Mi trầm', midi: 28 },
  { string: 3, label: 'A1', labelVi: 'Dây 3 · La', midi: 33 },
  { string: 2, label: 'D2', labelVi: 'Dây 2 · Rê', midi: 38 },
  { string: 1, label: 'G2', labelVi: 'Dây 1 · Sol', midi: 43 },
] as const;

// 17-tine C-major Kalimba arranged left-to-right (outer longest/lowest to center, wait: real Kalimba puts lowest in center!)
export const KALIMBA_TINES: { index: number; label: string; degree: string; midi: number }[] = [
  { index: 0, label: 'D6', degree: '2··', midi: 86 },
  { index: 1, label: 'B5', degree: '7·', midi: 83 },
  { index: 2, label: 'G5', degree: '5·', midi: 79 },
  { index: 3, label: 'E5', degree: '3·', midi: 76 },
  { index: 4, label: 'C5', degree: '1·', midi: 72 },
  { index: 5, label: 'A4', degree: '6', midi: 69 },
  { index: 6, label: 'F4', degree: '4', midi: 65 },
  { index: 7, label: 'D4', degree: '2', midi: 62 },
  { index: 8, label: 'C4', degree: '1', midi: 60 },
  { index: 9, label: 'E4', degree: '3', midi: 64 },
  { index: 10, label: 'G4', degree: '5', midi: 67 },
  { index: 11, label: 'B4', degree: '7', midi: 71 },
  { index: 12, label: 'D5', degree: '2·', midi: 74 },
  { index: 13, label: 'F5', degree: '4·', midi: 77 },
  { index: 14, label: 'A5', degree: '6·', midi: 81 },
  { index: 15, label: 'C6', degree: '1··', midi: 84 },
  { index: 16, label: 'E6', degree: '3··', midi: 88 },
];

export type ScaleDef = {
  id: string;
  nameVi: string;
  formula: string;
  intervals: number[];
  diatonicQualities?: string[];
  romanNumerals?: string[];
  mood: string;
};

export const SCALES: ScaleDef[] = [
  {
    id: 'major',
    nameVi: 'Trưởng tự nhiên (Major)',
    formula: 'T-T-ST-T-T-T-ST',
    intervals: [0, 2, 4, 5, 7, 9, 11],
    diatonicQualities: ['', 'm', 'm', '', '', 'm', 'dim'],
    romanNumerals: ['I', 'ii', 'iii', 'IV', 'V', 'vi', 'vii°'],
    mood: 'Sáng, vui, cân bằng',
  },
  {
    id: 'minor',
    nameVi: 'Thứ tự nhiên (Natural Minor)',
    formula: 'T-ST-T-T-ST-T-T',
    intervals: [0, 2, 3, 5, 7, 8, 10],
    diatonicQualities: ['m', 'dim', '', 'm', 'm', '', ''],
    romanNumerals: ['i', 'ii°', 'III', 'iv', 'v', 'VI', 'VII'],
    mood: 'Trầm lắng, sâu, giàu cảm xúc',
  },
  {
    id: 'pentatonic-major',
    nameVi: 'Ngũ cung Trưởng (Pentatonic)',
    formula: '1–2–3–5–6',
    intervals: [0, 2, 4, 7, 9],
    mood: 'Dân gian, dễ solo & hát bè',
  },
  {
    id: 'pentatonic-minor',
    nameVi: 'Ngũ cung Thứ (Minor Penta)',
    formula: '1–b3–4–5–b7',
    intervals: [0, 3, 5, 7, 10],
    mood: 'Pop, R&B, Acoustic lead',
  },
  {
    id: 'blues',
    nameVi: 'Blues Thứ',
    formula: '1–b3–4–b5–5–b7',
    intervals: [0, 3, 5, 6, 7, 10],
    mood: 'Phiêu, luyến láy, soul',
  },
];

export type IntervalDef = {
  semitones: number;
  short: string;
  nameVi: string;
  cueVi: string;
  difficulty: 'basic' | 'intermediate' | 'advanced';
};

export const INTERVALS: IntervalDef[] = [
  { semitones: 1, short: '2m', nameVi: 'Quãng 2 thứ', cueVi: 'Nhạc Jaws (căng, sát nửa cung)', difficulty: 'advanced' },
  { semitones: 2, short: '2M', nameVi: 'Quãng 2 trưởng', cueVi: 'Hai nốt đầu "Chúc mừng sinh nhật"', difficulty: 'basic' },
  { semitones: 3, short: '3m', nameVi: 'Quãng 3 thứ', cueVi: 'Buồn nhẹ, nền hợp âm thứ', difficulty: 'intermediate' },
  { semitones: 4, short: '3M', nameVi: 'Quãng 3 trưởng', cueVi: 'Sáng rõ, nền hợp âm trưởng', difficulty: 'basic' },
  { semitones: 5, short: '4P', nameVi: 'Quãng 4 đúng', cueVi: 'Khởi đầu "Here Comes the Bride"', difficulty: 'basic' },
  { semitones: 6, short: 'TT', nameVi: 'Quãng 4 tăng / Tritone', cueVi: 'Gắt, chênh vênh, dẫn giải quyết', difficulty: 'advanced' },
  { semitones: 7, short: '5P', nameVi: 'Quãng 5 đúng', cueVi: 'Hùng tráng như "Star Wars" / Twinkle', difficulty: 'basic' },
  { semitones: 8, short: '6m', nameVi: 'Quãng 6 thứ', cueVi: 'Hoài niệm, da diết', difficulty: 'advanced' },
  { semitones: 9, short: '6M', nameVi: 'Quãng 6 trưởng', cueVi: 'Êm, bay bổng kiểu Ballad', difficulty: 'intermediate' },
  { semitones: 10, short: '7m', nameVi: 'Quãng 7 thứ', cueVi: 'Màu Blues / hợp âm 7 át', difficulty: 'advanced' },
  { semitones: 11, short: '7M', nameVi: 'Quãng 7 trưởng', cueVi: 'Mơ màng, sáng hiện đại (Maj7)', difficulty: 'advanced' },
  { semitones: 12, short: '8P', nameVi: 'Quãng 8 đúng (Octave)', cueVi: 'Cùng tên nốt, cao gấp đôi tần số', difficulty: 'basic' },
];

export const THEORY_LESSONS: TheoryLesson[] = [
  {
    id: 'c-major-triad',
    code: 'L-01',
    title: 'Hợp âm Đô Trưởng (C)',
    subtitle: 'Đánh lần lượt 3 nốt tạo nên C',
    targetMidis: [60, 64, 67],
    hint: 'C4 (Đô) → E4 (Mi) → G4 (Sol)',
  },
  {
    id: 'a-minor-triad',
    code: 'L-02',
    title: 'Hợp âm La Thứ (Am)',
    subtitle: 'Cảm giác buồn mềm mại đặc trưng ballad',
    targetMidis: [57, 60, 64],
    hint: 'A3 (La) → C4 (Đô) → E4 (Mi)',
  },
  {
    id: 'c-major-pentatonic',
    code: 'L-03',
    title: 'Âm giai Ngũ cung Đô Trưởng',
    subtitle: '5 nốt không bao giờ bị phô khi phiêu giai điệu',
    targetMidis: [60, 62, 64, 67, 69],
    hint: 'Đô → Rê → Mi → Sol → La',
  },
  {
    id: 'open-guitar-strings',
    code: 'L-04',
    title: '6 dây buông Guitar chuẩn',
    subtitle: 'Gảy từ dây 6 (dày nhất) tới dây 1',
    targetMidis: [40, 45, 50, 55, 59, 64],
    hint: 'E2 → A2 → D3 → G3 → B3 → E4',
  },
  {
    id: 'ukulele-strings',
    code: 'L-05',
    title: '4 dây buông Ukulele chuẩn',
    subtitle: 'Kiểm tra cao độ chuẩn G-C-E-A',
    targetMidis: [67, 60, 64, 69],
    hint: 'G4 → C4 → E4 → A4',
  },
  {
    id: 'c-major-scale',
    code: 'L-06',
    title: 'Đọc nốt Gam Đô Trưởng',
    subtitle: 'Hoàn thành 1 quãng tám từ C4 lên C5',
    targetMidis: [60, 62, 64, 65, 67, 69, 71, 72],
    hint: 'Đô · Rê · Mi · Pha · Sol · La · Si · Đô',
  },
];

export function midiToFreq(midi: number, a4Hz = 440): number {
  return a4Hz * Math.pow(2, (midi - 69) / 12);
}

export function notePc(note: string): number {
  const clean = note.trim().replace('♭', 'b').replace('♯', '#');
  const sharpIdx = NOTE_NAMES_SHARP.indexOf(clean as (typeof NOTE_NAMES_SHARP)[number]);
  if (sharpIdx >= 0) return sharpIdx;
  const flatIdx = NOTE_NAMES_FLAT.indexOf(clean as (typeof NOTE_NAMES_FLAT)[number]);
  return flatIdx;
}

export function formatMidiNote(midi: number, useSolfege = false): string {
  const rounded = Math.round(midi);
  const pc = ((rounded % 12) + 12) % 12;
  const octave = Math.floor(rounded / 12) - 1;
  return `${useSolfege ? NOTE_NAMES_VI[pc] : NOTE_NAMES_SHARP[pc]}${octave}`;
}

export function formatNoteName(midiOrPc: number, useSolfege = false): string {
  const pc = ((Math.round(midiOrPc) % 12) + 12) % 12;
  return useSolfege ? NOTE_NAMES_VI[pc] : NOTE_NAMES_SHARP[pc];
}

export function isBlackKey(midi: number): boolean {
  const pc = ((midi % 12) + 12) % 12;
  return pc === 1 || pc === 3 || pc === 6 || pc === 8 || pc === 10;
}

export function getScalePitchClasses(rootPc: number, scaleId: string): number[] {
  const scale = SCALES.find((s) => s.id === scaleId) ?? SCALES[0];
  return scale.intervals.map((step) => (rootPc + step) % 12);
}

export function getDiatonicChords(rootPc: number, scaleId: string): { symbol: string; roman: string }[] {
  const scale = SCALES.find((s) => s.id === scaleId) ?? SCALES[0];
  if (!scale.diatonicQualities || !scale.romanNumerals) return [];
  return scale.intervals.map((step, i) => ({
    symbol: `${NOTE_NAMES_SHARP[(rootPc + step) % 12]}${scale.diatonicQualities![i]}`,
    roman: scale.romanNumerals![i],
  }));
}

/**
 * Estimates treble-clef staff step relative to E4 (bottom line = 0).
 * C4 = -2, D4 = -1, E4 = 0, F4 = 1, G4 = 2, A4 = 3, B4 = 4, C5 = 5...
 */
export function midiToTrebleStep(midi: number): { step: number; accidental: '#' | null } {
  const diatonicMap = [0, 0, 1, 1, 2, 3, 3, 4, 4, 5, 5, 6]; // C..B
  const rounded = Math.round(midi);
  const pc = ((rounded % 12) + 12) % 12;
  const octave = Math.floor(rounded / 12) - 1;
  const diatonicFromC0 = octave * 7 + diatonicMap[pc];
  const e4FromC0 = 4 * 7 + 2; // 30
  return {
    step: diatonicFromC0 - e4FromC0,
    accidental: isBlackKey(rounded) ? '#' : null,
  };
}
