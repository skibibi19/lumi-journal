import React from 'react';
import { Text, View } from 'react-native';
import Svg, { Circle, Line, Rect, Text as SvgText } from 'react-native-svg';
import { COLORS, FONTS } from '../theme';
import type { ChordVoicing } from '../types';

export function ChordDiagram({
  voicing,
  instrument,
  width = 132,
}: {
  voicing: ChordVoicing;
  instrument: 'guitar' | 'ukulele';
  width?: number;
}) {
  const frets = instrument === 'guitar' ? voicing.guitarFrets : voicing.ukuleleFrets;
  const baseFret = instrument === 'guitar' ? voicing.guitarBaseFret : voicing.ukuleleBaseFret;
  const stringNames = instrument === 'guitar' ? ['E', 'A', 'D', 'G', 'B', 'e'] : ['G', 'C', 'E', 'A'];
  const stringCount = frets.length;
  const numFrets = 4;

  const height = width * 1.15;
  const padX = 24;
  const padTop = 28;
  const padBottom = 22;
  const gridW = width - padX * 2;
  const gridH = height - padTop - padBottom;
  const sx = gridW / (stringCount - 1);
  const sy = gridH / numFrets;

  return (
    <View style={{ alignItems: 'center' }}>
      <Svg width={width} height={height}>
        {/* Nut or base fret indicator */}
        {baseFret === 1 ? (
          <Rect x={padX - 1} y={padTop - 4} width={gridW + 2} height={4.5} fill={COLORS.ink} />
        ) : (
          <SvgText
            x={padX - 12}
            y={padTop + sy * 0.65}
            fontSize={10}
            fontWeight="700"
            fill={COLORS.signal}
            textAnchor="middle"
          >
            {baseFret}fr
          </SvgText>
        )}

        {/* Horizontal fret lines */}
        {Array.from({ length: numFrets + 1 }).map((_, f) => (
          <Line
            key={`f-${f}`}
            x1={padX}
            y1={padTop + f * sy}
            x2={padX + gridW}
            y2={padTop + f * sy}
            stroke={COLORS.ink}
            strokeWidth={f === 0 ? 1.5 : 1}
          />
        ))}

        {/* Vertical string lines */}
        {Array.from({ length: stringCount }).map((_, s) => (
          <Line
            key={`s-${s}`}
            x1={padX + s * sx}
            y1={padTop}
            x2={padX + s * sx}
            y2={padTop + gridH}
            stroke={COLORS.ink}
            strokeWidth={instrument === 'guitar' && s < 2 ? 1.8 : 1.1}
          />
        ))}

        {/* Open/Mute markers + finger dots */}
        {frets.map((fret, s) => {
          const cx = padX + s * sx;
          if (fret === null) {
            return (
              <SvgText
                key={`m-${s}`}
                x={cx}
                y={padTop - 10}
                fontSize={10}
                fontWeight="700"
                fill={COLORS.signal}
                textAnchor="middle"
              >
                ×
              </SvgText>
            );
          }
          if (fret === 0) {
            return (
              <Circle
                key={`o-${s}`}
                cx={cx}
                cy={padTop - 13}
                r={3.8}
                stroke={COLORS.ink}
                strokeWidth={1.5}
                fill={COLORS.surface}
              />
            );
          }
          const rel = fret - baseFret + 1;
          if (rel < 1 || rel > numFrets) return null;
          const cy = padTop + (rel - 0.5) * sy;
          return (
            <Circle
              key={`d-${s}`}
              cx={cx}
              cy={cy}
              r={instrument === 'guitar' ? 5.6 : 6.5}
              fill={COLORS.ink}
              stroke={COLORS.volt}
              strokeWidth={1.2}
            />
          );
        })}

        {/* String names */}
        {stringNames.map((name, s) => (
          <SvgText
            key={`n-${s}`}
            x={padX + s * sx}
            y={height - 6}
            fontSize={9}
            fontWeight="700"
            fill={COLORS.inkMuted}
            textAnchor="middle"
          >
            {name}
          </SvgText>
        ))}
      </Svg>
      <Text
        style={{
          fontFamily: FONTS.monoBold,
          fontSize: 9,
          color: COLORS.inkMuted,
          letterSpacing: 0.8,
          marginTop: -2,
        }}
      >
        {instrument === 'guitar' ? 'GUITAR 6 DÂY' : 'UKULELE 4 DÂY'}
      </Text>
    </View>
  );
}
