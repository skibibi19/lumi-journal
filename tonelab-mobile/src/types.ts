export type TabId = 'tuner' | 'theory' | 'ear' | 'songs' | 'lab';

export type InstrumentId = 'piano' | 'guitar' | 'ukulele' | 'kalimba';

export type PitchFrame = {
  frequency: number; // 0 when silent/unvoiced
  midi: number; // fractional MIDI note number (e.g., 69.0 = A4)
  nearestMidi: number;
  noteName: string; // e.g., "A", "C#"
  noteNameVi: string; // e.g., "La", "Đô#"
  octave: number;
  cents: number; // -50 .. +50
  rms: number; // 0 .. 1 signal amplitude
  clarity: number; // 0 .. 1 confidence from YIN
  timestamp: number;
  chroma: number[]; // length 12 normalized energy C..B
};

export type SongChordSection = {
  label?: string; // e.g. "[Verse 1]", "[Điệp khúc]"
  lines: string[]; // Raw HopAmChuan format: "[C]Lời bài hát [Am]tiếp..."
};

export type SongItem = {
  id: string;
  title: string;
  artist: string;
  key: string; // e.g., "C", "Am", "G"
  tempoBpm?: number;
  rhythm?: string; // e.g., "Ballad 4/4", "Slow Surf", "Valtz 3/4"
  tags: string[];
  body: string; // Multi-line text with [Chord] markers and optional section headers
  isFavorite?: boolean;
  isUserCreated?: boolean;
  updatedAt: string;
};

export type EarMode = 'note' | 'interval' | 'chord' | 'melody';
export type EarDifficulty = 'basic' | 'intermediate' | 'advanced';

export type EarStats = {
  totalAnswered: number;
  totalCorrect: number;
  currentStreak: number;
  bestStreak: number;
  byMode: Record<EarMode, { answered: number; correct: number }>;
};

export type AppSettings = {
  a4Hz: number; // 432..448
  noiseGateRms: number; // 0.008 .. 0.08
  minClarity: number; // 0.60 .. 0.90
  useSolfege: boolean; // Đô/Rê/Mi vs C/D/E
  defaultInstrument: InstrumentId;
  hapticsEnabled: boolean;
  showPitchTrace: boolean;
};

export type ChordVoicing = {
  symbol: string;
  root: string;
  quality: string;
  nameVi: string;
  intervals: number[]; // semitones from root
  guitarFrets: (number | null)[]; // 6 strings E2 A2 D3 G3 B3 E4
  guitarBaseFret: number; // 1 for open chords
  ukuleleFrets: (number | null)[]; // 4 strings G4 C4 E4 A4
  ukuleleBaseFret: number;
};

export type TheoryLesson = {
  id: string;
  code: string;
  title: string;
  subtitle: string;
  targetMidis: number[]; // sequence of notes to play/dictate
  hint: string;
};
