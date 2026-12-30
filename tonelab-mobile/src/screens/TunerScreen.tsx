import React, { useMemo, useState } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import Svg, { Circle, Line, Path, Rect, Text as SvgText } from 'react-native-svg';
import { Ionicons } from '@expo/vector-icons';
import { BORDER, COLORS, FONTS } from '../theme';
import type { AppSettings, PitchFrame } from '../types';
import {
  BASS_TUNING,
  GUITAR_TUNING,
  NOTE_NAMES_SHARP,
  UKULELE_TUNING,
  formatMidiNote,
  midiToFreq,
} from '../lib/musicTheory';
import { ToneDSP } from '../../modules/tone-dsp';
import {
  HardwarePress,
  LiveBlink,
  PlateCard,
  ScreenHeader,
  TapeLabel,
  VuMeter,
} from '../components/HardwareUI';

type TuningBank = 'free' | 'guitar' | 'ukulele' | 'bass';

export function TunerScreen({
  isListening,
  onToggleListen,
  pitch,
  pitchHistory,
  settings,
  audioError,
}: {
  isListening: boolean;
  onToggleListen: () => void;
  pitch: PitchFrame | null;
  pitchHistory: (number | null)[];
  settings: AppSettings;
  audioError: string | null;
}) {
  const { width } = useWindowDimensions();
  const [bank, setBank] = useState<TuningBank>('free');
  const [targetMidi, setTargetMidi] = useState<number | null>(null);

  const bankStrings =
    bank === 'guitar'
      ? GUITAR_TUNING
      : bank === 'ukulele'
      ? UKULELE_TUNING
      : bank === 'bass'
      ? BASS_TUNING
      : [];

  const voiced = Boolean(pitch && pitch.frequency > 0);
  const displayMidi = targetMidi !== null && voiced ? pitch!.midi : voiced ? pitch!.midi : 0;
  const activeCents = useMemo(() => {
    if (!voiced || !pitch) return 0;
    if (targetMidi !== null) {
      return Math.max(-50, Math.min(50, (pitch.midi - targetMidi) * 100));
    }
    return Math.max(-50, Math.min(50, pitch.cents));
  }, [voiced, pitch, targetMidi]);

  const inTune = voiced && Math.abs(activeCents) <= 10;
  const flatOrSharpLabel = !voiced
    ? 'ĐANG CHỜ TÍN HIỆU'
    : inTune
    ? 'KHỚP CHUẨN · LOCK'
    : activeCents < 0
    ? `THẤP (${Math.round(activeCents)}¢) · CĂNG LÊN ▲`
    : `CAO (+${Math.round(activeCents)}¢) · HẠ XUỐNG ▼`;

  // Scrolling SVG pitch ribbon geometry
  const ribbonW = Math.max(260, width - 64);
  const ribbonH = 112;
  const centerMidi = useMemo(() => {
    if (targetMidi !== null) return targetMidi;
    if (voiced && pitch) return Math.round(pitch.midi);
    return 60;
  }, [targetMidi, voiced, pitch]);

  const ribbonPath = useMemo(() => {
    if (!pitchHistory.length) return '';
    const minM = centerMidi - 4;
    const maxM = centerMidi + 4;
    const stepX = ribbonW / Math.max(1, pitchHistory.length - 1);
    let d = '';
    let drawing = false;
    pitchHistory.forEach((m, i) => {
      if (m === null || m < minM - 2 || m > maxM + 2) {
        drawing = false;
        return;
      }
      const x = i * stepX;
      const norm = (m - minM) / (maxM - minM);
      const y = ribbonH - 12 - norm * (ribbonH - 24);
      if (!drawing) {
        d += `M ${x.toFixed(1)} ${y.toFixed(1)} `;
        drawing = true;
      } else {
        d += `L ${x.toFixed(1)} ${y.toFixed(1)} `;
      }
    });
    return d.trim();
  }, [pitchHistory, centerMidi, ribbonW]);

  const lastPointY = useMemo(() => {
    if (!voiced || !pitch) return null;
    const minM = centerMidi - 4;
    const maxM = centerMidi + 4;
    const norm = Math.max(0, Math.min(1, (pitch.midi - minM) / (maxM - minM)));
    return ribbonH - 12 - norm * (ribbonH - 24);
  }, [voiced, pitch, centerMidi]);

  // 21-segment center-zero cent LED meter
  const centSegments = 21;
  const activeCentIdx = voiced ? Math.round(((activeCents + 50) / 100) * (centSegments - 1)) : -1;

  return (
    <ScrollView
      contentContainerStyle={styles.scroll}
      showsVerticalScrollIndicator={false}
    >
      <ScreenHeader
        code="01 // DÒ NỐT & PITCH"
        title="Tone Tuner"
        right={
          <TapeLabel
            text={`A4 = ${settings.a4Hz}Hz`}
            tone="paper"
          />
        }
      />

      {/* Inverted OLED Master Pitch Console */}
      <PlateCard dark crosshairs style={styles.oledCard}>
        <View style={styles.oledTopRow}>
          <View style={styles.liveRow}>
            <LiveBlink active={isListening} color={COLORS.signal} />
            <Text style={styles.oledMeta}>
              {isListening ? 'MIC LIVE' : 'STANDBY'}
            </Text>
          </View>
          <Text style={styles.oledMeta}>
            {ToneDSP.isNativeAvailable ? 'AVAudioEngine · vDSP' : 'WEB AUDIO DSP'}
          </Text>
        </View>

        {/* Big note readout */}
        <View style={styles.noteCenter}>
          <View style={styles.noteRow}>
            <Text
              style={[
                styles.bigNote,
                inTune && { color: COLORS.volt },
                voiced && !inTune && { color: COLORS.white },
              ]}
            >
              {voiced ? (settings.useSolfege ? pitch!.noteNameVi : pitch!.noteName) : '--'}
            </Text>
            {voiced && (
              <Text style={styles.bigOctave}>{pitch!.octave}</Text>
            )}
          </View>
          <View style={styles.freqRow}>
            <Text style={styles.freqText}>
              {voiced ? `${pitch!.frequency.toFixed(1)} Hz` : '000.0 Hz'}
            </Text>
            <Text style={styles.sep}>|</Text>
            <Text style={styles.freqText}>
              {voiced ? `${activeCents >= 0 ? '+' : ''}${Math.round(activeCents)}¢` : '±00¢'}
            </Text>
            {targetMidi !== null && (
              <>
                <Text style={styles.sep}>|</Text>
                <Text style={[styles.freqText, { color: COLORS.volt }]}>
                  MỤC TIÊU {formatMidiNote(targetMidi, settings.useSolfege)}
                </Text>
              </>
            )}
          </View>
        </View>

        {/* Status badge */}
        <View
          style={[
            styles.statusStrip,
            inTune
              ? { backgroundColor: COLORS.volt, borderColor: COLORS.volt }
              : voiced
              ? { backgroundColor: '#2B1B15', borderColor: COLORS.signal }
              : { backgroundColor: '#1E1E1B', borderColor: '#3A3A34' },
          ]}
        >
          <Text
            style={[
              styles.statusStripText,
              inTune && { color: COLORS.ink },
              voiced && !inTune && { color: COLORS.signal },
            ]}
          >
            {flatOrSharpLabel}
          </Text>
        </View>

        {/* 21-segment cent LED bar */}
        <View style={styles.centWrap}>
          <View style={styles.centScaleRow}>
            <Text style={styles.centTick}>-50¢</Text>
            <Text style={styles.centTick}>-25¢</Text>
            <Text style={[styles.centTick, { color: COLORS.volt }]}>0¢</Text>
            <Text style={styles.centTick}>+25¢</Text>
            <Text style={styles.centTick}>+50¢</Text>
          </View>
          <View style={styles.centLeds}>
            {Array.from({ length: centSegments }).map((_, i) => {
              const isCenter = i === 10;
              const isLit = activeCentIdx === i || (inTune && isCenter);
              const color = isLit
                ? isCenter || Math.abs(i - 10) <= 2
                  ? COLORS.volt
                  : COLORS.signal
                : isCenter
                ? '#4A4E2F'
                : '#2A2A26';
              return (
                <View
                  key={i}
                  style={[
                    styles.centSeg,
                    isCenter && { height: 22 },
                    { backgroundColor: color },
                  ]}
                />
              );
            })}
          </View>
        </View>

        {/* Scrolling live pitch ribbon (foundation for Phase 2 Karaoke Pitch Coach!) */}
        {settings.showPitchTrace && (
          <View style={styles.ribbonBox}>
            <View style={styles.ribbonHeader}>
              <Text style={styles.oledMeta}>DÃY CAO ĐỘ REALTIME</Text>
              <Text style={styles.oledMeta}>
                {formatMidiNote(centerMidi, settings.useSolfege)} ±4 ST
              </Text>
            </View>
            <Svg width={ribbonW} height={ribbonH}>
              <Rect x={0} y={0} width={ribbonW} height={ribbonH} fill="#0E0E0D" rx={2} />
              {[-2, 0, 2].map((off) => {
                const norm = (off + 4) / 8;
                const y = ribbonH - 12 - norm * (ribbonH - 24);
                return (
                  <React.Fragment key={off}>
                    <Line
                      x1={0}
                      y1={y}
                      x2={ribbonW}
                      y2={y}
                      stroke={off === 0 ? '#4E5822' : '#242420'}
                      strokeWidth={off === 0 ? 1.5 : 1}
                      strokeDasharray={off === 0 ? '6,4' : undefined}
                    />
                    <SvgText x={5} y={y - 3} fontSize={8} fill={off === 0 ? COLORS.volt : '#606058'}>
                      {formatMidiNote(centerMidi + off, settings.useSolfege)}
                    </SvgText>
                  </React.Fragment>
                );
              })}
              {ribbonPath.length > 0 && (
                <Path
                  d={ribbonPath}
                  fill="none"
                  stroke={inTune ? COLORS.volt : COLORS.signal}
                  strokeWidth={2.5}
                  strokeLinejoin="round"
                  strokeLinecap="round"
                />
              )}
              {lastPointY !== null && (
                <Circle
                  cx={ribbonW - 2}
                  cy={lastPointY}
                  r={4.5}
                  fill={inTune ? COLORS.volt : COLORS.signal}
                />
              )}
            </Svg>
          </View>
        )}

        {/* Signal VU meter */}
        <View style={{ marginTop: 10, gap: 4 }}>
          <View style={styles.oledTopRow}>
            <Text style={styles.oledMeta}>RMS INPUT</Text>
            <Text style={styles.oledMeta}>
              ĐỘ RÕ: {voiced ? `${Math.round((pitch?.clarity ?? 0) * 100)}%` : '--'}
            </Text>
          </View>
          <VuMeter value={Math.min(1, (pitch?.rms ?? 0) * 6)} segments={20} height={8} dark />
        </View>
      </PlateCard>

      {audioError && (
        <View style={styles.errorBox}>
          <Ionicons name="warning-outline" size={16} color={COLORS.white} />
          <Text style={styles.errorText}>{audioError}</Text>
        </View>
      )}

      {/* Primary mechanical switch */}
      <HardwarePress
        onPress={onToggleListen}
        style={{ marginTop: 14 }}
        innerStyle={[
          styles.mainBtn,
          { backgroundColor: isListening ? COLORS.ink : COLORS.signal },
        ]}
      >
        <Ionicons
          name={isListening ? 'mic-off' : 'mic'}
          size={20}
          color={isListening ? COLORS.volt : COLORS.white}
        />
        <Text
          style={[
            styles.mainBtnText,
            { color: isListening ? COLORS.volt : COLORS.white },
          ]}
        >
          {isListening ? 'DỪNG MICRO' : 'BẬT MICRO DÒ NỐT REALTIME'}
        </Text>
      </HardwarePress>

      {/* Instrument string tuner preset */}
      <PlateCard style={{ marginTop: 14 }}>
        <View style={styles.sectionHead}>
          <TapeLabel text="CHẾ ĐỘ DÂY" tone="cobalt" />
          <Text style={styles.hintText}>Chạm dây để nghe nốt chuẩn & khóa mục tiêu</Text>
        </View>
        <View style={styles.bankRow}>
          {(['free', 'guitar', 'ukulele', 'bass'] as TuningBank[]).map((b) => {
            const active = bank === b;
            const labels: Record<TuningBank, string> = {
              free: 'TỰ DO',
              guitar: 'GUITAR',
              ukulele: 'UKULELE',
              bass: 'BASS',
            };
            return (
              <Pressable
                key={b}
                onPress={() => {
                  setBank(b);
                  setTargetMidi(null);
                }}
                style={[styles.bankChip, active && styles.bankChipActive]}
              >
                <Text style={[styles.bankChipText, active && { color: COLORS.volt }]}>
                  {labels[b]}
                </Text>
              </Pressable>
            );
          })}
        </View>

        {bankStrings.length > 0 && (
          <View style={styles.stringsGrid}>
            {bankStrings.map((s) => {
              const selected = targetMidi === s.midi;
              return (
                <HardwarePress
                  key={s.label}
                  shadowOffset={2}
                  style={{ width: '31%' }}
                  onPress={() => {
                    setTargetMidi(selected ? null : s.midi);
                    ToneDSP.playNote(s.midi, bank === 'ukulele' ? 'ukulele' : 'guitar', 1.6, 0.9);
                  }}
                  innerStyle={[
                    styles.stringBtn,
                    selected && { backgroundColor: COLORS.volt },
                  ]}
                >
                  <Text style={styles.stringBtnNote}>{s.label}</Text>
                  <Text style={styles.stringBtnHz}>
                    {midiToFreq(s.midi, settings.a4Hz).toFixed(1)}Hz
                  </Text>
                </HardwarePress>
              );
            })}
          </View>
        )}
      </PlateCard>

      {/* 12-Bin Chroma Energy Monitor */}
      <PlateCard style={{ marginTop: 14 }}>
        <View style={styles.sectionHead}>
          <TapeLabel text="CHROMA 12 NỐT" tone="ink" />
          <Text style={styles.hintText}>Nền tảng nhận diện hợp âm (Phase 2/3)</Text>
        </View>
        <View style={styles.chromaRow}>
          {NOTE_NAMES_SHARP.map((name, i) => {
            const energy = pitch?.chroma?.[i] ?? 0;
            const barH = Math.max(4, Math.round(energy * 48));
            const isPeak = voiced && pitch!.nearestMidi % 12 === i;
            return (
              <View key={name} style={styles.chromaCol}>
                <View style={styles.chromaTrack}>
                  <View
                    style={[
                      styles.chromaBar,
                      {
                        height: barH,
                        backgroundColor: isPeak ? COLORS.signal : energy > 0.45 ? COLORS.cobalt : COLORS.ink,
                      },
                    ]}
                  />
                </View>
                <Text style={[styles.chromaLabel, isPeak && { color: COLORS.signal }]}>
                  {name}
                </Text>
              </View>
            );
          })}
        </View>
      </PlateCard>
      <Text style={styles.bottomSpacerNote}>
        Mẹo: Đưa mic cách đàn/miệng 15–25cm. Trong bản IPA trên iPhone, engine native AVAudioEngine + vDSP xử lý độ trễ ~30ms.
      </Text>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scroll: {
    padding: 16,
    paddingBottom: 28,
  },
  oledCard: {
    padding: 14,
  },
  oledTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  liveRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  oledMeta: {
    fontFamily: FONTS.monoBold,
    fontSize: 9.5,
    letterSpacing: 1,
    color: COLORS.darkMuted,
  },
  noteCenter: {
    alignItems: 'center',
    paddingVertical: 10,
  },
  noteRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
  },
  bigNote: {
    fontFamily: FONTS.displayBlack,
    fontSize: 64,
    lineHeight: 70,
    color: '#4F4F48',
    letterSpacing: -2,
    fontVariant: ['tabular-nums'],
  },
  bigOctave: {
    fontFamily: FONTS.monoBold,
    fontSize: 22,
    color: COLORS.darkMuted,
    marginTop: 10,
    marginLeft: 3,
  },
  freqRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 2,
    flexWrap: 'wrap',
    justifyContent: 'center',
  },
  freqText: {
    fontFamily: FONTS.monoBold,
    fontSize: 11.5,
    color: COLORS.bg,
    fontVariant: ['tabular-nums'],
  },
  sep: {
    color: '#44443E',
    fontFamily: FONTS.mono,
  },
  statusStrip: {
    alignSelf: 'center',
    borderWidth: 1,
    borderRadius: 2,
    paddingHorizontal: 10,
    paddingVertical: 4,
    marginBottom: 12,
  },
  statusStripText: {
    fontFamily: FONTS.monoBold,
    fontSize: 10,
    letterSpacing: 1,
    color: COLORS.darkMuted,
  },
  centWrap: {
    gap: 4,
  },
  centScaleRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  centTick: {
    fontFamily: FONTS.mono,
    fontSize: 8.5,
    color: COLORS.darkMuted,
  },
  centLeds: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    height: 24,
  },
  centSeg: {
    flex: 1,
    height: 14,
    borderRadius: 1,
  },
  ribbonBox: {
    marginTop: 12,
    gap: 5,
    borderTopWidth: 1,
    borderTopColor: '#2A2A26',
    paddingTop: 10,
  },
  ribbonHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  errorBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: COLORS.danger,
    borderWidth: BORDER.width,
    borderColor: COLORS.ink,
    borderRadius: BORDER.radius,
    padding: 10,
    marginTop: 10,
  },
  errorText: {
    fontFamily: FONTS.medium,
    fontSize: 12,
    color: COLORS.white,
    flex: 1,
  },
  mainBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 14,
  },
  mainBtnText: {
    fontFamily: FONTS.monoBold,
    fontSize: 12.5,
    letterSpacing: 1,
  },
  sectionHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    marginBottom: 10,
    flexWrap: 'wrap',
  },
  hintText: {
    fontFamily: FONTS.mono,
    fontSize: 9.5,
    color: COLORS.inkMuted,
  },
  bankRow: {
    flexDirection: 'row',
    gap: 6,
  },
  bankChip: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 7,
    borderWidth: BORDER.width,
    borderColor: COLORS.ink,
    borderRadius: BORDER.radiusTight,
    backgroundColor: COLORS.surfaceAlt,
  },
  bankChipActive: {
    backgroundColor: COLORS.ink,
  },
  bankChipText: {
    fontFamily: FONTS.monoBold,
    fontSize: 9.5,
    color: COLORS.ink,
    letterSpacing: 0.6,
  },
  stringsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 12,
  },
  stringBtn: {
    alignItems: 'center',
    paddingVertical: 9,
  },
  stringBtnNote: {
    fontFamily: FONTS.display,
    fontSize: 16,
    color: COLORS.ink,
  },
  stringBtnHz: {
    fontFamily: FONTS.mono,
    fontSize: 9,
    color: COLORS.inkMuted,
    marginTop: 2,
  },
  chromaRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    gap: 4,
    paddingTop: 4,
  },
  chromaCol: {
    flex: 1,
    alignItems: 'center',
    gap: 4,
  },
  chromaTrack: {
    width: '100%',
    height: 50,
    backgroundColor: COLORS.surfaceAlt,
    borderWidth: 1,
    borderColor: COLORS.ink,
    borderRadius: 2,
    justifyContent: 'flex-end',
    overflow: 'hidden',
  },
  chromaBar: {
    width: '100%',
  },
  chromaLabel: {
    fontFamily: FONTS.monoBold,
    fontSize: 8.5,
    color: COLORS.inkMuted,
  },
  bottomSpacerNote: {
    fontFamily: FONTS.mono,
    fontSize: 10,
    color: COLORS.inkMuted,
    lineHeight: 15,
    marginTop: 14,
  },
});
