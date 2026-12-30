import React, { useEffect, useRef, useState } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { BORDER, COLORS, FONTS } from '../theme';
import type { AppSettings } from '../types';
import { NOTE_NAMES_SHARP } from '../lib/musicTheory';
import { CHORD_QUALITIES, getChordMidis, getChordVoicing } from '../lib/chordLibrary';
import { ToneDSP } from '../../modules/tone-dsp';
import {
  HardwarePress,
  PlateCard,
  ScreenHeader,
  TapeLabel,
  triggerHaptic,
} from '../components/HardwareUI';
import { ChordDiagram } from '../components/ChordDiagram';

const TIME_SIGS = [
  { id: '2/4', beats: 2 },
  { id: '3/4', beats: 3 },
  { id: '4/4', beats: 4 },
  { id: '6/8', beats: 6 },
];

export function StudioLabScreen({
  settings,
  onUpdateSettings,
}: {
  settings: AppSettings;
  onUpdateSettings: (next: AppSettings) => void;
}) {
  // Metronome
  const [bpm, setBpm] = useState(96);
  const [beatsPerBar, setBeatsPerBar] = useState(4);
  const [running, setRunning] = useState(false);
  const [currentBeat, setCurrentBeat] = useState(-1);
  const tapTimesRef = useRef<number[]>([]);

  // Chord dictionary
  const [dictRoot, setDictRoot] = useState('C');
  const [dictQuality, setDictQuality] = useState('');

  useEffect(() => {
    if (!running) {
      setCurrentBeat(-1);
      return;
    }
    let beat = 0;
    const playBeat = () => {
      const accent = beat === 0;
      setCurrentBeat(beat);
      ToneDSP.playTick(accent, accent ? 0.9 : 0.65);
      beat = (beat + 1) % beatsPerBar;
    };
    playBeat();
    const intervalMs = Math.max(220, Math.round(60000 / bpm));
    const timer = setInterval(playBeat, intervalMs);
    return () => clearInterval(timer);
  }, [running, bpm, beatsPerBar]);

  const handleTapTempo = () => {
    const now = Date.now();
    const recent = [...tapTimesRef.current.filter((t) => now - t < 2500), now].slice(-5);
    tapTimesRef.current = recent;
    triggerHaptic('tap');
    if (recent.length >= 2) {
      let sum = 0;
      for (let i = 1; i < recent.length; i++) sum += recent[i] - recent[i - 1];
      const avg = sum / (recent.length - 1);
      setBpm(Math.max(40, Math.min(220, Math.round(60000 / avg))));
    }
  };

  const dictSymbol = `${dictRoot}${dictQuality}`;
  const voicing = getChordVoicing(dictSymbol);

  return (
    <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
      <ScreenHeader
        code="05 // STUDIO & LỘ TRÌNH"
        title="Lab & Gear"
        right={<TapeLabel text="v1.0.0" tone="ink" />}
      />

      {/* Hardware Metronome */}
      <PlateCard dark crosshairs>
        <View style={styles.rowBetween}>
          <TapeLabel text="MÁY ĐẾM NHỊP" tone="volt" />
          <Text style={styles.oledMeta}>
            {TIME_SIGS.find((t) => t.beats === beatsPerBar)?.id ?? '4/4'}
          </Text>
        </View>

        <View style={styles.metroCenter}>
          <Text style={styles.bpmBig}>{bpm}</Text>
          <Text style={styles.bpmUnit}>BPM</Text>
        </View>

        <View style={styles.beatLeds}>
          {Array.from({ length: beatsPerBar }).map((_, i) => {
            const lit = running && currentBeat === i;
            return (
              <View
                key={i}
                style={[
                  styles.beatLed,
                  lit && {
                    backgroundColor: i === 0 ? COLORS.signal : COLORS.volt,
                    borderColor: i === 0 ? COLORS.signal : COLORS.volt,
                  },
                ]}
              >
                <Text style={[styles.beatLedText, lit && { color: COLORS.ink }]}>{i + 1}</Text>
              </View>
            );
          })}
        </View>

        <View style={styles.bpmBtnRow}>
          {[-10, -1, +1, +10].map((d) => (
            <Pressable
              key={d}
              onPress={() => setBpm((b) => Math.max(40, Math.min(220, b + d)))}
              style={styles.bpmStepBtn}
            >
              <Text style={styles.bpmStepText}>{d > 0 ? `+${d}` : d}</Text>
            </Pressable>
          ))}
        </View>

        <View style={{ flexDirection: 'row', gap: 6, marginTop: 10 }}>
          {TIME_SIGS.map((t) => (
            <Pressable
              key={t.id}
              onPress={() => setBeatsPerBar(t.beats)}
              style={[
                styles.sigBtn,
                beatsPerBar === t.beats && { backgroundColor: COLORS.volt, borderColor: COLORS.volt },
              ]}
            >
              <Text style={[styles.sigText, beatsPerBar === t.beats && { color: COLORS.ink }]}>
                {t.id}
              </Text>
            </Pressable>
          ))}
        </View>

        <View style={{ flexDirection: 'row', gap: 8, marginTop: 12 }}>
          <HardwarePress
            shadowOffset={2}
            shadowColor="#000"
            style={{ flex: 2 }}
            onPress={() => setRunning((r) => !r)}
            innerStyle={[
              styles.metroAction,
              { backgroundColor: running ? COLORS.volt : COLORS.signal },
            ]}
          >
            <Ionicons name={running ? 'stop' : 'play'} size={16} color={running ? COLORS.ink : COLORS.white} />
            <Text style={[styles.metroActionText, { color: running ? COLORS.ink : COLORS.white }]}>
              {running ? 'DỪNG' : 'BẮT ĐẦU'}
            </Text>
          </HardwarePress>
          <HardwarePress
            shadowOffset={2}
            shadowColor="#000"
            style={{ flex: 1 }}
            onPress={handleTapTempo}
            innerStyle={[styles.metroAction, { backgroundColor: COLORS.surface }]}
          >
            <Text style={styles.metroActionText}>TAP</Text>
          </HardwarePress>
        </View>
      </PlateCard>

      {/* Chord Dictionary */}
      <PlateCard style={{ marginTop: 14 }}>
        <View style={styles.rowBetween}>
          <TapeLabel text="TRA CỨU THẾ BẤM" tone="cobalt" />
          <Text style={styles.metaSmall}>{voicing.nameVi}</Text>
        </View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 5, marginTop: 10 }}>
          {NOTE_NAMES_SHARP.map((r) => (
            <Pressable
              key={r}
              onPress={() => setDictRoot(r)}
              style={[styles.dictChip, dictRoot === r && styles.dictChipActive]}
            >
              <Text style={[styles.dictChipText, dictRoot === r && { color: COLORS.volt }]}>{r}</Text>
            </Pressable>
          ))}
        </ScrollView>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 5, marginTop: 6 }}>
          {CHORD_QUALITIES.map((q) => (
            <Pressable
              key={q.label}
              onPress={() => setDictQuality(q.suffix)}
              style={[styles.dictChip, dictQuality === q.suffix && styles.dictChipCobalt]}
            >
              <Text style={[styles.dictChipText, dictQuality === q.suffix && { color: COLORS.white }]}>
                {q.label}
              </Text>
            </Pressable>
          ))}
        </ScrollView>

        <View style={{ flexDirection: 'row', justifyContent: 'space-around', marginVertical: 12 }}>
          <ChordDiagram voicing={voicing} instrument="guitar" width={132} />
          <ChordDiagram voicing={voicing} instrument="ukulele" width={118} />
        </View>

        <View style={{ flexDirection: 'row', gap: 8 }}>
          <HardwarePress
            shadowOffset={2}
            style={{ flex: 1 }}
            onPress={() => ToneDSP.playChord(getChordMidis(dictSymbol, 'guitar'), 'guitar', 34, 1.5, 0.85)}
            innerStyle={[styles.strumBtn, { backgroundColor: COLORS.signal }]}
          >
            <Text style={[styles.strumText, { color: COLORS.white }]}>QUẠT GUITAR</Text>
          </HardwarePress>
          <HardwarePress
            shadowOffset={2}
            style={{ flex: 1 }}
            onPress={() => ToneDSP.playChord(getChordMidis(dictSymbol, 'ukulele'), 'ukulele', 30, 1.4, 0.85)}
            innerStyle={[styles.strumBtn, { backgroundColor: COLORS.cobalt }]}
          >
            <Text style={[styles.strumText, { color: COLORS.white }]}>QUẠT UKU</Text>
          </HardwarePress>
        </View>
      </PlateCard>

      {/* Audio DSP Diagnostics & Settings */}
      <PlateCard style={{ marginTop: 14 }}>
        <View style={styles.rowBetween}>
          <TapeLabel text="AUDIO ENGINE & CÀI ĐẶT" tone="ink" />
          <TapeLabel text={ToneDSP.isNativeAvailable ? 'NATIVE' : 'FALLBACK'} tone={ToneDSP.isNativeAvailable ? 'volt' : 'paper'} />
        </View>
        <Text style={styles.diagLine}>ENGINE: {ToneDSP.engineLabel}</Text>

        <View style={styles.settingRow}>
          <Text style={styles.settingLabel}>Chuẩn cao độ A4 ({settings.a4Hz} Hz)</Text>
          <View style={{ flexDirection: 'row', gap: 5 }}>
            {[432, 440, 442].map((hz) => (
              <Pressable
                key={hz}
                onPress={() => onUpdateSettings({ ...settings, a4Hz: hz })}
                style={[styles.miniOpt, settings.a4Hz === hz && { backgroundColor: COLORS.ink }]}
              >
                <Text style={[styles.miniOptText, settings.a4Hz === hz && { color: COLORS.volt }]}>{hz}</Text>
              </Pressable>
            ))}
          </View>
        </View>

        <View style={styles.settingRow}>
          <Text style={styles.settingLabel}>Ngưỡng lọc ồn (Noise Gate)</Text>
          <View style={{ flexDirection: 'row', gap: 5 }}>
            {[
              { label: 'NHẠY', val: 0.008 },
              { label: 'VỪA', val: 0.015 },
              { label: 'LỌC', val: 0.032 },
            ].map((g) => (
              <Pressable
                key={g.label}
                onPress={() => onUpdateSettings({ ...settings, noiseGateRms: g.val })}
                style={[
                  styles.miniOpt,
                  Math.abs(settings.noiseGateRms - g.val) < 0.003 && { backgroundColor: COLORS.ink },
                ]}
              >
                <Text
                  style={[
                    styles.miniOptText,
                    Math.abs(settings.noiseGateRms - g.val) < 0.003 && { color: COLORS.volt },
                  ]}
                >
                  {g.label}
                </Text>
              </Pressable>
            ))}
          </View>
        </View>

        <View style={styles.settingRow}>
          <Text style={styles.settingLabel}>Tên nốt Đô / Rê / Mi (Solfege)</Text>
          <Switch
            value={settings.useSolfege}
            onValueChange={(v) => onUpdateSettings({ ...settings, useSolfege: v })}
            trackColor={{ true: COLORS.ink, false: '#C7C5B8' }}
            thumbColor={settings.useSolfege ? COLORS.volt : COLORS.surface}
          />
        </View>

        <View style={styles.settingRow}>
          <Text style={styles.settingLabel}>Hiện dãy cao độ chạy trên Tuner</Text>
          <Switch
            value={settings.showPitchTrace}
            onValueChange={(v) => onUpdateSettings({ ...settings, showPitchTrace: v })}
            trackColor={{ true: COLORS.ink, false: '#C7C5B8' }}
            thumbColor={settings.showPitchTrace ? COLORS.volt : COLORS.surface}
          />
        </View>
      </PlateCard>

      {/* Phase 2 & 3 Roadmap */}
      <PlateCard style={{ marginTop: 14, backgroundColor: COLORS.surfaceAlt }}>
        <TapeLabel text="LỘ TRÌNH TIẾP THEO (PHASE 2 & 3)" tone="signal" />
        <View style={styles.roadmapItem}>
          <Text style={styles.roadmapTag}>PHASE 2</Text>
          <Text style={styles.roadmapTitle}>Karaoke Pitch Ribbon (Hát đúng tone)</Text>
          <Text style={styles.roadmapDesc}>
            Nhập file MP3/M4A karaoke → tự dò Key/hợp âm & hiện dãy cao độ đang chạy song song để báo cao/thấp theo cents. Hỗ trợ nạp kèm file vocal guide hoặc MIDI.
          </Text>
        </View>
        <View style={[styles.roadmapItem, { borderTopWidth: 1, borderTopColor: '#C5C2B4', paddingTop: 10 }]}>
          <Text style={styles.roadmapTag}>PHASE 3</Text>
          <Text style={styles.roadmapTitle}>Vừa đàn vừa hát Realtime</Text>
          <Text style={styles.roadmapDesc}>
            Mở rộng Chroma 12 nốt đã có sẵn trong Swift ToneDSP thành nhận diện hợp âm đang đàn + bám đường giọng hát song song để chấm khớp tone.
          </Text>
        </View>
      </PlateCard>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scroll: { padding: 16, paddingBottom: 28 },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  oledMeta: { fontFamily: FONTS.monoBold, fontSize: 10, color: COLORS.darkMuted },
  metroCenter: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'center', gap: 6, paddingVertical: 8 },
  bpmBig: { fontFamily: FONTS.displayBlack, fontSize: 56, color: COLORS.volt, lineHeight: 60 },
  bpmUnit: { fontFamily: FONTS.monoBold, fontSize: 14, color: COLORS.darkMuted },
  beatLeds: { flexDirection: 'row', gap: 8, marginBottom: 12 },
  beatLed: {
    flex: 1,
    height: 30,
    borderRadius: 2,
    borderWidth: 1.5,
    borderColor: '#3D3D37',
    backgroundColor: '#1E1E1B',
    alignItems: 'center',
    justifyContent: 'center',
  },
  beatLedText: { fontFamily: FONTS.monoBold, fontSize: 11, color: COLORS.darkMuted },
  bpmBtnRow: { flexDirection: 'row', gap: 6 },
  bpmStepBtn: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 8,
    borderWidth: 1,
    borderColor: '#4A4A42',
    borderRadius: 2,
    backgroundColor: '#22221F',
  },
  bpmStepText: { fontFamily: FONTS.monoBold, fontSize: 11, color: COLORS.bg },
  sigBtn: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 6,
    borderWidth: 1,
    borderColor: '#4A4A42',
    borderRadius: 2,
  },
  sigText: { fontFamily: FONTS.monoBold, fontSize: 10, color: COLORS.darkMuted },
  metroAction: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingVertical: 11 },
  metroActionText: { fontFamily: FONTS.monoBold, fontSize: 11.5, letterSpacing: 0.8, color: COLORS.ink },
  metaSmall: { fontFamily: FONTS.monoBold, fontSize: 10, color: COLORS.inkMuted },
  dictChip: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderWidth: 1.5,
    borderColor: COLORS.ink,
    borderRadius: 2,
    backgroundColor: COLORS.surfaceAlt,
  },
  dictChipActive: { backgroundColor: COLORS.ink },
  dictChipCobalt: { backgroundColor: COLORS.cobalt },
  dictChipText: { fontFamily: FONTS.monoBold, fontSize: 10.5, color: COLORS.ink },
  strumBtn: { paddingVertical: 10, alignItems: 'center' },
  strumText: { fontFamily: FONTS.monoBold, fontSize: 10, letterSpacing: 0.6 },
  diagLine: {
    fontFamily: FONTS.monoBold,
    fontSize: 10,
    color: COLORS.cobalt,
    marginTop: 8,
    marginBottom: 8,
  },
  settingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    paddingVertical: 9,
    borderTopWidth: 1,
    borderTopColor: '#DCD9CE',
  },
  settingLabel: { fontFamily: FONTS.semi, fontSize: 12, color: COLORS.ink, flex: 1 },
  miniOpt: {
    paddingHorizontal: 8,
    paddingVertical: 5,
    borderWidth: 1.2,
    borderColor: COLORS.ink,
    borderRadius: 2,
    backgroundColor: COLORS.surfaceAlt,
  },
  miniOptText: { fontFamily: FONTS.monoBold, fontSize: 9.5, color: COLORS.ink },
  roadmapItem: { marginTop: 10 },
  roadmapTag: { fontFamily: FONTS.monoBold, fontSize: 9, color: COLORS.cobalt, letterSpacing: 0.8 },
  roadmapTitle: { fontFamily: FONTS.bold, fontSize: 13.5, color: COLORS.ink, marginTop: 2 },
  roadmapDesc: { fontFamily: FONTS.regular, fontSize: 11.5, color: COLORS.inkMuted, lineHeight: 17, marginTop: 2 },
});
