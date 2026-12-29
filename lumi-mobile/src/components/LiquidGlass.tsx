import React from 'react';
import {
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

interface GlassCardProps {
  children: React.ReactNode;
  variant?: 'light' | 'dark' | 'pill-light' | 'pill-dark' | 'paper';
  radius?: number;
  style?: StyleProp<ViewStyle>;
  contentStyle?: StyleProp<ViewStyle>;
  intensity?: number;
}

/**
 * Soft-Rounded Liquid Glass container:
 * - Native iOS/Android: real `expo-blur` BlurView + specular top rim highlight + layered soft shadow.
 * - Web: real CSS `backdrop-filter: blur(22px) saturate(180%)` + translucent sheen + specular rim.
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
    ? ['rgba(255,255,255,0.98)', 'rgba(244,245,240,0.96)']
    : variant === 'pill-dark'
      ? ['rgba(44,46,52,0.82)', 'rgba(18,19,24,0.72)']
      : variant === 'dark'
        ? ['rgba(36,38,44,0.78)', 'rgba(15,17,22,0.68)']
        : variant === 'pill-light'
          ? ['rgba(255,255,255,0.88)', 'rgba(246,247,252,0.68)']
          : ['rgba(255,255,255,0.78)', 'rgba(255,255,255,0.48)'];

  const borderColor = isDark
    ? 'rgba(255,255,255,0.18)'
    : isPill
      ? 'rgba(255,255,255,0.92)'
      : 'rgba(255,255,255,0.82)';

  const webBlur =
    Platform.OS === 'web' && !isPaper
      ? ({
          backdropFilter: `blur(${isPill ? 28 : 22}px) saturate(185%)`,
          WebkitBackdropFilter: `blur(${isPill ? 28 : 22}px) saturate(185%)`,
        } as ViewStyle)
      : undefined;

  const shadowStyle: ViewStyle = isDark
    ? {
        shadowColor: '#000000',
        shadowOffset: { width: 0, height: isPill ? 12 : 10 },
        shadowOpacity: 0.42,
        shadowRadius: isPill ? 20 : 18,
        elevation: 10,
      }
    : {
        shadowColor: '#0F172A',
        shadowOffset: { width: 0, height: isPill ? 10 : 8 },
        shadowOpacity: isPill ? 0.16 : 0.1,
        shadowRadius: isPill ? 18 : 16,
        elevation: 5,
      };

  return (
    <View
      style={[
        shadowStyle,
        { borderRadius: radius },
        style,
      ]}
    >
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
            intensity={intensity ?? (isPill ? 55 : 40)}
            style={StyleSheet.absoluteFill}
          />
        )}
        <LinearGradient
          colors={bgGradient}
          start={{ x: 0.1, y: 0 }}
          end={{ x: 0.9, y: 1 }}
          style={StyleSheet.absoluteFill}
        />
        {/* Top specular glass rim highlight */}
        <View
          pointerEvents="none"
          style={[
            styles.specularRim,
            {
              backgroundColor: isDark
                ? 'rgba(255,255,255,0.22)'
                : 'rgba(255,255,255,0.92)',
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
    base: '#ECECE6',
    orb1: '#D4FF00',
    orb1Pos: ['12%', '10%'],
    orb2: '#FF4D00',
    orb2Pos: ['90%', '20%'],
    orb3: '#0038FF',
    orb3Pos: ['74%', '88%'],
  },
  kinfolk: {
    base: '#FAF9F6',
    orb1: '#DDD1BA',
    orb1Pos: ['88%', '10%'],
    orb2: '#CBDAC8',
    orb2Pos: ['12%', '84%'],
  },
  apple: {
    base: '#EEF1F7',
    orb1: '#FF5A82',
    orb1Pos: ['16%', '10%'],
    orb2: '#50A5FF',
    orb2Pos: ['86%', '22%'],
    orb3: '#52D782',
    orb3Pos: ['50%', '88%'],
  },
  metro: {
    base: '#0B0C10',
    orb1: '#0073FF',
    orb1Pos: ['82%', '12%'],
    orb2: '#FF5400',
    orb2Pos: ['14%', '78%'],
  },
  darkroom: {
    base: '#09090B',
    orb1: '#E63946',
    orb1Pos: ['50%', '24%'],
    orb2: '#FFB45A',
    orb2Pos: ['82%', '82%'],
  },
  transit: {
    base: '#EEF2F0',
    orb1: '#22C55E',
    orb1Pos: ['86%', '18%'],
    orb2: '#0057FF',
    orb2Pos: ['18%', '80%'],
  },
  receipt: {
    base: '#161C19',
    orb1: '#FFD6AA',
    orb1Pos: ['20%', '14%'],
    orb2: '#78AFA0',
    orb2Pos: ['82%', '80%'],
  },
};

/** Ambient chromatic mesh behind frosted Liquid Glass cards. */
export const LayoutMeshBackdrop: React.FC<{
  layoutMode: LayoutMode;
  overrideBg?: string;
  useThemeBg?: boolean;
}> = ({ layoutMode, overrideBg, useThemeBg }) => {
  const m = LAYOUT_MESH[layoutMode] ?? LAYOUT_MESH.field;
  const baseColor = useThemeBg && overrideBg ? overrideBg : m.base;
  const isDark =
    layoutMode === 'metro' || layoutMode === 'darkroom' || layoutMode === 'receipt';
  const alpha1 = isDark ? 0.28 : 0.22;
  const alpha2 = isDark ? 0.22 : 0.18;

  return (
    <View
      pointerEvents="none"
      style={[StyleSheet.absoluteFill, { backgroundColor: baseColor }]}
    >
      <Svg width="100%" height="100%">
        <Defs>
          <RadialGradient id="lgOrb1" cx={m.orb1Pos[0]} cy={m.orb1Pos[1]} r="48%">
            <Stop offset="0%" stopColor={m.orb1} stopOpacity={alpha1} />
            <Stop offset="100%" stopColor={m.orb1} stopOpacity={0} />
          </RadialGradient>
          <RadialGradient id="lgOrb2" cx={m.orb2Pos[0]} cy={m.orb2Pos[1]} r="50%">
            <Stop offset="0%" stopColor={m.orb2} stopOpacity={alpha2} />
            <Stop offset="100%" stopColor={m.orb2} stopOpacity={0} />
          </RadialGradient>
          {m.orb3 && m.orb3Pos && (
            <RadialGradient id="lgOrb3" cx={m.orb3Pos[0]} cy={m.orb3Pos[1]} r="48%">
              <Stop offset="0%" stopColor={m.orb3} stopOpacity={0.16} />
              <Stop offset="100%" stopColor={m.orb3} stopOpacity={0} />
            </RadialGradient>
          )}
        </Defs>
        <Rect width="100%" height="100%" fill="url(#lgOrb1)" />
        <Rect width="100%" height="100%" fill="url(#lgOrb2)" />
        {m.orb3 && <Rect width="100%" height="100%" fill="url(#lgOrb3)" />}
      </Svg>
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
    left: 10,
    right: 10,
    height: 1,
    opacity: 0.9,
  },
});
