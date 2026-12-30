import React, { useEffect, useMemo, useRef, useState } from 'react';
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
import type { AppSettings, InstrumentId, PitchFrame, TheoryLesson } from '../types';
import {
  NOTE_NAMES_SHARP,
  SCALES,
  THEORY_LESSONS,
  formatMidiNote,
  getDiatonicChords,
  getScalePitchClasses,
  midiToFreq,
} from '../lib/musicTheory';
import { getChordMidis } from '../lib/chordLibrary';
import { ToneDSP } from '../../modules/tone-dsp';
import {
  HardwarePress,
  LiveBlink,
  PlateCard,
  ScreenHeader,
  TapeLabel,
  VuMeter,
  triggerHaptic,
} from '../components/HardwareUI';
import { StaffSvg } from '../components/StaffSvg';
import {
  FretboardPad,
  KalimbaPad,
  PianoKeyboard,
} from '../components/InteractiveInstruments';

const INSTRUMENTS: { id: InstrumentId; label: string }[] = [
  { id: 'piano', label: 'PIANO' },
  { id: 'guitar', label: 'GUITAR' },
  { id: 'ukulele', label: 'UKULELE' },
  { id: 'kalimba', label: 'KALIMBA' },
];

export function TheoryScreen({
  isListening,
  onToggleListen,
  pitch,
  settings,
  completedLessons,
  onCompleteLesson,
}: {
  isListening: boolean;
  onToggleListen: () => void;
  pitch: PitchFrame | null;
  settings: AppSettings;
  completedLessons: string[];
  onCompleteLesson: (lessonId: string) => void;
}) {
  const { width } = useWindowDimensions();
  const [instrument, setInstrument] = useState<InstrumentId>(settings.defaultInstrument);
  const [mode, setMode] = useState<'explore' | 'dictate'>('explore');

  // Explore state
  const [rootPc, setRootPc] = useState(0); // C
  const [scaleId, setScaleId] = useState('major');
  const [lastPlayedMidi, setLastPlayedMidi] = useState<number | null>(60);

  // Dictate / Lesson state
  const [lesson, setLesson] = useState<TheoryLesson>(THEORY_LESSONS[0]);
  const [stepIdx, setStepIdx] = useState(0);
  const [holdProgress, setHoldProgress] = useState(0); // 0..1
  const [lessonDone, setLessonDone] = useState(false);
  const [feedback, setFeedback] = useState<string>('Bật Micro hoặc bấm đúng nốt trên đàn để kiểm tra.');
  const holdStartRef = useRef<number | null>(null);
  const advanceLockRef = useRef(false);

  const scalePcs = useMemo(() => getScalePitchClasses(rootPc, scaleId), [rootPc, scaleId]);
  const diatonicChords = useMemo(() => getDiatonicChords(rootPc, scaleId), [rootPc, scaleId]);
  const activeScale = useMemo(() => SCALES.find((s) => s.id === scaleId) ?? SCALES[0], [scaleId]);

  const currentTargetMidi = !lessonDone ? lesson.targetMidis[stepIdx] ?? null : null;
  const voiced = Boolean(pitch && pitch.frequency > 0);

  const handlePlayNote = (midi: number) => {
    setLastPlayedMidi(midi);
    ToneDSP.playNote(midi, instrument, instrument === 'guitar' ? 1.5 : 1.1, 0.85);

    if (mode === 'dictate' && currentTargetMidi !== null && !advanceLockRef.current) {
      if (Math.round(midi) === currentTargetMidi) {
        triggerHaptic('success');
        setFeedback(`✓ Đúng nốt ${formatMidiNote(currentTargetMidi, settings.useSolfege)}!`);
        advanceStep();
      } else {
        const diff = midi - currentTargetMidi;
        setFeedback(
          diff < 0
            ? `Bạn vừa đánh thấp hơn ${Math.abs(diff)} nửa cung — thử lên cao hơn ▲`
            : `Bạn vừa đánh cao hơn ${diff} nửa cung — thử hạ xuống ▼`
        );
      }
    }
  };

  const advanceStep = () => {
    advanceLockRef.current = true;
    holdStartRef.current = null;
    setHoldProgress(1);
    setTimeout(() => {
      setHoldProgress(0);
      setStepIdx((prev) => {
        if (prev + 1 >= lesson.targetMidis.length) {
          setLessonDone(true);
          onCompleteLesson(lesson.id);
          setFeedback(`HOÀN THÀNH ${lesson.code}! Tuyệt vời.`);
          return prev;
        }
        setFeedback(`Tiếp theo: ${formatMidiNote(lesson.targetMidis[prev + 1], settings.useSolfege)}`);
        return prev + 1;
      });
      advanceLockRef.current = false;
    }, 360);
  };

  // Real-time microphone dictation check
  useEffect(() => {
    if (mode !== 'dictate' || lessonDone || currentTargetMidi === null || !isListening || advanceLockRef.current) {
      holdStartRef.current = null;
      return;
    }
    if (!voiced || !pitch) {
      holdStartRef.current = null;
      setHoldProgress(0);
      return;
    }

    const diffSemitones = pitch.midi - currentTargetMidi;
    const absCents = Math.abs(diffSemitones * 100);
    // Allow exact pitch OR octave-equivalent check if user is singing/playing guitar higher/lower? Keep exact first, hint if octave off.
    if (absCents <= 28) {
      if (holdStartRef.current === null) {
        holdStartRef.current = Date.now();
      }
      const held = Date.now() - holdStartRef.current;
      const pct = Math.min(1, held / 320);
      setHoldProgress(pct);
      setFeedback(`Giữ chắc ${formatMidiNote(currentTargetMidi, settings.useSolfege)} (${Math.round(diffSemitones * 100)}¢)...`);
      if (held >= 320) {
        triggerHaptic('success');
        ToneDSP.playNote(currentTargetMidi, 'kalimba', 0.45, 0.45);
        advanceStep();
      }
    } else {
      holdStartRef.current = null;
      setHoldProgress(0);
      if (Math.abs(Math.abs(diffSemitones) - 12) < 0.35) {
        setFeedback(`Đúng tên nốt nhưng lệch 1 quãng tám (${diffSemitones > 0 ? 'cao hơn' : 'thấp hơn'}).`);
      } else if (diffSemitones < 0) {
        setFeedback(`THẤP HƠN ${Math.abs(Math.round(diffSemitones))} nửa cung · ▲ Đánh/hát cao lên`);
      } else {
        setFeedback(`CAO HƠN ${Math.round(diffSemitones)} nửa cung · ▼ Hạ xuống`);
      }
    }
  }, [pitch, voiced, mode, lessonDone, currentTargetMidi, isListening]);

  const selectLesson = (next: TheoryLesson) => {
    setLesson(next);
    setStepIdx(0);
    setLessonDone(false);
    setHoldProgress(0);
    holdStartRef.current = null;
    setFeedback(`Mục tiêu: ${formatMidiNote(next.targetMidis[0], settings.useSolfege)}.`);
  };

  const staffMidis =
    mode === 'dictate'
      ? lesson.targetMidis
      : lastPlayedMidi !== null
      ? [lastPlayedMidi]
      : [60];

  const staffWidth = Math.max(250, width - 64);

  return (
    <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
      <ScreenHeader
        code="02 // NHẠC LÝ & NHẠC CỤ"
        title="Theory Deck"
        right={<TapeLabel text={`${completedLessons.length}/${THEORY_LESSONS.length} BÀI`} tone="volt" />}
      />

      {/* Mode Switch */}
      <View style={styles.modeRow}>
        <Pressable
          onPress={() => setMode('explore')}
          style={[styles.modeBtn, mode === 'explore' && styles.modeBtnActive]}
        >
          <Text style={[styles.modeBtnText, mode === 'explore' && { color: COLORS.volt }]}>
            TỰ DO & ÂM GIAI
          </Text>
        </Pressable>
        <Pressable
          onPress={() => setMode('dictate')}
          style={[styles.modeBtn, mode === 'dictate' && styles.modeBtnActive]}
        >
          <Text style={[styles.modeBtnText, mode === 'dictate' && { color: COLORS.volt }]}>
            DICTATE QUA MIC
          </Text>
        </Pressable>
      </View>

      {/* Instrument Selector */}
      <View style={styles.instRow}>
        {INSTRUMENTS.map((inst) => {
          const active = inst.id === instrument;
          return (
            <Pressable
              key={inst.id}
              onPress={() => setInstrument(inst.id)}
              style={[styles.instChip, active && styles.instChipActive]}
            >
              <Text style={[styles.instChipText, active && { color: COLORS.white }]}>
                {inst.label}
              </Text>
            </Pressable>
          );
        })}
      </View>

      {/* Staff Visualizer */}
      <PlateCard style={{ marginTop: 12 }}>
        <View style={styles.staffHeader}>
          <TapeLabel
            text={mode === 'dictate' ? `KHUÔNG NHẠC · ${lesson.code}` : 'KHUÔNG NHẠC KHÓA SOL'}
            tone="ink"
          />
          <Text style={styles.noteTelemetry}>
            {mode === 'dictate' && currentTargetMidi !== null
              ? `MỤC TIÊU ${formatMidiNote(currentTargetMidi, settings.useSolfege)}`
              : lastPlayedMidi !== null
              ? `${formatMidiNote(lastPlayedMidi, settings.useSolfege)} · ${midiToFreq(lastPlayedMidi, settings.a4Hz).toFixed(1)}Hz`
              : '--'}
          </Text>
        </View>
        <StaffSvg
          midis={staffMidis}
          highlightMidi={
            mode === 'dictate'
              ? currentTargetMidi
              : lastPlayedMidi
          }
          width={staffWidth}
        />

        {mode === 'dictate' && (
          <View style={styles.dictatePanel}>
            <View style={styles.dictateTopRow}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                <LiveBlink active={isListening} color={COLORS.signal} />
                <Text style={styles.dictateStatus}>
                  {isListening
                    ? voiced
                      ? `MIC: ${settings.useSolfege ? pitch!.noteNameVi : pitch!.noteName}${pitch!.octave} (${Math.round(pitch!.cents)}¢)`
                      : 'MIC ĐANG LẮNG NGHE...'
                    : 'MIC ĐANG TẮT'}
                </Text>
              </View>
              <Pressable onPress={() => currentTargetMidi !== null && handlePlayNote(currentTargetMidi)}>
                <Text style={styles.listenHint}>🔊 NGHE MẪU</Text>
              </Pressable>
            </View>
            <VuMeter value={holdProgress} segments={18} height={9} activeColor={COLORS.volt} />
            <Text style={[styles.feedbackText, lessonDone && { color: COLORS.ok }]}>
              {feedback}
            </Text>
            <View style={styles.dictateActions}>
              <HardwarePress
                shadowOffset={2}
                style={{ flex: 1 }}
                onPress={onToggleListen}
                innerStyle={[
                  styles.smallBtn,
                  { backgroundColor: isListening ? COLORS.ink : COLORS.signal },
                ]}
              >
                <Ionicons
                  name={isListening ? 'mic-off' : 'mic'}
                  size={15}
                  color={isListening ? COLORS.volt : COLORS.white}
                />
                <Text style={[styles.smallBtnText, { color: isListening ? COLORS.volt : COLORS.white }]}>
                  {isListening ? 'TẮT MIC' : 'BẬT MIC CHẤM NỐT'}
                </Text>
              </HardwarePress>
              <HardwarePress
                shadowOffset={2}
                onPress={() => selectLesson(lesson)}
                innerStyle={[styles.smallBtn, { paddingHorizontal: 14 }]}
              >
                <Ionicons name="refresh" size={15} color={COLORS.ink} />
                <Text style={styles.smallBtnText}>LÀM LẠI</Text>
              </HardwarePress>
            </View>
          </View>
        )}
      </PlateCard>

      {/* Playable Interactive Instrument */}
      <PlateCard style={{ marginTop: 12 }}>
        <View style={styles.staffHeader}>
          <TapeLabel text={`${instrument.toUpperCase()} TƯƠNG TÁC`} tone="cobalt" />
          <Text style={styles.noteTelemetry}>
            {mode === 'explore' ? `${NOTE_NAMES_SHARP[rootPc]} · ${activeScale.formula}` : `TIẾN ĐỘ ${lessonDone ? lesson.targetMidis.length : stepIdx}/${lesson.targetMidis.length}`}
          </Text>
        </View>

        {instrument === 'piano' && (
          <PianoKeyboard
            octaves={2}
            startMidi={60}
            scalePcs={mode === 'explore' ? scalePcs : []}
            targetMidi={mode === 'dictate' ? currentTargetMidi : null}
            detectedMidi={mode === 'dictate' && voiced ? pitch!.nearestMidi : null}
            useSolfege={settings.useSolfege}
            onPlayMidi={handlePlayNote}
          />
        )}
        {(instrument === 'guitar' || instrument === 'ukulele') && (
          <FretboardPad
            instrument={instrument}
            scalePcs={mode === 'explore' ? scalePcs : []}
            targetMidi={mode === 'dictate' ? currentTargetMidi : null}
            detectedMidi={mode === 'dictate' && voiced ? pitch!.nearestMidi : null}
            useSolfege={settings.useSolfege}
            onPlayMidi={handlePlayNote}
          />
        )}
        {instrument === 'kalimba' && (
          <KalimbaPad
            scalePcs={mode === 'explore' ? scalePcs : []}
            targetMidi={mode === 'dictate' ? currentTargetMidi : null}
            detectedMidi={mode === 'dictate' && voiced ? pitch!.nearestMidi : null}
            useSolfege={settings.useSolfege}
            onPlayMidi={handlePlayNote}
          />
        )}
      </PlateCard>

      {/* Explore: Scale + Diatonic Chords */}
      {mode === 'explore' ? (
        <PlateCard style={{ marginTop: 12 }}>
          <View style={styles.staffHeader}>
            <TapeLabel text="BẢNG ÂM GIAI & HỢP ÂM" tone="ink" />
            <Text style={styles.noteTelemetry}>{activeScale.mood}</Text>
          </View>

          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 5, paddingBottom: 8 }}>
            {NOTE_NAMES_SHARP.map((name, pc) => {
              const active = pc === rootPc;
              return (
                <Pressable
                  key={name}
                  onPress={() => setRootPc(pc)}
                  style={[styles.rootChip, active && styles.rootChipActive]}
                >
                  <Text style={[styles.rootChipText, active && { color: COLORS.volt }]}>{name}</Text>
                </Pressable>
              );
            })}
          </ScrollView>

          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6, paddingBottom: 10 }}>
            {SCALES.map((s) => {
              const active = s.id === scaleId;
              return (
                <Pressable
                  key={s.id}
                  onPress={() => setScaleId(s.id)}
                  style={[styles.scaleChip, active && styles.scaleChipActive]}
                >
                  <Text style={[styles.scaleChipText, active && { color: COLORS.white }]}>
                    {s.nameVi}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>

          <View style={styles.scaleNotesRow}>
            {scalePcs.map((pc, i) => (
              <Pressable
                key={`${pc}-${i}`}
                onPress={() => handlePlayNote(60 + pc)}
                style={styles.scaleNoteCell}
              >
                <Text style={styles.scaleNoteDeg}>{i + 1}</Text>
                <Text style={styles.scaleNoteName}>{NOTE_NAMES_SHARP[pc]}</Text>
              </Pressable>
            ))}
          </View>

          {diatonicChords.length > 0 && (
            <View style={{ marginTop: 12 }}>
              <Text style={styles.subLabel}>HỢP ÂM TRONG TÔNG (CHẠM ĐỂ QUẠT):</Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 7, marginTop: 6 }}>
                {diatonicChords.map((c) => (
                  <HardwarePress
                    key={c.symbol}
                    shadowOffset={2}
                    onPress={() => {
                      const midis = getChordMidis(c.symbol, instrument);
                      ToneDSP.playChord(midis, instrument, instrument === 'piano' ? 12 : 34, 1.5, 0.8);
                    }}
                    innerStyle={styles.chordChip}
                  >
                    <Text style={styles.chordRoman}>{c.roman}</Text>
                    <Text style={styles.chordSym}>{c.symbol}</Text>
                  </HardwarePress>
                ))}
              </ScrollView>
            </View>
          )}
        </PlateCard>
      ) : (
        /* Dictate: Lesson picker */
        <PlateCard style={{ marginTop: 12 }}>
          <View style={styles.staffHeader}>
            <TapeLabel text="CHỌN BÀI LUYỆN DICTATE" tone="ink" />
          </View>
          <View style={{ gap: 8 }}>
            {THEORY_LESSONS.map((l) => {
              const selected = l.id === lesson.id;
              const done = completedLessons.includes(l.id);
              return (
                <Pressable
                  key={l.id}
                  onPress={() => selectLesson(l)}
                  style={[styles.lessonRow, selected && styles.lessonRowActive]}
                >
                  <View style={[styles.lessonCode, done && { backgroundColor: COLORS.volt }]}>
                    <Text style={styles.lessonCodeText}>{done ? '✓' : l.code}</Text>
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.lessonTitle}>{l.title}</Text>
                    <Text style={styles.lessonSub}>{l.hint}</Text>
                  </View>
                  <Ionicons name="chevron-forward" size={16} color={COLORS.inkMuted} />
                </Pressable>
              );
            })}
          </View>
        </PlateCard>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scroll: { padding: 16, paddingBottom: 28 },
  modeRow: { flexDirection: 'row', gap: 8, marginBottom: 8 },
  modeBtn: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 10,
    borderWidth: BORDER.width,
    borderColor: COLORS.ink,
    borderRadius: BORDER.radiusTight,
    backgroundColor: COLORS.surface,
  },
  modeBtnActive: { backgroundColor: COLORS.ink },
  modeBtnText: {
    fontFamily: FONTS.monoBold,
    fontSize: 10.5,
    letterSpacing: 0.8,
    color: COLORS.ink,
  },
  instRow: { flexDirection: 'row', gap: 6 },
  instChip: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 7,
    borderWidth: BORDER.width,
    borderColor: COLORS.ink,
    borderRadius: BORDER.radiusTight,
    backgroundColor: COLORS.surfaceAlt,
  },
  instChipActive: { backgroundColor: COLORS.cobalt },
  instChipText: {
    fontFamily: FONTS.monoBold,
    fontSize: 9.5,
    color: COLORS.ink,
    letterSpacing: 0.6,
  },
  staffHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    marginBottom: 9,
    flexWrap: 'wrap',
  },
  noteTelemetry: {
    fontFamily: FONTS.monoBold,
    fontSize: 9.5,
    color: COLORS.inkMuted,
  },
  dictatePanel: {
    marginTop: 10,
    gap: 7,
    borderTopWidth: 1,
    borderTopColor: '#D6D3C7',
    paddingTop: 10,
  },
  dictateTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  dictateStatus: {
    fontFamily: FONTS.monoBold,
    fontSize: 10,
    color: COLORS.ink,
  },
  listenHint: {
    fontFamily: FONTS.monoBold,
    fontSize: 10,
    color: COLORS.cobalt,
  },
  feedbackText: {
    fontFamily: FONTS.semi,
    fontSize: 12,
    color: COLORS.ink,
  },
  dictateActions: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 2,
  },
  smallBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 10,
    paddingHorizontal: 10,
  },
  smallBtnText: {
    fontFamily: FONTS.monoBold,
    fontSize: 10.5,
    color: COLORS.ink,
    letterSpacing: 0.7,
  },
  rootChip: {
    width: 34,
    height: 32,
    borderWidth: BORDER.width,
    borderColor: COLORS.ink,
    borderRadius: 2,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: COLORS.surfaceAlt,
  },
  rootChipActive: { backgroundColor: COLORS.ink },
  rootChipText: {
    fontFamily: FONTS.monoBold,
    fontSize: 11,
    color: COLORS.ink,
  },
  scaleChip: {
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderWidth: BORDER.width,
    borderColor: COLORS.ink,
    borderRadius: 2,
    backgroundColor: COLORS.surfaceAlt,
  },
  scaleChipActive: { backgroundColor: COLORS.cobalt },
  scaleChipText: {
    fontFamily: FONTS.monoBold,
    fontSize: 10,
    color: COLORS.ink,
  },
  scaleNotesRow: {
    flexDirection: 'row',
    gap: 5,
  },
  scaleNoteCell: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 7,
    borderWidth: BORDER.width,
    borderColor: COLORS.ink,
    borderRadius: 2,
    backgroundColor: COLORS.volt,
  },
  scaleNoteDeg: {
    fontFamily: FONTS.mono,
    fontSize: 8.5,
    color: COLORS.inkMuted,
  },
  scaleNoteName: {
    fontFamily: FONTS.display,
    fontSize: 14,
    color: COLORS.ink,
  },
  subLabel: {
    fontFamily: FONTS.monoBold,
    fontSize: 9.5,
    color: COLORS.inkMuted,
    letterSpacing: 0.6,
  },
  chordChip: {
    minWidth: 58,
    alignItems: 'center',
    paddingVertical: 8,
    paddingHorizontal: 10,
  },
  chordRoman: {
    fontFamily: FONTS.mono,
    fontSize: 9,
    color: COLORS.inkMuted,
  },
  chordSym: {
    fontFamily: FONTS.display,
    fontSize: 15,
    color: COLORS.ink,
  },
  lessonRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 9,
    borderWidth: BORDER.width,
    borderColor: COLORS.ink,
    borderRadius: 2,
    backgroundColor: COLORS.surfaceAlt,
  },
  lessonRowActive: {
    backgroundColor: '#E9ECF8',
    borderColor: COLORS.cobalt,
  },
  lessonCode: {
    width: 38,
    height: 30,
    borderWidth: 1.5,
    borderColor: COLORS.ink,
    borderRadius: 2,
    backgroundColor: COLORS.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  lessonCodeText: {
    fontFamily: FONTS.monoBold,
    fontSize: 10,
    color: COLORS.ink,
  },
  lessonTitle: {
    fontFamily: FONTS.bold,
    fontSize: 12.5,
    color: COLORS.ink,
  },
  lessonSub: {
    fontFamily: FONTS.mono,
    fontSize: 9.5,
    color: COLORS.inkMuted,
    marginTop: 1,
  },
});
