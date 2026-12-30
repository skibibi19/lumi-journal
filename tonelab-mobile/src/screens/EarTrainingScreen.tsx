import React, { useCallback, useEffect, useState } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { BORDER, COLORS, FONTS } from '../theme';
import type { AppSettings, EarDifficulty, EarMode, EarStats, InstrumentId } from '../types';
import {
  INTERVALS,
  NOTE_NAMES_SHARP,
  NOTE_NAMES_VI,
  formatMidiNote,
} from '../lib/musicTheory';
import { CHORD_QUALITIES } from '../lib/chordLibrary';
import { ToneDSP } from '../../modules/tone-dsp';
import {
  HardwarePress,
  PlateCard,
  ScreenHeader,
  TapeLabel,
  VuMeter,
  triggerHaptic,
} from '../components/HardwareUI';
import { PianoKeyboard } from '../components/InteractiveInstruments';
import { StaffSvg } from '../components/StaffSvg';

type QuizQuestion = {
  mode: EarMode;
  promptVi: string;
  baseMidi: number;
  targetMidis: number[];
  answerKey: string;
  answerLabel: string;
  cueVi: string;
  options: { key: string; label: string; sub?: string }[];
};

const MODE_LABELS: { id: EarMode; label: string }[] = [
  { id: 'note', label: 'NỐT ĐƠN' },
  { id: 'interval', label: 'QUÃNG' },
  { id: 'chord', label: 'HỢP ÂM' },
  { id: 'melody', label: 'GIAI ĐIỆU' },
];

const DIFF_LABELS: { id: EarDifficulty; label: string }[] = [
  { id: 'basic', label: 'CƠ BẢN' },
  { id: 'intermediate', label: 'TRUNG CẤP' },
  { id: 'advanced', label: 'NÂNG CAO' },
];

function randInt(min: number, max: number): number {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

function generateQuestion(mode: EarMode, diff: EarDifficulty, useSolfege: boolean): QuizQuestion {
  if (mode === 'note') {
    const pool =
      diff === 'basic'
        ? [60, 62, 64, 65, 67, 69, 71, 72] // C major diatonic
        : [60, 61, 62, 63, 64, 65, 66, 67, 68, 69, 70, 71];
    const target = pool[randInt(0, pool.length - 1)];
    const pc = target % 12;
    const opts = new Set<number>([target]);
    while (opts.size < (diff === 'basic' ? 4 : 6)) {
      opts.add(pool[randInt(0, pool.length - 1)]);
    }
    const sorted = Array.from(opts).sort((a, b) => a - b);
    const label = useSolfege ? NOTE_NAMES_VI[pc] : NOTE_NAMES_SHARP[pc];
    return {
      mode,
      promptVi: 'Nghe nốt chuẩn Đô (C4) rồi đoán nốt tiếp theo:',
      baseMidi: 60,
      targetMidis: [target],
      answerKey: String(target),
      answerLabel: formatMidiNote(target, useSolfege),
      cueVi: `${label} cách C4 ${target - 60} nửa cung.`,
      options: sorted.map((m) => ({
        key: String(m),
        label: useSolfege ? NOTE_NAMES_VI[m % 12] : NOTE_NAMES_SHARP[m % 12],
        sub: `O${Math.floor(m / 12) - 1}`,
      })),
    };
  }

  if (mode === 'interval') {
    const pool = INTERVALS.filter((iv) =>
      diff === 'basic'
        ? iv.difficulty === 'basic'
        : diff === 'intermediate'
        ? iv.difficulty !== 'advanced'
        : true
    );
    const chosen = pool[randInt(0, pool.length - 1)];
    const root = randInt(55, 64);
    const opts = new Set<number>([chosen.semitones]);
    while (opts.size < Math.min(pool.length, diff === 'basic' ? 4 : 6)) {
      opts.add(pool[randInt(0, pool.length - 1)].semitones);
    }
    const sorted = Array.from(opts).sort((a, b) => a - b);
    return {
      mode,
      promptVi: 'Nghe 2 nốt liên tiếp và nhận diện quãng:',
      baseMidi: root,
      targetMidis: [root, root + chosen.semitones],
      answerKey: String(chosen.semitones),
      answerLabel: chosen.nameVi,
      cueVi: chosen.cueVi,
      options: sorted.map((st) => {
        const iv = INTERVALS.find((x) => x.semitones === st)!;
        return { key: String(st), label: iv.nameVi, sub: iv.short };
      }),
    };
  }

  if (mode === 'chord') {
    const pool =
      diff === 'basic'
        ? CHORD_QUALITIES.slice(0, 2) // Major / Minor
        : diff === 'intermediate'
        ? CHORD_QUALITIES.slice(0, 4) // Maj, Min, 7, Maj7
        : CHORD_QUALITIES;
    const chosen = pool[randInt(0, pool.length - 1)];
    const root = randInt(53, 62);
    return {
      mode,
      promptVi: 'Nghe hợp âm và chọn đúng tính chất (màu sắc):',
      baseMidi: root,
      targetMidis: chosen.intervals.map((i) => root + i),
      answerKey: chosen.suffix || 'maj',
      answerLabel: `Hợp âm ${chosen.label}`,
      cueVi: `Gốc ${NOTE_NAMES_SHARP[root % 12]} · Công thức [${chosen.intervals.join(', ')}] nửa cung.`,
      options: pool.map((q) => ({
        key: q.suffix || 'maj',
        label: q.label,
        sub: NOTE_NAMES_SHARP[root % 12] + q.suffix,
      })),
    };
  }

  // Melody dictation
  const scale = [60, 62, 64, 65, 67, 69, 71, 72];
  const length = diff === 'advanced' ? 4 : 3;
  const seq: number[] = [60];
  for (let i = 1; i < length; i++) {
    const pool = diff === 'basic' ? [60, 62, 64, 65, 67] : scale;
    seq.push(pool[randInt(0, pool.length - 1)]);
  }
  return {
    mode: 'melody',
    promptVi: `Nghe giai điệu ${length} nốt (bắt đầu từ C4) rồi bấm lại trên Piano:`,
    baseMidi: 60,
    targetMidis: seq,
    answerKey: seq.join(','),
    answerLabel: seq.map((m) => formatMidiNote(m, useSolfege)).join(' → '),
    cueVi: 'Tập lắng nghe hướng đi lên / đi xuống trước khi tìm từng nốt.',
    options: [],
  };
}

export function EarTrainingScreen({
  settings,
  stats,
  onRecordResult,
}: {
  settings: AppSettings;
  stats: EarStats;
  onRecordResult: (mode: EarMode, correct: boolean) => void;
}) {
  const { width } = useWindowDimensions();
  const [mode, setMode] = useState<EarMode>('interval');
  const [difficulty, setDifficulty] = useState<EarDifficulty>('basic');
  const [instrument, setInstrument] = useState<InstrumentId>('piano');
  const [question, setQuestion] = useState<QuizQuestion>(() =>
    generateQuestion('interval', 'basic', settings.useSolfege)
  );
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const [melodyInput, setMelodyInput] = useState<number[]>([]);
  const [revealed, setRevealed] = useState(false);

  const playSequence = useCallback(
    (q: QuizQuestion, includeRef = true) => {
      if (q.mode === 'note') {
        if (includeRef) {
          ToneDSP.playNote(q.baseMidi, instrument, 0.85, 0.8);
          setTimeout(() => ToneDSP.playNote(q.targetMidis[0], instrument, 1.3, 0.9), 750);
        } else {
          ToneDSP.playNote(q.targetMidis[0], instrument, 1.3, 0.9);
        }
        return;
      }
      if (q.mode === 'interval') {
        ToneDSP.playNote(q.targetMidis[0], instrument, 0.85, 0.85);
        setTimeout(() => ToneDSP.playNote(q.targetMidis[1], instrument, 1.25, 0.9), 580);
        return;
      }
      if (q.mode === 'chord') {
        ToneDSP.playChord(q.targetMidis, instrument, 38, 1.7, 0.8);
        return;
      }
      q.targetMidis.forEach((m, i) => {
        setTimeout(() => ToneDSP.playNote(m, instrument, 0.65, 0.85), i * 520);
      });
    },
    [instrument]
  );

  const nextQuestion = (nextMode = mode, nextDiff = difficulty) => {
    const q = generateQuestion(nextMode, nextDiff, settings.useSolfege);
    setQuestion(q);
    setSelectedKey(null);
    setMelodyInput([]);
    setRevealed(false);
    setTimeout(() => playSequence(q, true), 120);
  };

  useEffect(() => {
    nextQuestion(mode, difficulty);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, difficulty]);

  const handleAnswer = (key: string) => {
    if (revealed) return;
    setSelectedKey(key);
    setRevealed(true);
    const isCorrect = key === question.answerKey;
    triggerHaptic(isCorrect ? 'success' : 'warning');
    onRecordResult(mode, isCorrect);
  };

  const handleMelodyKey = (midi: number) => {
    ToneDSP.playNote(midi, instrument, 0.7, 0.8);
    if (revealed) return;
    const next = [...melodyInput, midi];
    setMelodyInput(next);
    if (next.length >= question.targetMidis.length) {
      const ok = next.every((m, idx) => m === question.targetMidis[idx]);
      setSelectedKey(next.join(','));
      setRevealed(true);
      triggerHaptic(ok ? 'success' : 'warning');
      onRecordResult('melody', ok);
    }
  };

  const accuracy =
    stats.totalAnswered > 0 ? stats.totalCorrect / stats.totalAnswered : 0;
  const isCorrect = revealed && selectedKey === question.answerKey;

  return (
    <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
      <ScreenHeader
        code="03 // LUYỆN CẢM ÂM"
        title="Ear Lab"
        right={<TapeLabel text={`STREAK ${stats.currentStreak}`} tone={stats.currentStreak > 0 ? 'volt' : 'paper'} />}
      />

      {/* Telemetry Stats Bar */}
      <PlateCard dark style={styles.statsCard}>
        <View style={styles.statsRow}>
          <View>
            <Text style={styles.statLabel}>ĐỘ CHÍNH XÁC</Text>
            <Text style={styles.statBig}>{Math.round(accuracy * 100)}%</Text>
          </View>
          <View style={styles.statsMeta}>
            <Text style={styles.statLine}>ĐÚNG: {stats.totalCorrect} / {stats.totalAnswered}</Text>
            <Text style={styles.statLine}>KỶ LỤC STREAK: {stats.bestStreak}</Text>
          </View>
        </View>
        <View style={{ marginTop: 8 }}>
          <VuMeter value={accuracy} segments={20} height={8} dark />
        </View>
      </PlateCard>

      {/* Mode Selector */}
      <View style={styles.modeRow}>
        {MODE_LABELS.map((m) => {
          const active = m.id === mode;
          return (
            <Pressable
              key={m.id}
              onPress={() => setMode(m.id)}
              style={[styles.modeChip, active && styles.modeChipActive]}
            >
              <Text style={[styles.modeChipText, active && { color: COLORS.volt }]}>{m.label}</Text>
            </Pressable>
          );
        })}
      </View>

      {/* Difficulty + Timbre */}
      <View style={styles.subControlRow}>
        <View style={{ flexDirection: 'row', gap: 5, flex: 1 }}>
          {DIFF_LABELS.map((d) => {
            const active = d.id === difficulty;
            return (
              <Pressable
                key={d.id}
                onPress={() => setDifficulty(d.id)}
                style={[styles.diffChip, active && styles.diffChipActive]}
              >
                <Text style={[styles.diffText, active && { color: COLORS.white }]}>{d.label}</Text>
              </Pressable>
            );
          })}
        </View>
      </View>

      <View style={styles.timbreRow}>
        <Text style={styles.timbreLabel}>ÂM SẮC:</Text>
        {(['piano', 'guitar', 'ukulele', 'kalimba'] as InstrumentId[]).map((inst) => (
          <Pressable
            key={inst}
            onPress={() => setInstrument(inst)}
            style={[styles.timbreBtn, instrument === inst && styles.timbreBtnActive]}
          >
            <Text style={[styles.timbreBtnText, instrument === inst && { color: COLORS.ink }]}>
              {inst.toUpperCase()}
            </Text>
          </Pressable>
        ))}
      </View>

      {/* Active Drill Card */}
      <PlateCard crosshairs style={{ marginTop: 12 }}>
        <TapeLabel text={`BÀI TEST · ${MODE_LABELS.find((x) => x.id === mode)?.label}`} tone="cobalt" />
        <Text style={styles.promptText}>{question.promptVi}</Text>

        {/* Playback Controls */}
        <View style={styles.playRow}>
          <HardwarePress
            style={{ flex: 1 }}
            onPress={() => playSequence(question, true)}
            innerStyle={[styles.playBtn, { backgroundColor: COLORS.signal }]}
          >
            <Ionicons name="volume-high" size={18} color={COLORS.white} />
            <Text style={[styles.playBtnText, { color: COLORS.white }]}>PHÁT LẠI ÂM</Text>
          </HardwarePress>
          {question.mode === 'note' && (
            <HardwarePress
              shadowOffset={2}
              onPress={() => ToneDSP.playNote(question.baseMidi, instrument, 0.9, 0.85)}
              innerStyle={styles.refBtn}
            >
              <Text style={styles.refBtnText}>NỐT C4</Text>
            </HardwarePress>
          )}
        </View>

        {/* Answer Options OR Piano Dictation */}
        {question.mode === 'melody' ? (
          <View style={{ marginTop: 14 }}>
            <View style={styles.slotRow}>
              {question.targetMidis.map((m, idx) => {
                const entered = melodyInput[idx];
                const ok = revealed && entered === m;
                const bad = revealed && entered !== undefined && entered !== m;
                return (
                  <View
                    key={idx}
                    style={[
                      styles.melodySlot,
                      ok && { backgroundColor: COLORS.volt },
                      bad && { backgroundColor: '#FFD6D2', borderColor: COLORS.danger },
                    ]}
                  >
                    <Text style={styles.melodySlotText}>
                      {entered !== undefined
                        ? formatMidiNote(entered, settings.useSolfege)
                        : idx === 0
                        ? 'C4?'
                        : `?${idx + 1}`}
                    </Text>
                  </View>
                );
              })}
            </View>
            <PianoKeyboard
              octaves={1}
              startMidi={60}
              useSolfege={settings.useSolfege}
              onPlayMidi={handleMelodyKey}
            />
          </View>
        ) : (
          <View style={styles.optionsGrid}>
            {question.options.map((opt) => {
              const isPicked = selectedKey === opt.key;
              const isAnswer = opt.key === question.answerKey;
              let bg: string = COLORS.surfaceAlt;
              let fg: string = COLORS.ink;
              if (revealed) {
                if (isAnswer) {
                  bg = COLORS.volt;
                  fg = COLORS.ink;
                } else if (isPicked) {
                  bg = COLORS.danger;
                  fg = COLORS.white;
                }
              }
              return (
                <HardwarePress
                  key={opt.key}
                  shadowOffset={2}
                  style={{ width: '48%' }}
                  disabled={revealed}
                  onPress={() => handleAnswer(opt.key)}
                  innerStyle={[styles.optBtn, { backgroundColor: bg }]}
                >
                  <Text style={[styles.optLabel, { color: fg }]}>{opt.label}</Text>
                  {opt.sub && (
                    <Text style={[styles.optSub, { color: revealed && isPicked && !isAnswer ? '#FFE4E0' : COLORS.inkMuted }]}>
                      {opt.sub}
                    </Text>
                  )}
                </HardwarePress>
              );
            })}
          </View>
        )}

        {/* Reveal Banner */}
        {revealed && (
          <View style={[styles.revealBox, { backgroundColor: isCorrect ? COLORS.volt : '#FFF0EC' }]}>
            <Text style={[styles.revealTitle, { color: isCorrect ? COLORS.ink : COLORS.danger }]}>
              {isCorrect ? '✓ CHÍNH XÁC!' : `× ĐÁP ÁN: ${question.answerLabel}`}
            </Text>
            <Text style={styles.revealCue}>{question.cueVi}</Text>
            <View style={{ marginTop: 8 }}>
              <StaffSvg midis={question.targetMidis} width={Math.max(230, width - 90)} height={92} />
            </View>
            <HardwarePress
              onPress={() => nextQuestion()}
              style={{ marginTop: 10 }}
              innerStyle={[styles.playBtn, { backgroundColor: COLORS.ink }]}
            >
              <Text style={[styles.playBtnText, { color: COLORS.volt }]}>CÂU TIẾP THEO →</Text>
            </HardwarePress>
          </View>
        )}
      </PlateCard>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scroll: { padding: 16, paddingBottom: 28 },
  statsCard: { padding: 14, marginBottom: 12 },
  statsRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end' },
  statLabel: { fontFamily: FONTS.monoBold, fontSize: 9.5, color: COLORS.darkMuted, letterSpacing: 0.8 },
  statBig: { fontFamily: FONTS.displayBlack, fontSize: 38, color: COLORS.volt, lineHeight: 42 },
  statsMeta: { alignItems: 'flex-end', gap: 3 },
  statLine: { fontFamily: FONTS.monoBold, fontSize: 10, color: COLORS.bg },
  modeRow: { flexDirection: 'row', gap: 6 },
  modeChip: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 8,
    borderWidth: BORDER.width,
    borderColor: COLORS.ink,
    borderRadius: 2,
    backgroundColor: COLORS.surface,
  },
  modeChipActive: { backgroundColor: COLORS.ink },
  modeChipText: { fontFamily: FONTS.monoBold, fontSize: 9.5, color: COLORS.ink, letterSpacing: 0.4 },
  subControlRow: { flexDirection: 'row', marginTop: 8, gap: 6 },
  diffChip: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 6,
    borderWidth: BORDER.width,
    borderColor: COLORS.ink,
    borderRadius: 2,
    backgroundColor: COLORS.surfaceAlt,
  },
  diffChipActive: { backgroundColor: COLORS.cobalt },
  diffText: { fontFamily: FONTS.monoBold, fontSize: 9, color: COLORS.ink },
  timbreRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    marginTop: 8,
    flexWrap: 'wrap',
  },
  timbreLabel: { fontFamily: FONTS.monoBold, fontSize: 9, color: COLORS.inkMuted, marginRight: 2 },
  timbreBtn: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderWidth: 1.2,
    borderColor: COLORS.ink,
    borderRadius: 2,
    backgroundColor: COLORS.surface,
  },
  timbreBtnActive: { backgroundColor: COLORS.volt },
  timbreBtnText: { fontFamily: FONTS.monoBold, fontSize: 9, color: COLORS.inkMuted },
  promptText: {
    fontFamily: FONTS.bold,
    fontSize: 15,
    color: COLORS.ink,
    marginTop: 10,
    lineHeight: 21,
  },
  playRow: { flexDirection: 'row', gap: 8, marginTop: 12 },
  playBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 12,
  },
  playBtnText: {
    fontFamily: FONTS.monoBold,
    fontSize: 11.5,
    letterSpacing: 0.8,
  },
  refBtn: {
    paddingHorizontal: 14,
    paddingVertical: 12,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: COLORS.surfaceAlt,
  },
  refBtnText: { fontFamily: FONTS.monoBold, fontSize: 10.5, color: COLORS.ink },
  optionsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 9,
    marginTop: 14,
    justifyContent: 'space-between',
  },
  optBtn: {
    alignItems: 'center',
    paddingVertical: 13,
    paddingHorizontal: 8,
  },
  optLabel: { fontFamily: FONTS.bold, fontSize: 13, textAlign: 'center' },
  optSub: { fontFamily: FONTS.mono, fontSize: 9.5, marginTop: 2 },
  slotRow: { flexDirection: 'row', gap: 6, marginBottom: 10 },
  melodySlot: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 8,
    borderWidth: BORDER.width,
    borderColor: COLORS.ink,
    borderRadius: 2,
    backgroundColor: COLORS.surfaceAlt,
  },
  melodySlotText: { fontFamily: FONTS.monoBold, fontSize: 11, color: COLORS.ink },
  revealBox: {
    marginTop: 14,
    borderWidth: BORDER.width,
    borderColor: COLORS.ink,
    borderRadius: 2,
    padding: 12,
  },
  revealTitle: { fontFamily: FONTS.monoBold, fontSize: 12, letterSpacing: 0.6 },
  revealCue: { fontFamily: FONTS.medium, fontSize: 12, color: COLORS.ink, marginTop: 4 },
});
