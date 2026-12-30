import { NOTE_NAMES_FLAT, NOTE_NAMES_SHARP, notePc } from './musicTheory';

const FLAT_KEYS = new Set(['F', 'Bb', 'Eb', 'Ab', 'Db', 'Gb', 'Dm', 'Gm', 'Cm', 'Fm', 'Bbm']);

export function transposeChordToken(token: string, semitones: number, preferFlats = false): string {
  if (semitones === 0) return token;
  const parts = token.split('/');
  return parts
    .map((part) => {
      const m = part.trim().match(/^([A-G][#b♯♭]?)(.*)$/);
      if (!m) return part;
      const pc = notePc(m[1]);
      if (pc < 0) return part;
      const nextPc = ((pc + semitones) % 12 + 12) % 12;
      const scale = preferFlats ? NOTE_NAMES_FLAT : NOTE_NAMES_SHARP;
      return `${scale[nextPc]}${m[2]}`;
    })
    .join('/');
}

export function shouldPreferFlats(originalKey: string, semitones: number): boolean {
  const transposed = transposeChordToken(originalKey, semitones, false);
  return FLAT_KEYS.has(transposed) || originalKey.includes('b');
}

export type ChordSegment = {
  chord: string | null;
  text: string;
};

export type ParsedSongLine =
  | { kind: 'section'; label: string }
  | { kind: 'empty' }
  | { kind: 'chords'; segments: ChordSegment[] };

const SECTION_RE = /^\s*\[?(verse|điệp khúc|chorus|pre-chorus|intro|outro|bridge|giang tấu|kết|đoạn|lời)\s*[\d\s]*\]?\s*:?\s*$/i;

/**
 * Parses HopAmChuan-compatible "[C]Lời bài hát [Am]tiếp theo" lines into structured tokens.
 */
export function parseChordSheet(body: string, transposeSemitones = 0, originalKey = 'C'): ParsedSongLine[] {
  const preferFlats = shouldPreferFlats(originalKey, transposeSemitones);
  const rawLines = body.split(/\r?\n/);

  return rawLines.map((line) => {
    const trimmed = line.trim();
    if (!trimmed) return { kind: 'empty' };

    if (SECTION_RE.test(trimmed)) {
      return { kind: 'section', label: trimmed.replace(/^\[|\]$/g, '').replace(/:$/, '').toUpperCase() };
    }

    const segments: ChordSegment[] = [];
    const regex = /\[([^\]]+)\]/g;
    let lastIndex = 0;
    let match: RegExpExecArray | null;

    while ((match = regex.exec(line)) !== null) {
      if (match.index > lastIndex) {
        const leadingText = line.slice(lastIndex, match.index);
        if (segments.length === 0) {
          segments.push({ chord: null, text: leadingText });
        } else {
          segments[segments.length - 1].text += leadingText;
        }
      }
      const rawChord = match[1].trim();
      const transposed = transposeChordToken(rawChord, transposeSemitones, preferFlats);
      segments.push({ chord: transposed, text: '' });
      lastIndex = regex.lastIndex;
    }

    if (lastIndex < line.length) {
      const rest = line.slice(lastIndex);
      if (segments.length === 0) {
        segments.push({ chord: null, text: rest });
      } else {
        segments[segments.length - 1].text += rest;
      }
    }

    // If a line contains only chords stacked side by side, ensure visible spacing
    for (const seg of segments) {
      if (seg.chord && !seg.text) {
        seg.text = '   ';
      }
    }

    return { kind: 'chords', segments };
  });
}

export function extractUniqueChords(body: string, transposeSemitones = 0, originalKey = 'C'): string[] {
  const preferFlats = shouldPreferFlats(originalKey, transposeSemitones);
  const set = new Set<string>();
  const regex = /\[([^\]]+)\]/g;
  let m: RegExpExecArray | null;
  while ((m = regex.exec(body)) !== null) {
    const raw = m[1].trim();
    if (/^[A-G][#b♯♭]?/.test(raw)) {
      set.add(transposeChordToken(raw, transposeSemitones, preferFlats));
    }
  }
  return Array.from(set);
}
