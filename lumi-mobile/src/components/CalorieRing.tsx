import React, { useEffect, useRef } from 'react';
import { Animated, Easing, StyleSheet, Text, View } from 'react-native';
import { COLORS, DISPLAY, MONO, useTheme } from '../theme';

interface CalorieRingProps {
  eaten: number;
  goal: number;
  baseGoal?: number;
  burned?: number;
  size?: number;
  strokeWidth?: number;
}

const SEGMENTS = 20;

/**
 * ANTI-ALGORITHM REPLACEMENT FOR THE CLICHÉ CIRCULAR RING:
 * An anodized dark OLED 20-segment LED VU-Meter (Teenage Engineering × Nothing OS).
 * Now supports Workout Burn-Adjusted targets: BASE + BURN = CAP.
 */
export const CalorieRing: React.FC<CalorieRingProps> = ({
  eaten,
  goal,
  baseGoal,
  burned = 0,
}) => {
  const { theme } = useTheme();
  const tc = theme.colors;
  const safeGoal = Math.max(1, goal);
  const ratio = Math.min(1, eaten / safeGoal);
  const pct = Math.round((eaten / safeGoal) * 100);
  const over = eaten > safeGoal;
  const remaining = safeGoal - eaten;
  const litCount = Math.round(ratio * SEGMENTS);

  const animVal = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    animVal.setValue(0);
    Animated.timing(animVal, {
      toValue: litCount,
      duration: 680,
      easing: Easing.bezier(0.22, 1, 0.36, 1),
      useNativeDriver: false,
    }).start();
  }, [litCount, animVal]);

  return (
    <View
      style={[
        styles.oled,
        {
          backgroundColor: tc.darkPlate,
          borderColor: tc.line,
          borderRadius: Math.min(theme.radius, 16),
        },
      ]}
    >
      <View style={styles.topRail}>
        <Text style={styles.code}>SYS.CAL // METER</Text>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          {burned > 0 && (
            <View style={[styles.burnPill, { backgroundColor: tc.cobalt }]}>
              <Text style={styles.burnPillTxt}>+{burned.toLocaleString('vi-VN')} BURN</Text>
            </View>
          )}
          <View
            style={[
              styles.pctPill,
              { backgroundColor: over ? COLORS.crimson : tc.volt },
            ]}
          >
            <Text style={[styles.pctText, { color: over ? '#FFF' : tc.onVolt }]}>
              {pct}%
            </Text>
          </View>
        </View>
      </View>

      <View style={styles.readoutRow}>
        <View style={{ flex: 1 }}>
          <Text style={[styles.readoutLabel, { color: tc.volt }]}>
            {over ? 'EXCEEDED [WARN]' : 'REMAINING // KCAL'}
          </Text>
          <Text style={[styles.bigNum, over && { color: tc.signal }]}>
            {Math.abs(remaining).toLocaleString('vi-VN')}
          </Text>
        </View>

        <View style={styles.miniCol}>
          <Text style={styles.miniLabel}>IN</Text>
          <Text style={styles.miniVal}>{eaten.toLocaleString('vi-VN')}</Text>
          <View style={styles.miniDivider} />
          <Text style={styles.miniLabel}>{burned > 0 ? 'NEW CAP' : 'CAP'}</Text>
          <Text style={styles.miniVal}>{goal.toLocaleString('vi-VN')}</Text>
          {burned > 0 && baseGoal !== undefined && (
            <Text style={styles.baseHint}>
              {baseGoal.toLocaleString('vi-VN')} + {burned.toLocaleString('vi-VN')}
            </Text>
          )}
        </View>
      </View>

      <View style={styles.meterWrap}>
        {Array.from({ length: SEGMENTS }).map((_, i) => {
          const isActive = i < litCount;
          const isPeakZone = i >= 16;
          const ledColor = over
            ? COLORS.crimson
            : isPeakZone
              ? COLORS.signal
              : i >= 12
                ? '#FFB300'
                : COLORS.volt;
          return (
            <Animated.View
              key={i}
              style={[
                styles.segment,
                {
                  height: isPeakZone ? 26 : i % 5 === 4 ? 22 : 18,
                  backgroundColor: isActive ? ledColor : '#262623',
                  opacity: isActive
                    ? animVal.interpolate({
                        inputRange: [i - 0.5, i + 0.5],
                        outputRange: [0.15, 1],
                        extrapolate: 'clamp',
                      })
                    : 1,
                },
              ]}
            />
          );
        })}
      </View>

      <View style={styles.scaleRow}>
        <Text style={styles.scaleTxt}>0</Text>
        <Text style={styles.scaleTxt}>25%</Text>
        <Text style={styles.scaleTxt}>50%</Text>
        <Text style={styles.scaleTxt}>75%</Text>
        <Text style={styles.scaleTxt}>MAX</Text>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  oled: {
    backgroundColor: COLORS.darkPlate,
    borderRadius: 4,
    padding: 15,
    borderWidth: 1.5,
    borderColor: COLORS.ink,
    gap: 12,
  },
  topRail: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  code: {
    fontFamily: MONO,
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 1.1,
    color: '#8E8C84',
  },
  burnPill: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 2,
  },
  burnPillTxt: {
    fontFamily: MONO,
    fontSize: 9,
    fontWeight: '700',
    color: '#FFFFFF',
    fontVariant: ['tabular-nums'],
  },
  pctPill: {
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 2,
  },
  pctText: {
    fontFamily: MONO,
    fontSize: 10,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  readoutRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    gap: 10,
  },
  readoutLabel: {
    fontFamily: MONO,
    fontSize: 9.5,
    letterSpacing: 0.9,
    color: COLORS.volt,
    marginBottom: 2,
  },
  bigNum: {
    fontFamily: DISPLAY,
    fontSize: 52,
    fontWeight: '800',
    color: '#F7F6F0',
    lineHeight: 52,
    letterSpacing: -2.2,
    fontVariant: ['tabular-nums'],
  },
  miniCol: {
    alignItems: 'flex-end',
    borderLeftWidth: 1,
    borderLeftColor: '#2E2E2A',
    paddingLeft: 12,
    gap: 1,
  },
  miniLabel: {
    fontFamily: MONO,
    fontSize: 9,
    color: '#7D7B73',
    letterSpacing: 0.8,
  },
  miniVal: {
    fontFamily: MONO,
    fontSize: 14,
    fontWeight: '700',
    color: '#F7F6F0',
    fontVariant: ['tabular-nums'],
  },
  baseHint: {
    fontFamily: MONO,
    fontSize: 8.5,
    color: '#8E8C84',
    fontVariant: ['tabular-nums'],
  },
  miniDivider: { height: 6 },
  meterWrap: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    gap: 3,
    paddingTop: 2,
  },
  segment: { flex: 1, borderRadius: 1 },
  scaleRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: -6,
  },
  scaleTxt: {
    fontFamily: MONO,
    fontSize: 8.5,
    color: '#6A6860',
    letterSpacing: 0.6,
  },
});
