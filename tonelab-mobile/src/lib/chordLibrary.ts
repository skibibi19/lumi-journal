import type { ChordVoicing } from '../types';
import { NOTE_NAMES_SHARP, NOTE_NAMES_VI, notePc } from './musicTheory';

export type ChordQualityDef = {
  suffix: string;
  label: string;
  nameVi: string;
  intervals: number[];
};

export const CHORD_QUALITIES: ChordQualityDef[] = [
  { suffix: '', label: 'Trưởng', nameVi: 'trưởng', intervals: [0, 4, 7] },
  { suffix: 'm', label: 'Thứ', nameVi: 'thứ', intervals: [0, 3, 7] },
  { suffix: '7', label: '7 át', nameVi: 'bảy', intervals: [0, 4, 7, 10] },
  { suffix: 'maj7', label: 'Maj7', nameVi: 'trưởng 7', intervals: [0, 4, 7, 11] },
  { suffix: 'm7', label: 'm7', nameVi: 'thứ 7', intervals: [0, 3, 7, 10] },
  { suffix: 'sus4', label: 'Sus4', nameVi: 'treo 4', intervals: [0, 5, 7] },
  { suffix: 'dim', label: 'Dim', nameVi: 'giảm', intervals: [0, 3, 6] },
];

// Vietnamese common guitar voicings (inspired by virtual-guitar/src/music/chords.ts)
const GUITAR_SHAPES: Record<string, { frets: (number | null)[]; base?: number }> = {
  C: { frets: [null, 3, 2, 0, 1, 0] },
  Cm: { frets: [null, 3, 5, 5, 4, 3], base: 3 },
  C7: { frets: [null, 3, 2, 3, 1, 0] },
  Cmaj7: { frets: [null, 3, 2, 0, 0, 0] },
  Cm7: { frets: [null, 3, 5, 3, 4, 3], base: 3 },
  Csus4: { frets: [null, 3, 3, 0, 1, 1] },
  Cdim: { frets: [null, 3, 4, 2, 4, null] },
  Cadd9: { frets: [null, 3, 2, 0, 3, 0] },

  D: { frets: [null, null, 0, 2, 3, 2] },
  Dm: { frets: [null, null, 0, 2, 3, 1] },
  D7: { frets: [null, null, 0, 2, 1, 2] },
  Dmaj7: { frets: [null, null, 0, 2, 2, 2] },
  Dm7: { frets: [null, null, 0, 2, 1, 1] },
  Dsus4: { frets: [null, null, 0, 2, 3, 3] },
  Ddim: { frets: [null, null, 0, 1, 0, 1] },

  E: { frets: [0, 2, 2, 1, 0, 0] },
  Em: { frets: [0, 2, 2, 0, 0, 0] },
  E7: { frets: [0, 2, 0, 1, 0, 0] },
  Emaj7: { frets: [0, 2, 1, 1, 0, 0] },
  Em7: { frets: [0, 2, 2, 0, 3, 0] },
  Esus4: { frets: [0, 2, 2, 2, 0, 0] },
  Edim: { frets: [null, null, 2, 3, 2, 3] },

  F: { frets: [1, 3, 3, 2, 1, 1] },
  Fm: { frets: [1, 3, 3, 1, 1, 1] },
  F7: { frets: [1, 3, 1, 2, 1, 1] },
  Fmaj7: { frets: [null, null, 3, 2, 1, 0] },
  Fm7: { frets: [1, 3, 1, 1, 1, 1] },
  Fsus4: { frets: [1, 3, 3, 3, 1, 1] },
  Fdim: { frets: [null, null, 3, 4, 3, 4] },

  'F#m': { frets: [2, 4, 4, 2, 2, 2], base: 2 },
  'C#m': { frets: [null, 4, 6, 6, 5, 4], base: 4 },

  G: { frets: [3, 2, 0, 0, 0, 3] },
  Gm: { frets: [3, 5, 5, 3, 3, 3], base: 3 },
  G7: { frets: [3, 2, 0, 0, 0, 1] },
  Gmaj7: { frets: [3, 2, 0, 0, 0, 2] },
  Gm7: { frets: [3, 5, 3, 3, 3, 3], base: 3 },
  Gsus4: { frets: [3, 3, 0, 0, 1, 3] },
  Gdim: { frets: [null, null, 5, 6, 5, 6], base: 5 },

  A: { frets: [null, 0, 2, 2, 2, 0] },
  Am: { frets: [null, 0, 2, 2, 1, 0] },
  A7: { frets: [null, 0, 2, 0, 2, 0] },
  Amaj7: { frets: [null, 0, 2, 1, 2, 0] },
  Am7: { frets: [null, 0, 2, 0, 1, 0] },
  Asus4: { frets: [null, 0, 2, 2, 3, 0] },
  Adim: { frets: [null, 0, 1, 2, 1, null] },

  B: { frets: [null, 2, 4, 4, 4, 2], base: 2 },
  Bm: { frets: [null, 2, 4, 4, 3, 2], base: 2 },
  B7: { frets: [null, 2, 1, 2, 0, 2] },
  Bmaj7: { frets: [null, 2, 4, 3, 4, 2], base: 2 },
  Bm7: { frets: [null, 2, 0, 2, 0, 2] },
  Bsus4: { frets: [null, 2, 4, 4, 5, 2], base: 2 },
  Bdim: { frets: [null, 2, 3, 4, 3, null], base: 2 },
};

const UKULELE_SHAPES: Record<string, { frets: (number | null)[]; base?: number }> = {
  C: { frets: [0, 0, 0, 3] },
  Cm: { frets: [0, 3, 3, 3] },
  C7: { frets: [0, 0, 0, 1] },
  Cmaj7: { frets: [0, 0, 0, 2] },
  Cm7: { frets: [3, 3, 3, 3], base: 3 },
  Csus4: { frets: [0, 0, 1, 3] },
  D: { frets: [2, 2, 2, 0] },
  Dm: { frets: [2, 2, 1, 0] },
  D7: { frets: [2, 2, 2, 3] },
  Dmaj7: { frets: [2, 2, 2, 4] },
  Dm7: { frets: [2, 2, 1, 3] },
  Dsus4: { frets: [0, 2, 3, 0] },
  E: { frets: [4, 4, 4, 2], base: 2 },
  Em: { frets: [0, 4, 3, 2] },
  E7: { frets: [1, 2, 0, 2] },
  F: { frets: [2, 0, 1, 0] },
  Fm: { frets: [1, 0, 1, 3] },
  F7: { frets: [2, 3, 1, 3] },
  Fmaj7: { frets: [2, 4, 1, 3] },
  G: { frets: [0, 2, 3, 2] },
  Gm: { frets: [0, 2, 3, 1] },
  G7: { frets: [0, 2, 1, 2] },
  Gmaj7: { frets: [0, 2, 2, 2] },
  A: { frets: [2, 1, 0, 0] },
  Am: { frets: [2, 0, 0, 0] },
  A7: { frets: [0, 1, 0, 0] },
  Am7: { frets: [0, 0, 0, 0] },
  B: { frets: [4, 3, 2, 2], base: 2 },
  Bm: { frets: [4, 2, 2, 2], base: 2 },
  B7: { frets: [2, 3, 2, 2], base: 2 },
};

const GUITAR_OPEN_MIDI = [40, 45, 50, 55, 59, 64];
const UKULELE_OPEN_MIDI = [67, 60, 64, 69];

function normalizeChordSymbol(symbol: string): { root: string; rootPc: number; quality: string } {
  const cleaned = symbol.trim().split('/')[0]; // ignore bass inversion for diagram lookup
  const m = cleaned.match(/^([A-G][#b♯♭]?)(.*)$/);
  if (!m) return { root: 'C', rootPc: 0, quality: '' };
  const pc = notePc(m[1]);
  const rootPc = pc >= 0 ? pc : 0;
  return { root: NOTE_NAMES_SHARP[rootPc], rootPc, quality: m[2] ?? '' };
}

function getQualityIntervals(quality: string): { intervals: number[]; nameVi: string } {
  if (quality === 'm' || quality === 'min') return { intervals: [0, 3, 7], nameVi: 'thứ' };
  if (quality === '7') return { intervals: [0, 4, 7, 10], nameVi: 'bảy' };
  if (quality === 'maj7' || quality === 'M7') return { intervals: [0, 4, 7, 11], nameVi: 'trưởng 7' };
  if (quality === 'm7' || quality === 'min7') return { intervals: [0, 3, 7, 10], nameVi: 'thứ 7' };
  if (quality === 'sus4') return { intervals: [0, 5, 7], nameVi: 'treo 4' };
  if (quality === 'sus2') return { intervals: [0, 2, 7], nameVi: 'treo 2' };
  if (quality === 'dim' || quality === '°') return { intervals: [0, 3, 6], nameVi: 'giảm' };
  if (quality === 'aug' || quality === '+') return { intervals: [0, 4, 8], nameVi: 'tăng' };
  if (quality === 'add9') return { intervals: [0, 4, 7, 14], nameVi: 'thêm 9' };
  return { intervals: [0, 4, 7], nameVi: 'trưởng' };
}

function shiftShape(frets: (number | null)[], semitones: number): { frets: (number | null)[]; base: number } {
  const shifted = frets.map((f) => (f === null ? null : f + semitones));
  const positives = shifted.filter((f): f is number => f !== null && f > 0);
  const minF = positives.length ? Math.min(...positives) : 1;
  const maxF = positives.length ? Math.max(...positives) : 4;
  return { frets: shifted, base: maxF > 4 ? minF : 1 };
}

function inferGuitarVoicing(rootPc: number, quality: string): { frets: (number | null)[]; base: number } {
  // E-shape barre on string 6 (E=4)
  const eOffset = (rootPc - 4 + 12) % 12;
  // A-shape barre on string 5 (A=9)
  const aOffset = (rootPc - 9 + 12) % 12;

  const useAShape = aOffset <= 7 && aOffset < eOffset;
  if (useAShape) {
    const baseShape =
      quality === 'm'
        ? [null, 0, 2, 2, 1, 0]
        : quality === '7'
        ? [null, 0, 2, 0, 2, 0]
        : quality === 'm7'
        ? [null, 0, 2, 0, 1, 0]
        : quality === 'maj7'
        ? [null, 0, 2, 1, 2, 0]
        : quality === 'sus4'
        ? [null, 0, 2, 2, 3, 0]
        : [null, 0, 2, 2, 2, 0];
    return shiftShape(baseShape, aOffset);
  }
  const baseShape =
    quality === 'm'
      ? [0, 2, 2, 0, 0, 0]
      : quality === '7'
      ? [0, 2, 0, 1, 0, 0]
      : quality === 'm7'
      ? [0, 2, 0, 0, 0, 0]
      : quality === 'maj7'
      ? [0, 2, 1, 1, 0, 0]
      : quality === 'sus4'
      ? [0, 2, 2, 2, 0, 0]
      : [0, 2, 2, 1, 0, 0];
  return shiftShape(baseShape, eOffset);
}

function inferUkuleleVoicing(rootPc: number, quality: string): { frets: (number | null)[]; base: number } {
  // Shift C-shape (0,0,0,3) or A-shape (2,1,0,0) for any root!
  const cOff = (rootPc - 0 + 12) % 12;
  const baseShape =
    quality === 'm'
      ? [0, 3, 3, 3]
      : quality === '7'
      ? [0, 0, 0, 1]
      : quality === 'maj7'
      ? [0, 0, 0, 2]
      : quality === 'm7'
      ? [0, 0, 0, 0]
      : quality === 'sus4'
      ? [0, 0, 1, 3]
      : [0, 0, 0, 3];
  const off = cOff <= 6 ? cOff : (rootPc - 9 + 12) % 12;
  if (cOff <= 6) return shiftShape(baseShape, cOff);
  const aBase =
    quality === 'm'
      ? [2, 0, 0, 0]
      : quality === '7'
      ? [0, 1, 0, 0]
      : quality === 'maj7'
      ? [1, 1, 0, 0]
      : quality === 'm7'
      ? [0, 0, 0, 0]
      : quality === 'sus4'
      ? [2, 2, 0, 0]
      : [2, 1, 0, 0];
  return shiftShape(aBase, off);
}

export function getChordVoicing(symbol: string): ChordVoicing {
  const { root, rootPc, quality } = normalizeChordSymbol(symbol);
  const key = `${root}${quality}`;
  const { intervals, nameVi } = getQualityIntervals(quality);

  const gShape = GUITAR_SHAPES[key] ?? GUITAR_SHAPES[symbol.trim()] ?? inferGuitarVoicing(rootPc, quality);
  const uShape = UKULELE_SHAPES[key] ?? UKULELE_SHAPES[symbol.trim()] ?? inferUkuleleVoicing(rootPc, quality);

  const gPos = gShape.frets.filter((f): f is number => f !== null && f > 0);
  const gBase = gShape.base ?? (gPos.length && Math.max(...gPos) > 4 ? Math.min(...gPos) : 1);

  const uPos = uShape.frets.filter((f): f is number => f !== null && f > 0);
  const uBase = uShape.base ?? (uPos.length && Math.max(...uPos) > 4 ? Math.min(...uPos) : 1);

  return {
    symbol: symbol.trim(),
    root,
    quality,
    nameVi: `${NOTE_NAMES_VI[rootPc]} ${nameVi}`,
    intervals,
    guitarFrets: gShape.frets,
    guitarBaseFret: gBase,
    ukuleleFrets: uShape.frets,
    ukuleleBaseFret: uBase,
  };
}

export function getChordMidis(symbol: string, instrument: 'guitar' | 'ukulele' | 'piano' | 'kalimba'): number[] {
  const voicing = getChordVoicing(symbol);
  if (instrument === 'guitar') {
    return voicing.guitarFrets
      .map((f, i) => (f === null ? null : GUITAR_OPEN_MIDI[i] + f))
      .filter((m): m is number => m !== null);
  }
  if (instrument === 'ukulele') {
    return voicing.ukuleleFrets
      .map((f, i) => (f === null ? null : UKULELE_OPEN_MIDI[i] + f))
      .filter((m): m is number => m !== null);
  }
  const rootPc = notePc(voicing.root);
  const baseMidi = 60 + (rootPc >= 0 ? rootPc : 0);
  const normalizedBase = baseMidi > 66 ? baseMidi - 12 : baseMidi;
  return voicing.intervals.map((step) => normalizedBase + step);
}
