import React from 'react';
import Svg, { Ellipse, Line, Rect, Text as SvgText } from 'react-native-svg';
import { COLORS } from '../theme';
import { midiToTrebleStep } from '../lib/musicTheory';

/**
 * Clean Swiss-grid treble-clef musical staff rendering one or more MIDI notes.
 */
export function StaffSvg({
  midis,
  highlightMidi,
  width = 320,
  height = 104,
  dark = false,
}: {
  midis: number[];
  highlightMidi?: number | null;
  width?: number;
  height?: number;
  dark?: boolean;
}) {
  const lineGap = 11;
  const bottomLineY = 66; // E4 line (step 0)
  const stroke = dark ? '#55554D' : '#8A877B';
  const noteColor = dark ? COLORS.volt : COLORS.ink;
  const activeColor = COLORS.signal;

  // Step 0 = E4, step 2 = G4, step 4 = B4, step 6 = D5, step 8 = F5
  const staffLines = [0, 2, 4, 6, 8];

  const startX = 62;
  const availW = Math.max(80, width - startX - 24);
  const count = Math.max(1, midis.length);

  return (
    <Svg width={width} height={height}>
      <Rect
        x={0}
        y={0}
        width={width}
        height={height}
        fill={dark ? '#1B1B19' : COLORS.surfaceAlt}
        stroke={COLORS.ink}
        strokeWidth={1.5}
        rx={2}
      />

      {/* Five staff lines */}
      {staffLines.map((step) => {
        const y = bottomLineY - (step / 2) * lineGap;
        return (
          <Line
            key={step}
            x1={14}
            y1={y}
            x2={width - 14}
            y2={y}
            stroke={stroke}
            strokeWidth={1}
          />
        );
      })}

      {/* Treble clef glyph */}
      <SvgText
        x={22}
        y={bottomLineY - 2}
        fontSize={48}
        fill={dark ? COLORS.bg : COLORS.ink}
        fontWeight="400"
      >
        𝄞
      </SvgText>

      {/* Notes */}
      {midis.map((midi, i) => {
        const { step, accidental } = midiToTrebleStep(midi);
        const clampedStep = Math.max(-6, Math.min(12, step));
        const y = bottomLineY - (clampedStep / 2) * lineGap;
        const x =
          count === 1
            ? startX + availW / 2
            : startX + 16 + ((availW - 32) * i) / (count - 1);
        const isHit = highlightMidi !== null && highlightMidi !== undefined && Math.round(highlightMidi) === Math.round(midi);
        const fill = isHit ? activeColor : noteColor;

        // Compute ledger lines for notes below E4 (C4 = -2, A3 = -4) or above F5 (A5 = 10)
        const ledgers: number[] = [];
        for (let s = -2; s >= clampedStep; s -= 2) ledgers.push(s);
        for (let s = 10; s <= clampedStep; s += 2) ledgers.push(s);

        return (
          <React.Fragment key={`${midi}-${i}`}>
            {ledgers.map((ls) => {
              const ly = bottomLineY - (ls / 2) * lineGap;
              return (
                <Line
                  key={`l-${ls}`}
                  x1={x - 11}
                  y1={ly}
                  x2={x + 11}
                  y2={ly}
                  stroke={dark ? COLORS.bg : COLORS.ink}
                  strokeWidth={1.2}
                />
              );
            })}
            {accidental && (
              <SvgText
                x={x - 14}
                y={y + 4}
                fontSize={12}
                fontWeight="700"
                fill={fill}
              >
                #
              </SvgText>
            )}
            <Ellipse
              cx={x}
              cy={y}
              rx={7}
              ry={5}
              fill={fill}
              transform={`rotate(-18 ${x} ${y})`}
            />
            {/* Stem direction */}
            {clampedStep < 4 ? (
              <Line x1={x + 6} y1={y} x2={x + 6} y2={y - 26} stroke={fill} strokeWidth={1.6} />
            ) : (
              <Line x1={x - 6} y1={y} x2={x - 6} y2={y + 26} stroke={fill} strokeWidth={1.6} />
            )}
          </React.Fragment>
        );
      })}
    </Svg>
  );
}
