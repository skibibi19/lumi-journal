import React, { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { BORDER, COLORS, FONTS } from '../theme';
import {
  KALIMBA_TINES,
  formatNoteName,
  isBlackKey,
} from '../lib/musicTheory';
import { triggerHaptic } from './HardwareUI';

const WHITE_KEYS_2OCT = [
  60, 62, 64, 65, 67, 69, 71, // C4..B4
  72, 74, 76, 77, 79, 81, 83, // C5..B5
];

// Map white key index to black key MIDI directly above it (if exists)
const BLACK_AFTER_MIDI = new Set([60, 62, 65, 67, 69, 72, 74, 77, 79, 81]);

export function PianoKeyboard({
  onPlayMidi,
  scalePcs = [],
  targetMidi,
  detectedMidi,
  useSolfege = false,
  compact = false,
  startMidi = 60,
  octaves = 1,
}: {
  onPlayMidi: (midi: number) => void;
  scalePcs?: number[];
  targetMidi?: number | null;
  detectedMidi?: number | null;
  useSolfege?: boolean;
  compact?: boolean;
  startMidi?: number;
  octaves?: 1 | 2;
}) {
  const [pressedMidi, setPressedMidi] = useState<number | null>(null);

  const whiteMidis = WHITE_KEYS_2OCT.slice(0, octaves === 1 ? 8 : 14).map((m) => m + (startMidi - 60));
  const whiteW = octaves === 1 ? 41 : 36;
  const whiteH = compact ? 104 : 132;
  const blackW = whiteW * 0.62;
  const blackH = whiteH * 0.6;
  const totalW = whiteMidis.length * whiteW;

  const fire = (midi: number) => {
    setPressedMidi(midi);
    triggerHaptic('light');
    onPlayMidi(midi);
    setTimeout(() => setPressedMidi((prev) => (prev === midi ? null : prev)), 220);
  };

  const inner = (
    <View style={{ width: totalW, height: whiteH, position: 'relative' }}>
      {/* White keys */}
      <View style={{ flexDirection: 'row', height: whiteH }}>
        {whiteMidis.map((midi) => {
          const pc = ((midi % 12) + 12) % 12;
          const inScale = scalePcs.includes(pc);
          const isTarget = targetMidi !== null && targetMidi !== undefined && Math.round(targetMidi) === midi;
          const isDetected = detectedMidi !== null && detectedMidi !== undefined && Math.round(detectedMidi) === midi;
          const isPressed = pressedMidi === midi;

          return (
            <Pressable
              key={midi}
              onPressIn={() => fire(midi)}
              style={[
                styles.whiteKey,
                {
                  width: whiteW,
                  height: whiteH,
                  backgroundColor: isPressed || isDetected
                    ? COLORS.volt
                    : isTarget
                    ? '#FFE1D3'
                    : COLORS.white,
                  borderColor: isTarget ? COLORS.signal : COLORS.ink,
                },
              ]}
            >
              {inScale && (
                <View
                  style={[
                    styles.scaleDot,
                    { backgroundColor: isTarget ? COLORS.signal : COLORS.cobalt },
                  ]}
                />
              )}
              <Text
                style={[
                  styles.whiteKeyLabel,
                  isTarget && { color: COLORS.signal },
                ]}
              >
                {formatNoteName(midi, useSolfege)}
              </Text>
            </Pressable>
          );
        })}
      </View>

      {/* Black keys */}
      {whiteMidis.map((midi, idx) => {
        const blackMidi = midi + 1;
        if (!BLACK_AFTER_MIDI.has(midi - (startMidi - 60)) || !isBlackKey(blackMidi)) return null;
        if (idx === whiteMidis.length - 1) return null;
        const pc = ((blackMidi % 12) + 12) % 12;
        const inScale = scalePcs.includes(pc);
        const isTarget = targetMidi !== null && targetMidi !== undefined && Math.round(targetMidi) === blackMidi;
        const isDetected = detectedMidi !== null && detectedMidi !== undefined && Math.round(detectedMidi) === blackMidi;
        const isPressed = pressedMidi === blackMidi;

        return (
          <Pressable
            key={blackMidi}
            onPressIn={() => fire(blackMidi)}
            style={[
              styles.blackKey,
              {
                width: blackW,
                height: blackH,
                left: (idx + 1) * whiteW - blackW / 2,
                backgroundColor: isPressed || isDetected
                  ? COLORS.volt
                  : isTarget
                  ? COLORS.signal
                  : COLORS.ink,
              },
            ]}
          >
            {inScale && (
              <View
                style={[
                  styles.scaleDot,
                  { backgroundColor: isPressed || isDetected ? COLORS.ink : COLORS.volt },
                ]}
              />
            )}
          </Pressable>
        );
      })}
    </View>
  );

  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={{ paddingVertical: 4, paddingHorizontal: 2 }}
    >
      {inner}
    </ScrollView>
  );
}

export function FretboardPad({
  instrument,
  onPlayMidi,
  scalePcs = [],
  targetMidi,
  detectedMidi,
  useSolfege = false,
}: {
  instrument: 'guitar' | 'ukulele';
  onPlayMidi: (midi: number) => void;
  scalePcs?: number[];
  targetMidi?: number | null;
  detectedMidi?: number | null;
  useSolfege?: boolean;
}) {
  const [pressedKey, setPressedKey] = useState<string | null>(null);
  // Display top-to-bottom from highest pitch string (treble) to lowest (bass) like TAB!
  const strings =
    instrument === 'guitar'
      ? [
          { name: 'e', midi: 64 },
          { name: 'B', midi: 59 },
          { name: 'G', midi: 55 },
          { name: 'D', midi: 50 },
          { name: 'A', midi: 45 },
          { name: 'E', midi: 40 },
        ]
      : [
          { name: 'A', midi: 69 },
          { name: 'E', midi: 64 },
          { name: 'C', midi: 60 },
          { name: 'G', midi: 67 },
        ];

  const frets = [0, 1, 2, 3, 4, 5];

  return (
    <View style={styles.fretWrap}>
      {/* Fret header */}
      <View style={styles.fretRow}>
        <View style={{ width: 26 }} />
        {frets.map((f) => (
          <View key={f} style={styles.fretHeaderCell}>
            <Text style={styles.fretHeaderText}>{f === 0 ? 'OPEN' : `F${f}`}</Text>
          </View>
        ))}
      </View>

      {strings.map((str, sIdx) => (
        <View key={`${str.name}-${sIdx}`} style={styles.fretRow}>
          <View style={styles.stringBadge}>
            <Text style={styles.stringBadgeText}>{str.name}</Text>
          </View>
          {frets.map((fret) => {
            const midi = str.midi + fret;
            const pc = ((midi % 12) + 12) % 12;
            const inScale = scalePcs.includes(pc);
            const isTarget = targetMidi !== null && targetMidi !== undefined && Math.round(targetMidi) === midi;
            const isDetected = detectedMidi !== null && detectedMidi !== undefined && Math.round(detectedMidi) === midi;
            const id = `${sIdx}-${fret}`;
            const active = pressedKey === id || isDetected;

            return (
              <Pressable
                key={id}
                onPressIn={() => {
                  setPressedKey(id);
                  triggerHaptic('light');
                  onPlayMidi(midi);
                  setTimeout(() => setPressedKey((p) => (p === id ? null : p)), 220);
                }}
                style={[
                  styles.fretCell,
                  fret === 0 && styles.nutCell,
                ]}
              >
                {/* String wire */}
                <View
                  style={{
                    position: 'absolute',
                    left: 0,
                    right: 0,
                    height: instrument === 'guitar' ? 1 + sIdx * 0.35 : 1.5,
                    backgroundColor: '#9C988A',
                  }}
                />
                {/* Note chip */}
                <View
                  style={[
                    styles.fretDot,
                    active
                      ? { backgroundColor: COLORS.volt, borderColor: COLORS.ink, transform: [{ scale: 1.08 }] }
                      : isTarget
                      ? { backgroundColor: COLORS.signal, borderColor: COLORS.ink }
                      : inScale
                      ? { backgroundColor: COLORS.cobalt, borderColor: COLORS.ink }
                      : { backgroundColor: COLORS.surface, borderColor: '#B8B4A7' },
                  ]}
                >
                  <Text
                    style={[
                      styles.fretDotText,
                      {
                        color: active
                          ? COLORS.ink
                          : isTarget || inScale
                          ? COLORS.white
                          : COLORS.inkMuted,
                      },
                    ]}
                  >
                    {formatNoteName(midi, useSolfege)}
                  </Text>
                </View>
              </Pressable>
            );
          })}
        </View>
      ))}
    </View>
  );
}

export function KalimbaPad({
  onPlayMidi,
  scalePcs = [],
  targetMidi,
  detectedMidi,
  useSolfege = false,
}: {
  onPlayMidi: (midi: number) => void;
  scalePcs?: number[];
  targetMidi?: number | null;
  detectedMidi?: number | null;
  useSolfege?: boolean;
}) {
  const [pressedMidi, setPressedMidi] = useState<number | null>(null);

  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={{ paddingVertical: 6, paddingHorizontal: 4, gap: 4, alignItems: 'flex-start' }}
    >
      {KALIMBA_TINES.map((tine) => {
        const distFromCenter = Math.abs(tine.index - 8);
        const h = Math.max(76, 138 - distFromCenter * 7.5);
        const pc = ((tine.midi % 12) + 12) % 12;
        const inScale = scalePcs.includes(pc);
        const isTarget = targetMidi !== null && targetMidi !== undefined && Math.round(targetMidi) === tine.midi;
        const isDetected = detectedMidi !== null && detectedMidi !== undefined && Math.round(detectedMidi) === tine.midi;
        const active = pressedMidi === tine.midi || isDetected;

        return (
          <Pressable
            key={tine.index}
            onPressIn={() => {
              setPressedMidi(tine.midi);
              triggerHaptic('light');
              onPlayMidi(tine.midi);
              setTimeout(() => setPressedMidi((p) => (p === tine.midi ? null : p)), 220);
            }}
            style={[
              styles.tine,
              {
                height: h,
                backgroundColor: active
                  ? COLORS.volt
                  : isTarget
                  ? COLORS.signal
                  : inScale
                  ? '#DDE5FF'
                  : '#D7D5CB',
                borderColor: COLORS.ink,
              },
            ]}
          >
            <Text style={[styles.tineDegree, isTarget && { color: COLORS.white }]}>
              {tine.degree}
            </Text>
            <Text style={[styles.tineNote, isTarget && { color: COLORS.white }]}>
              {useSolfege ? formatNoteName(tine.midi, true) : tine.label.replace(/\d/, '')}
            </Text>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  whiteKey: {
    borderWidth: BORDER.width,
    borderBottomLeftRadius: 3,
    borderBottomRightRadius: 3,
    justifyContent: 'flex-end',
    alignItems: 'center',
    paddingBottom: 7,
    gap: 4,
  },
  whiteKeyLabel: {
    fontFamily: FONTS.monoBold,
    fontSize: 9.5,
    color: COLORS.inkMuted,
  },
  blackKey: {
    position: 'absolute',
    top: 0,
    borderWidth: 1.5,
    borderColor: COLORS.ink,
    borderBottomLeftRadius: 2,
    borderBottomRightRadius: 2,
    justifyContent: 'flex-end',
    alignItems: 'center',
    paddingBottom: 8,
    zIndex: 10,
  },
  scaleDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  fretWrap: {
    backgroundColor: COLORS.surfaceAlt,
    borderWidth: BORDER.width,
    borderColor: COLORS.ink,
    borderRadius: BORDER.radiusTight,
    paddingVertical: 8,
    paddingHorizontal: 6,
    gap: 6,
  },
  fretRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  fretHeaderCell: {
    flex: 1,
    alignItems: 'center',
  },
  fretHeaderText: {
    fontFamily: FONTS.monoBold,
    fontSize: 8.5,
    color: COLORS.inkMuted,
    letterSpacing: 0.5,
  },
  stringBadge: {
    width: 26,
    height: 26,
    backgroundColor: COLORS.ink,
    borderRadius: 2,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 4,
  },
  stringBadgeText: {
    fontFamily: FONTS.monoBold,
    fontSize: 10,
    color: COLORS.volt,
  },
  fretCell: {
    flex: 1,
    height: 30,
    alignItems: 'center',
    justifyContent: 'center',
    borderRightWidth: 1.5,
    borderRightColor: '#7A776C',
    position: 'relative',
  },
  nutCell: {
    borderRightWidth: 3.5,
    borderRightColor: COLORS.ink,
  },
  fretDot: {
    minWidth: 26,
    height: 22,
    borderRadius: 2,
    borderWidth: 1.2,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 3,
  },
  fretDotText: {
    fontFamily: FONTS.monoBold,
    fontSize: 9,
  },
  tine: {
    width: 28,
    borderWidth: BORDER.width,
    borderBottomLeftRadius: 12,
    borderBottomRightRadius: 12,
    justifyContent: 'flex-end',
    alignItems: 'center',
    paddingBottom: 9,
    gap: 3,
  },
  tineDegree: {
    fontFamily: FONTS.mono,
    fontSize: 8.5,
    color: COLORS.inkMuted,
  },
  tineNote: {
    fontFamily: FONTS.monoBold,
    fontSize: 9.5,
    color: COLORS.ink,
  },
});
