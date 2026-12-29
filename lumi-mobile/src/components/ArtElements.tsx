import React, { useEffect, useRef } from 'react';
import {
  Animated,
  Pressable,
  StyleSheet,
  Text,
  View,
  type PressableProps,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import Svg, { Circle, Defs, Pattern, Rect } from 'react-native-svg';
import { COLORS, MONO, useTheme } from '../theme';

/**
 * Theme-aware background canvas:
 * - Architectural dot-matrix grid for Field / Risograph / OLED themes
 * - Calm clean paper surface for Atelier Sage / Pure Minimal
 */
export const AmbientBackdrop: React.FC = () => {
  const { theme } = useTheme();
  return (
    <View style={[styles.backdrop, { backgroundColor: theme.colors.bg }]} pointerEvents="none">
      {theme.showDotGrid && (
        <Svg width="100%" height="100%">
          <Defs>
            <Pattern id="dotGrid" width="20" height="20" patternUnits="userSpaceOnUse">
              <Circle cx="1.5" cy="1.5" r="0.95" fill={theme.colors.dotColor} />
            </Pattern>
          </Defs>
          <Rect width="100%" height="100%" fill="url(#dotGrid)" />
        </Svg>
      )}
    </View>
  );
};

/** Bespoke Vault liquid-glass aperture dial emblem (matches app icon). */
export const LumiBrandMark: React.FC<{ size?: number }> = ({ size = 34 }) => (
  <View
    style={{
      width: size,
      height: size,
      backgroundColor: '#0E1014',
      borderRadius: Math.round(size * 0.28),
      alignItems: 'center',
      justifyContent: 'center',
      borderWidth: 1,
      borderColor: 'rgba(255,255,255,0.22)',
      overflow: 'hidden',
    }}
  >
    {/* Inner milled dial ring */}
    <View
      style={{
        width: size * 0.68,
        height: size * 0.68,
        borderRadius: 999,
        borderWidth: 1.5,
        borderColor: 'rgba(255,255,255,0.3)',
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      {/* Glowing optical iris core */}
      <View
        style={{
          width: size * 0.28,
          height: size * 0.28,
          borderRadius: 999,
          backgroundColor: '#FF4D00',
        }}
      />
    </View>
    {/* Razor-thin volt locked notch */}
    <View
      style={{
        width: 2,
        height: size * 0.18,
        backgroundColor: '#D4FF00',
        borderRadius: 1,
        position: 'absolute',
        top: size * 0.08,
      }}
    />
  </View>
);

/** Crisp blinking hardware LED status indicator (REC / LIVE / ONLINE). */
export const LiveLed: React.FC<{
  color?: string;
  size?: number;
  label?: string;
}> = ({ color = COLORS.signal, size = 8, label }) => {
  const opacity = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(opacity, {
          toValue: 1,
          duration: 520,
          useNativeDriver: true,
        }),
        Animated.timing(opacity, {
          toValue: 0.18,
          duration: 120,
          useNativeDriver: true,
        }),
        Animated.timing(opacity, {
          toValue: 0.18,
          duration: 380,
          useNativeDriver: true,
        }),
        Animated.timing(opacity, {
          toValue: 1,
          duration: 100,
          useNativeDriver: true,
        }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [opacity]);

  return (
    <View style={styles.ledWrap}>
      <Animated.View
        style={{
          width: size,
          height: size,
          borderRadius: size / 2,
          backgroundColor: color,
          opacity,
        }}
      />
      {label ? <Text style={[styles.ledText, { color }]}>{label}</Text> : null}
    </View>
  );
};

/** Inverted solid tape-label badge (Swiss print / DYMO labelmaker vibe). */
export const TapeLabel: React.FC<{
  text: string;
  bg?: string;
  color?: string;
  style?: StyleProp<ViewStyle>;
}> = ({ text, bg = COLORS.ink, color = COLORS.bg, style }) => (
  <View style={[styles.tape, { backgroundColor: bg }, style]}>
    <Text style={[styles.tapeText, { color }]}>{text}</Text>
  </View>
);

/**
 * Physical key-switch button with offset solid ink shadow.
 * Physically stamps down (+offset, +offset) when pressed.
 */
interface HardwareKeyProps extends PressableProps {
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  shadowOffset?: number;
  shadowColor?: string;
}

export const HardwareKey: React.FC<HardwareKeyProps> = ({
  children,
  style,
  shadowOffset = 3,
  shadowColor = COLORS.ink,
  onPressIn,
  onPressOut,
  ...rest
}) => {
  const press = useRef(new Animated.Value(0)).current;

  const handleIn: PressableProps['onPressIn'] = (e) => {
    Animated.spring(press, {
      toValue: 1,
      useNativeDriver: true,
      speed: 80,
      bounciness: 0,
    }).start();
    onPressIn?.(e);
  };

  const handleOut: PressableProps['onPressOut'] = (e) => {
    Animated.spring(press, {
      toValue: 0,
      useNativeDriver: true,
      speed: 55,
      bounciness: 4,
    }).start();
    onPressOut?.(e);
  };

  const translate = press.interpolate({
    inputRange: [0, 1],
    outputRange: [0, shadowOffset],
  });

  return (
    <View style={{ position: 'relative' }}>
      <View
        pointerEvents="none"
        style={[
          styles.keyShadow,
          {
            backgroundColor: shadowColor,
            top: shadowOffset,
            left: shadowOffset,
            right: -shadowOffset,
            bottom: -shadowOffset,
          },
        ]}
      />
      <Pressable onPressIn={handleIn} onPressOut={handleOut} {...rest}>
        <Animated.View
          style={[
            style,
            {
              transform: [{ translateX: translate }, { translateY: translate }],
            },
          ]}
        >
          {children}
        </Animated.View>
      </Pressable>
    </View>
  );
};

/** Decorative print registration corner marks. */
export const CrosshairMarks: React.FC<{ color?: string }> = ({
  color = COLORS.inkTertiary,
}) => (
  <>
    <Text style={[styles.cross, { top: 4, left: 6, color }]}>+</Text>
    <Text style={[styles.cross, { top: 4, right: 6, color }]}>+</Text>
  </>
);

/** Compact pulsing signal square for AI Terminal. */
export const BreathingOrb: React.FC<{ active?: boolean; size?: number }> = ({
  active = false,
  size = 36,
}) => {
  const pulse = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const dur = active ? 320 : 900;
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, { toValue: 1, duration: dur, useNativeDriver: true }),
        Animated.timing(pulse, { toValue: 0, duration: dur, useNativeDriver: true }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [active, pulse]);

  const bg = active ? COLORS.signal : COLORS.volt;

  return (
    <View
      style={{
        width: size,
        height: size,
        backgroundColor: COLORS.ink,
        borderWidth: 1.5,
        borderColor: COLORS.ink,
        borderRadius: 4,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <Animated.View
        style={{
          width: size * 0.48,
          height: size * 0.48,
          backgroundColor: bg,
          opacity: pulse.interpolate({ inputRange: [0, 1], outputRange: [0.35, 1] }),
          transform: [
            {
              scale: pulse.interpolate({
                inputRange: [0, 1],
                outputRange: active ? [0.75, 1.15] : [0.85, 1],
              }),
            },
          ],
        }}
      />
    </View>
  );
};

export const BotanicalCorner: React.FC<{ color?: string; style?: ViewStyle }> = () => null;

const styles = StyleSheet.create({
  backdrop: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
  },
  ledWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  ledText: {
    fontFamily: MONO,
    fontSize: 10.5,
    fontWeight: '700',
    letterSpacing: 1,
  },
  tape: {
    alignSelf: 'flex-start',
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: 2,
  },
  tapeText: {
    fontFamily: MONO,
    fontSize: 9.5,
    fontWeight: '700',
    letterSpacing: 1,
    textTransform: 'uppercase',
  },
  keyShadow: {
    position: 'absolute',
    borderRadius: 4,
  },
  cross: {
    position: 'absolute',
    fontFamily: MONO,
    fontSize: 11,
    fontWeight: '700',
  },
});
