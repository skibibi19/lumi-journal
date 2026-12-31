import React, { useEffect, useRef } from 'react';
import {
  Animated,
  Easing,
  Platform,
  StyleSheet,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { BlurView } from 'expo-blur';
import { LinearGradient } from 'expo-linear-gradient';
import Svg, { Defs, RadialGradient, Rect, Stop } from 'react-native-svg';
import type { LayoutMode } from '../types';
import type { ReactiveAtmosphereState } from '../lib/atmosphereEngine';

interface GlassCardProps {
  children: React.ReactNode;
  variant?: 'light' | 'dark' | 'pill-light' | 'pill-dark' | 'paper';
  radius?: number;
  style?: StyleProp<ViewStyle>;
  contentStyle?: StyleProp<ViewStyle>;
  intensity?: number;
}

/**
 * High-contrast Soft-Rounded Liquid Glass container:
 * - Light glass: crisp frosted surface + definite inner hairline border (`rgba(15,23,42,0.14)`)
 *   so cards clearly separate from cream/grey backgrounds while keeping specular glass shine.
 * - Dark glass: deep obsidian smoke-glass + crisp luminous rim (`rgba(255,255,255,0.24)`).
 */
export const GlassCard: React.FC<GlassCardProps> = ({
  children,
  variant = 'light',
  radius = 24,
  style,
  contentStyle,
  intensity,
}) => {
  const isDark = variant === 'dark' || variant === 'pill-dark';
  const isPill = variant === 'pill-light' || variant === 'pill-dark';
  const isPaper = variant === 'paper';

  const bgGradient: [string, string] = isPaper
    ? ['rgba(255,255,255,0.99)', 'rgba(246,247,242,0.98)']
    : variant === 'pill-dark'
      ? ['rgba(34,37,46,0.92)', 'rgba(13,15,20,0.88)']
      : variant === 'dark'
        ? ['rgba(28,31,40,0.90)', 'rgba(14,16,22,0.84)']
        : variant === 'pill-light'
          ? ['rgba(255,255,255,0.94)', 'rgba(244,246,252,0.84)']
          : ['rgba(255,255,255,0.92)', 'rgba(250,251,255,0.74)'];

  const borderColor = isDark
    ? 'rgba(255,255,255,0.24)'
    : isPill
      ? 'rgba(15,23,42,0.14)'
      : 'rgba(15,23,42,0.13)';

  const webBlur =
    Platform.OS === 'web' && !isPaper
      ? ({
          backdropFilter: `blur(${isPill ? 28 : 22}px) saturate(195%)`,
          WebkitBackdropFilter: `blur(${isPill ? 28 : 22}px) saturate(195%)`,
        } as ViewStyle)
      : undefined;

  const shadowStyle: ViewStyle = isDark
    ? {
        shadowColor: '#000000',
        shadowOffset: { width: 0, height: isPill ? 12 : 10 },
        shadowOpacity: 0.56,
        shadowRadius: isPill ? 22 : 18,
        elevation: 12,
      }
    : {
        shadowColor: '#0F172A',
        shadowOffset: { width: 0, height: isPill ? 10 : 7 },
        shadowOpacity: isPill ? 0.2 : 0.14,
        shadowRadius: isPill ? 18 : 14,
        elevation: 6,
      };

  return (
    <View style={[shadowStyle, { borderRadius: radius }, style]}>
      <View
        style={[
          styles.clip,
          {
            borderRadius: radius,
            borderColor,
            borderWidth: 1,
          },
          webBlur,
        ]}
      >
        {Platform.OS !== 'web' && !isPaper && (
          <BlurView
            tint={isDark ? 'dark' : 'light'}
            intensity={intensity ?? (isPill ? 60 : 45)}
            style={StyleSheet.absoluteFill}
          />
        )}
        <LinearGradient
          colors={bgGradient}
          start={{ x: 0.1, y: 0 }}
          end={{ x: 0.9, y: 1 }}
          style={StyleSheet.absoluteFill}
        />
        <View
          pointerEvents="none"
          style={[
            styles.specularRim,
            {
              backgroundColor: isDark
                ? 'rgba(255,255,255,0.30)'
                : 'rgba(255,255,255,0.96)',
              borderTopLeftRadius: radius,
              borderTopRightRadius: radius,
            },
          ]}
        />
        <View style={contentStyle}>{children}</View>
      </View>
    </View>
  );
};

interface MeshDef {
  base: string;
  orb1: string;
  orb1Pos: [string, string];
  orb2: string;
  orb2Pos: [string, string];
  orb3?: string;
  orb3Pos?: [string, string];
}

const LAYOUT_MESH: Record<LayoutMode, MeshDef> = {
  field: {
    base: '#E2E0D6',
    orb1: '#C8F500',
    orb1Pos: ['10%', '8%'],
    orb2: '#FF4D00',
    orb2Pos: ['92%', '18%'],
    orb3: '#0038FF',
    orb3Pos: ['76%', '88%'],
  },
  kinfolk: {
    base: '#EFE9DC',
    orb1: '#C9B28B',
    orb1Pos: ['88%', '10%'],
    orb2: '#A9C2AC',
    orb2Pos: ['12%', '84%'],
  },
  apple: {
    base: '#DDE5F2',
    orb1: '#FF4578',
    orb1Pos: ['14%', '10%'],
    orb2: '#2F8CFF',
    orb2Pos: ['88%', '22%'],
    orb3: '#26C96E',
    orb3Pos: ['50%', '88%'],
  },
  metro: {
    base: '#06070C',
    orb1: '#0066FF',
    orb1Pos: ['82%', '12%'],
    orb2: '#FF5400',
    orb2Pos: ['14%', '78%'],
  },
  darkroom: {
    base: '#050507',
    orb1: '#FF2D43',
    orb1Pos: ['50%', '22%'],
    orb2: '#FFB340',
    orb2Pos: ['84%', '82%'],
  },
  transit: {
    base: '#DCE5E0',
    orb1: '#16A34A',
    orb1Pos: ['86%', '16%'],
    orb2: '#0052F5',
    orb2Pos: ['16%', '80%'],
  },
  receipt: {
    base: '#0F1412',
    orb1: '#FFCB90',
    orb1Pos: ['20%', '14%'],
    orb2: '#55A894',
    orb2Pos: ['82%', '80%'],
  },
  jujutsu: {
    base: '#050508',
    orb1: '#6D4AFF',
    orb1Pos: ['78%', '18%'],
    orb2: '#00E5FF',
    orb2Pos: ['18%', '64%'],
    orb3: '#F43F5E',
    orb3Pos: ['82%', '88%'],
  },
  clover: {
    base: '#050612',
    orb1: '#5B3EFF',
    orb1Pos: ['76%', '18%'],
    orb2: '#38BDF8',
    orb2Pos: ['20%', '72%'],
    orb3: '#7C3AED',
    orb3Pos: ['85%', '86%'],
  },
  slayer: {
    base: '#120203',
    orb1: '#DC2626',
    orb1Pos: ['74%', '18%'],
    orb2: '#7F1D1D',
    orb2Pos: ['22%', '70%'],
    orb3: '#FF4D4D',
    orb3Pos: ['84%', '88%'],
  },
};

const ANIME_SPARK_PALETTE: Partial<Record<LayoutMode, [string, string]>> = {
  jujutsu: ['#C4B5FD', '#7C5CFF'],
  clover: ['#38BDF8', '#A78BFA'],
  slayer: ['#FF4D4D', '#FCA5A5'],
};

const SPARK_SEEDS = [
  { left: '12%', size: 4, dur: 4600, delay: 0, drift: 14 },
  { left: '26%', size: 3, dur: 5400, delay: 900, drift: -10 },
  { left: '42%', size: 5, dur: 4200, delay: 1700, drift: 18 },
  { left: '58%', size: 3, dur: 5800, delay: 400, drift: -16 },
  { left: '72%', size: 4, dur: 4900, delay: 1200, drift: 10 },
  { left: '84%', size: 5, dur: 5100, delay: 2300, drift: -12 },
  { left: '34%', size: 3, dur: 6100, delay: 2800, drift: 12 },
  { left: '66%', size: 3, dur: 4700, delay: 3200, drift: -8 },
];

const RisingSpark: React.FC<{
  left: string;
  size: number;
  dur: number;
  delay: number;
  drift: number;
  color: string;
  paused?: boolean;
}> = ({ left, size, dur, delay, drift, color, paused }) => {
  const prog = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (paused) {
      prog.stopAnimation();
      return;
    }
    prog.setValue(0);
    const loop = Animated.loop(
      Animated.sequence([
        Animated.delay(delay),
        Animated.timing(prog, {
          toValue: 1,
          duration: dur,
          easing: Easing.linear,
          useNativeDriver: true,
        }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [delay, dur, prog, paused]);

  const translateY = prog.interpolate({
    inputRange: [0, 1],
    outputRange: [0, -520],
  });
  const translateX = prog.interpolate({
    inputRange: [0, 0.5, 1],
    outputRange: [0, drift, drift * 0.3],
  });
  const opacity = prog.interpolate({
    inputRange: [0, 0.14, 0.72, 1],
    outputRange: [0, 0.85, 0.45, 0],
  });

  return (
    <Animated.View
      pointerEvents="none"
      style={{
        position: 'absolute',
        bottom: 60,
        left: left as `${number}%`,
        width: size,
        height: size,
        borderRadius: size / 2,
        backgroundColor: color,
        opacity,
        transform: [{ translateY }, { translateX }],
        shadowColor: color,
        shadowOffset: { width: 0, height: 0 },
        shadowOpacity: 0.9,
        shadowRadius: 6,
      }}
    />
  );
};

/** Vivid ambient chromatic mesh + live rising anime aura embers on #8-#10. */
export const LayoutMeshBackdrop: React.FC<{
  layoutMode: LayoutMode;
  overrideBg?: string;
  useThemeBg?: boolean;
  paused?: boolean;
  atmosphere?: ReactiveAtmosphereState;
}> = ({ layoutMode, overrideBg, useThemeBg, paused, atmosphere }) => {
  const m = LAYOUT_MESH[layoutMode] ?? LAYOUT_MESH.field;
  const baseColor = useThemeBg && overrideBg ? overrideBg : m.base;
  const isDark =
    layoutMode === 'metro' ||
    layoutMode === 'darkroom' ||
    layoutMode === 'receipt' ||
    layoutMode === 'jujutsu' ||
    layoutMode === 'clover' ||
    layoutMode === 'slayer';
  const boost = atmosphere?.meshBoost ?? 1;
  const tempo = atmosphere?.tempoScale ?? 1;
  const alpha1 = Math.min(0.62, (isDark ? 0.38 : 0.30) * boost);
  const alpha2 = Math.min(0.52, (isDark ? 0.30 : 0.24) * boost);
  const sparkPair = ANIME_SPARK_PALETTE[layoutMode];
  const sparkCount = Math.max(
    3,
    Math.min(SPARK_SEEDS.length, 6 + (atmosphere?.particleDelta ?? 0))
  );
  const breatheDur = Math.round(3200 / Math.max(0.62, tempo));

  const breathe = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (!sparkPair || paused) {
      breathe.stopAnimation();
      return;
    }
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(breathe, {
          toValue: 1,
          duration: breatheDur,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
        Animated.timing(breathe, {
          toValue: 0,
          duration: breatheDur,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [sparkPair, breathe, paused, breatheDur]);

  const orbScale = breathe.interpolate({
    inputRange: [0, 1],
    outputRange: [1, 1.09],
  });
  const orbOpacity = breathe.interpolate({
    inputRange: [0, 1],
    outputRange: [0.82, 1],
  });

  return (
    <View
      pointerEvents="none"
      style={[StyleSheet.absoluteFill, { backgroundColor: baseColor, overflow: 'hidden' }]}
    >
      <Animated.View
        style={[
          StyleSheet.absoluteFill,
          sparkPair ? { opacity: orbOpacity, transform: [{ scale: orbScale }] } : undefined,
        ]}
      >
        <Svg width="100%" height="100%">
          <Defs>
            <RadialGradient id="lgOrb1" cx={m.orb1Pos[0]} cy={m.orb1Pos[1]} r="52%">
              <Stop offset="0%" stopColor={m.orb1} stopOpacity={alpha1} />
              <Stop offset="100%" stopColor={m.orb1} stopOpacity={0} />
            </RadialGradient>
            <RadialGradient id="lgOrb2" cx={m.orb2Pos[0]} cy={m.orb2Pos[1]} r="52%">
              <Stop offset="0%" stopColor={m.orb2} stopOpacity={alpha2} />
              <Stop offset="100%" stopColor={m.orb2} stopOpacity={0} />
            </RadialGradient>
            {m.orb3 && m.orb3Pos && (
              <RadialGradient id="lgOrb3" cx={m.orb3Pos[0]} cy={m.orb3Pos[1]} r="50%">
                <Stop offset="0%" stopColor={m.orb3} stopOpacity={0.24} />
                <Stop offset="100%" stopColor={m.orb3} stopOpacity={0} />
              </RadialGradient>
            )}
          </Defs>
          <Rect width="100%" height="100%" fill="url(#lgOrb1)" />
          <Rect width="100%" height="100%" fill="url(#lgOrb2)" />
          {m.orb3 && <Rect width="100%" height="100%" fill="url(#lgOrb3)" />}
        </Svg>
      </Animated.View>

      {sparkPair &&
        !paused &&
        SPARK_SEEDS.slice(0, sparkCount).map((sp, i) => (
          <RisingSpark
            key={`${layoutMode}-sp-${i}`}
            left={sp.left}
            size={sp.size}
            dur={Math.round(sp.dur / Math.max(0.65, tempo))}
            delay={sp.delay}
            drift={sp.drift}
            color={i % 2 === 0 ? sparkPair[0] : sparkPair[1]}
            paused={paused}
          />
        ))}
    </View>
  );
};

const styles = StyleSheet.create({
  clip: {
    overflow: 'hidden',
    position: 'relative',
  },
  specularRim: {
    position: 'absolute',
    top: 0,
    left: 12,
    right: 12,
    height: 1.2,
    opacity: 0.95,
  },
});
