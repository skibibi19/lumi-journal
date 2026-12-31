import React, { useEffect, useRef } from 'react';
import {
  Animated,
  Easing,
  Image,
  StyleSheet,
  View,
  type ImageSourcePropType,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import Svg, { Circle, G, Line, Polygon } from 'react-native-svg';
import type {
  AnimeLayoutId,
  CustomHeroConfig,
  HeroMotionStyle,
} from '../types';
import {
  getHeroIntensityParams,
  isValidCustomHero,
  type HeroPaletteSpec,
} from '../lib/heroThemes';
import type { ReactiveAtmosphereState } from '../lib/atmosphereEngine';

export interface DefaultSceneAssets {
  heroImg: ImageSourcePropType;
  bgImg?: ImageSourcePropType;
  midBackImg?: ImageSourcePropType;
  midChainImg?: ImageSourcePropType;
  heroStyle: { width: number; height: number; right: number; bottom: number };
  hasRain?: boolean;
  hasLightning?: boolean;
  spinMidBack?: boolean;
}

export interface HeroSceneLayersProps {
  layoutMode: AnimeLayoutId;
  palette: HeroPaletteSpec;
  defaultAssets: DefaultSceneAssets;
  customHero?: CustomHeroConfig | null;
  /** Preview height tweak for Studio modal; defaults to 212 */
  compact?: boolean;
  /** Pause GPU loops when Home screen is occluded or off-tab */
  paused?: boolean;
  /** v3.2.0: Live aura/tempo/particle reactive modulation from PRs, streak & mood */
  atmosphere?: ReactiveAtmosphereState;
}

const EMBER_SEEDS = [
  { right: 14, size: 4, dur: 2900, delay: 0, dx: 8 },
  { right: 44, size: 3, dur: 3400, delay: 500, dx: -10 },
  { right: 76, size: 4, dur: 2600, delay: 1000, dx: 12 },
  { right: 104, size: 3, dur: 3200, delay: 1550, dx: -8 },
  { right: 128, size: 4, dur: 3600, delay: 1950, dx: 6 },
  { right: 28, size: 3, dur: 3000, delay: 2350, dx: -12 },
  { right: 62, size: 5, dur: 3900, delay: 800, dx: 9 },
  { right: 92, size: 3, dur: 2800, delay: 2100, dx: -11 },
  { right: 148, size: 3, dur: 3500, delay: 1250, dx: 7 },
  { right: 18, size: 3.5, dur: 2700, delay: 1700, dx: -9 },
  { right: 116, size: 4, dur: 3100, delay: 300, dx: 11 },
];

const RAIN_SEEDS = [
  { right: 10, len: 28, dur: 680, delay: 0 },
  { right: 36, len: 36, dur: 560, delay: 180 },
  { right: 64, len: 24, dur: 740, delay: 320 },
  { right: 92, len: 32, dur: 610, delay: 90 },
  { right: 120, len: 40, dur: 520, delay: 420 },
  { right: 152, len: 26, dur: 690, delay: 240 },
  { right: 186, len: 34, dur: 590, delay: 500 },
  { right: 224, len: 30, dur: 650, delay: 140 },
  { right: 52, len: 28, dur: 630, delay: 380 },
  { right: 138, len: 34, dur: 540, delay: 210 },
  { right: 204, len: 26, dur: 710, delay: 60 },
];

const EmberParticle: React.FC<{
  right: number;
  size: number;
  dur: number;
  delay: number;
  dx: number;
  color: string;
  alpha: number;
}> = ({ right, size, dur, delay, dx, color, alpha }) => {
  const p = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    p.setValue(0);
    const loop = Animated.loop(
      Animated.sequence([
        Animated.delay(delay),
        Animated.timing(p, {
          toValue: 1,
          duration: dur,
          easing: Easing.out(Easing.quad),
          useNativeDriver: true,
        }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [delay, dur, p]);

  return (
    <Animated.View
      pointerEvents="none"
      style={{
        position: 'absolute',
        bottom: 12,
        right,
        width: size,
        height: size,
        borderRadius: size / 2,
        backgroundColor: color,
        opacity: p.interpolate({
          inputRange: [0, 0.2, 0.8, 1],
          outputRange: [0, Math.min(1, 0.92 * alpha), 0.45 * alpha, 0],
        }),
        transform: [
          {
            translateY: p.interpolate({
              inputRange: [0, 1],
              outputRange: [0, -155],
            }),
          },
          {
            translateX: p.interpolate({
              inputRange: [0, 0.5, 1],
              outputRange: [0, dx, dx * 0.4],
            }),
          },
        ],
      }}
    />
  );
};

const RainStreak: React.FC<{
  right: number;
  len: number;
  dur: number;
  delay: number;
  color: string;
  alpha: number;
}> = ({ right, len, dur, delay, color, alpha }) => {
  const p = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    p.setValue(0);
    const loop = Animated.loop(
      Animated.sequence([
        Animated.delay(delay),
        Animated.timing(p, {
          toValue: 1,
          duration: dur,
          easing: Easing.linear,
          useNativeDriver: true,
        }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [delay, dur, p]);

  return (
    <Animated.View
      pointerEvents="none"
      style={{
        position: 'absolute',
        top: -40,
        right,
        width: 1.4,
        height: len,
        backgroundColor: color,
        opacity: p.interpolate({
          inputRange: [0, 0.15, 0.85, 1],
          outputRange: [0, Math.min(0.88, 0.65 * alpha), 0.52 * alpha, 0],
        }),
        transform: [
          {
            translateY: p.interpolate({
              inputRange: [0, 1],
              outputRange: [0, 270],
            }),
          },
          {
            translateX: p.interpolate({
              inputRange: [0, 1],
              outputRange: [0, -58],
            }),
          },
          { rotate: '14deg' },
        ],
      }}
    />
  );
};

/** Procedural arcane rune circle rendered at crisp vector DPI in any aura palette */
const ProceduralRuneCircle: React.FC<{
  size: number;
  outerColor: string;
  innerColor: string;
}> = ({ size, outerColor, innerColor }) => {
  const c = size / 2;
  const r1 = size * 0.46;
  const r2 = size * 0.39;
  const r3 = size * 0.28;
  const starPts = (offsetDeg: number) => {
    const pts: string[] = [];
    for (let i = 0; i < 4; i++) {
      const a = ((offsetDeg + i * 90) * Math.PI) / 180;
      pts.push(`${(c + Math.cos(a) * r2).toFixed(1)},${(c + Math.sin(a) * r2).toFixed(1)}`);
    }
    return pts.join(' ');
  };

  return (
    <Svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
      <Circle cx={c} cy={c} r={r1} stroke={outerColor} strokeWidth={1.6} fill="none" strokeDasharray="6 4" />
      <Circle cx={c} cy={c} r={r2} stroke={innerColor} strokeWidth={1.2} fill="none" opacity={0.85} />
      <Circle cx={c} cy={c} r={r3} stroke={outerColor} strokeWidth={1} fill="none" strokeDasharray="3 5" />
      <Polygon points={starPts(0)} stroke={innerColor} strokeWidth={1.2} fill="none" opacity={0.85} />
      <Polygon points={starPts(45)} stroke={outerColor} strokeWidth={1.1} fill="none" opacity={0.8} />
      <G opacity={0.8}>
        {Array.from({ length: 12 }).map((_, idx) => {
          const rad = (idx * 30 * Math.PI) / 180;
          const x1 = c + Math.cos(rad) * (r1 - 5);
          const y1 = c + Math.sin(rad) * (r1 - 5);
          const x2 = c + Math.cos(rad) * (r1 + 3);
          const y2 = c + Math.sin(rad) * (r1 + 3);
          return (
            <Line
              key={idx}
              x1={x1}
              y1={y1}
              x2={x2}
              y2={y2}
              stroke={innerColor}
              strokeWidth={1.4}
            />
          );
        })}
      </G>
    </Svg>
  );
};

const HeroSceneLayersInner: React.FC<HeroSceneLayersProps> = ({
  layoutMode,
  palette,
  defaultAssets,
  customHero,
  paused,
  atmosphere,
}) => {
  const usingCustom = isValidCustomHero(customHero);
  const intensity = getHeroIntensityParams(usingCustom ? customHero.intensity : 'medium');
  const motion: HeroMotionStyle = usingCustom
    ? customHero.motionStyle
    : defaultAssets.hasRain
      ? 'rain'
      : defaultAssets.spinMidBack
        ? 'runes'
        : 'embers';
  const showRuneRing = usingCustom
    ? Boolean(customHero.showRuneRing || motion === 'runes')
    : Boolean(defaultAssets.spinMidBack);
  const showLightning = usingCustom
    ? Boolean(customHero.showLightning)
    : Boolean(defaultAssets.hasLightning);
  const blendMode = usingCustom ? customHero.blendMode : 'cutout';
  const userScale = usingCustom ? Math.min(1.3, Math.max(0.82, customHero.scale || 1)) : 1;
  const userFocusY = usingCustom ? Math.min(24, Math.max(-24, customHero.focusY || 0)) : 0;

  const auraPulse = useRef(new Animated.Value(0)).current;
  const ringSpin = useRef(new Animated.Value(0)).current;
  const heroFloat = useRef(new Animated.Value(0)).current;
  const chainSway = useRef(new Animated.Value(0)).current;
  const shockwave = useRef(new Animated.Value(0)).current;
  const lightning = useRef(new Animated.Value(0)).current;

  const tempo = Math.max(0.62, Math.min(1.55, atmosphere?.tempoScale ?? 1));
  const pulseDur = Math.round(2100 / tempo);
  const floatDur = Math.round(2600 / Math.max(0.75, tempo));
  const ringDur = Math.round(18000 / tempo);
  const shockDur = Math.round(2400 / tempo);

  useEffect(() => {
    if (paused) {
      auraPulse.stopAnimation();
      heroFloat.stopAnimation();
      chainSway.stopAnimation();
      ringSpin.stopAnimation();
      shockwave.stopAnimation();
      lightning.stopAnimation();
      return;
    }
    const pLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(auraPulse, {
          toValue: 1,
          duration: pulseDur,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
        Animated.timing(auraPulse, {
          toValue: 0,
          duration: pulseDur,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
      ])
    );
    const fLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(heroFloat, {
          toValue: 1,
          duration: floatDur,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
        Animated.timing(heroFloat, {
          toValue: 0,
          duration: floatDur,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
      ])
    );
    const cLoop = !usingCustom && defaultAssets.midChainImg
      ? Animated.loop(
          Animated.sequence([
            Animated.timing(chainSway, {
              toValue: 1,
              duration: 3400,
              easing: Easing.inOut(Easing.sin),
              useNativeDriver: true,
            }),
            Animated.timing(chainSway, {
              toValue: 0,
              duration: 3400,
              easing: Easing.inOut(Easing.sin),
              useNativeDriver: true,
            }),
          ])
        )
      : null;
    const rLoop = showRuneRing
      ? Animated.loop(
          Animated.timing(ringSpin, {
            toValue: 1,
            duration: ringDur,
            easing: Easing.linear,
            useNativeDriver: true,
          })
        )
      : null;
    const sLoop = motion === 'aura' || atmosphere?.hasPRToday
      ? Animated.loop(
          Animated.timing(shockwave, {
            toValue: 1,
            duration: shockDur,
            easing: Easing.out(Easing.cubic),
            useNativeDriver: true,
          })
        )
      : null;
    const lLoop = showLightning
      ? Animated.loop(
          Animated.sequence([
            Animated.delay(4600),
            Animated.timing(lightning, { toValue: 0.72, duration: 70, useNativeDriver: true }),
            Animated.timing(lightning, { toValue: 0.1, duration: 90, useNativeDriver: true }),
            Animated.timing(lightning, { toValue: 0.5, duration: 60, useNativeDriver: true }),
            Animated.timing(lightning, { toValue: 0, duration: 360, useNativeDriver: true }),
          ])
        )
      : null;

    pLoop.start();
    fLoop.start();
    cLoop?.start();
    rLoop?.start();
    sLoop?.start();
    lLoop?.start();
    return () => {
      pLoop.stop();
      fLoop.stop();
      cLoop?.stop();
      rLoop?.stop();
      sLoop?.stop();
      lLoop?.stop();
    };
  }, [
    auraPulse,
    heroFloat,
    chainSway,
    ringSpin,
    shockwave,
    lightning,
    usingCustom,
    defaultAssets.midChainImg,
    showRuneRing,
    motion,
    showLightning,
    paused,
    pulseDur,
    floatDur,
    ringDur,
    shockDur,
    atmosphere?.hasPRToday,
  ]);

  const activeParticles = Math.max(
    2,
    Math.min(11, intensity.particleCount + (atmosphere?.particleDelta ?? 0))
  );
  const glowScale = Math.min(1.55, intensity.glow * (atmosphere?.auraScale ?? 1));

  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      {/* Layer 1: Background image — Wallpaper Engine BG OR Custom Photo (full / fade) */}
      {!usingCustom && defaultAssets.bgImg ? (
        <Animated.Image
          source={defaultAssets.bgImg}
          resizeMode="cover"
          style={[
            StyleSheet.absoluteFill,
            {
              opacity: layoutMode === 'slayer' ? 0.88 : 0.56,
              transform: [
                {
                  scale: auraPulse.interpolate({
                    inputRange: [0, 1],
                    outputRange: [1.02, 1.09],
                  }),
                },
              ],
            },
          ]}
        />
      ) : null}

      {usingCustom && blendMode === 'full' ? (
        <Animated.Image
          source={{ uri: customHero.photoUri }}
          resizeMode="cover"
          style={[
            StyleSheet.absoluteFill,
            {
              opacity: 0.9,
              transform: [
                { translateY: userFocusY },
                {
                  scale: auraPulse.interpolate({
                    inputRange: [0, 1],
                    outputRange: [userScale * 1.02, userScale * 1.08],
                  }),
                },
              ],
            },
          ]}
        />
      ) : null}

      {usingCustom && blendMode === 'fade' ? (
        <Animated.View
          style={[
            styles.fadePhotoWrap,
            {
              transform: [
                { translateY: userFocusY },
                {
                  scale: auraPulse.interpolate({
                    inputRange: [0, 1],
                    outputRange: [userScale, userScale * 1.045],
                  }),
                },
              ],
            },
          ]}
        >
          <Image
            source={{ uri: customHero.photoUri }}
            resizeMode="cover"
            style={StyleSheet.absoluteFill}
          />
          {/* Left soft feather dissolving rectangular photo smoothly into card */}
          <LinearGradient
            colors={[palette.cardGrad[0], `${palette.cardGrad[0]}AA`, 'transparent']}
            locations={[0, 0.34, 0.82]}
            start={{ x: 0, y: 0.5 }}
            end={{ x: 1, y: 0.5 }}
            style={[StyleSheet.absoluteFill, { width: '58%' }]}
          />
          {/* Top ambient tint vignette */}
          <LinearGradient
            colors={[`${palette.auraOuter}55`, 'transparent']}
            style={styles.fadeTopTint}
          />
          {/* Bottom melt */}
          <LinearGradient
            colors={['transparent', `${palette.cardGrad[1]}E0`]}
            style={styles.fadeBottomTint}
          />
        </Animated.View>
      ) : null}

      {/* Atmospheric duotone rim glow on full-bleed photos */}
      {usingCustom && blendMode === 'full' ? (
        <LinearGradient
          colors={['transparent', `${palette.auraOuter}40`]}
          start={{ x: 0.25, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={StyleSheet.absoluteFill}
        />
      ) : null}

      {/* Left readability scrim so RPG HUD text stays crisp over ANY image */}
      <LinearGradient
        colors={[
          palette.scrimLeft,
          palette.scrimMid,
          usingCustom && blendMode === 'full' ? 'rgba(0,0,0,0.22)' : 'rgba(0,0,0,0.06)',
        ]}
        start={{ x: 0, y: 0.5 }}
        end={{ x: 1, y: 0.5 }}
        style={StyleSheet.absoluteFill}
      />

      {/* Layer 2: Breathing Dual Aura Glow behind character */}
      <Animated.View
        style={[
          styles.auraGlow,
          {
            backgroundColor: palette.auraOuter,
            opacity: auraPulse.interpolate({
              inputRange: [0, 1],
              outputRange: [0.2 * glowScale, Math.min(0.62, 0.44 * glowScale)],
            }),
            transform: [
              {
                scale: auraPulse.interpolate({
                  inputRange: [0, 1],
                  outputRange: [0.92, 1.15],
                }),
              },
            ],
          },
        ]}
      />
      <Animated.View
        style={[
          styles.auraCore,
          {
            backgroundColor: palette.auraInner,
            opacity: auraPulse.interpolate({
              inputRange: [0, 1],
              outputRange: [0.1 * glowScale, Math.min(0.36, 0.24 * glowScale)],
            }),
          },
        ]}
      />

      {/* Optional Energy Shockwave Rings ('aura' mode or PR Surge!) */}
      {motion === 'aura' || atmosphere?.hasPRToday ? (
        <Animated.View
          style={[
            styles.shockRing,
            {
              borderColor: palette.auraWisp,
              opacity: shockwave.interpolate({
                inputRange: [0, 0.2, 1],
                outputRange: [0, Math.min(0.8, 0.6 * glowScale), 0],
              }),
              transform: [
                {
                  scale: shockwave.interpolate({
                    inputRange: [0, 1],
                    outputRange: [0.45, 1.48],
                  }),
                },
              ],
            },
          ]}
        />
      ) : null}

      {/* Layer 3: Mid-back — Default Moon/Ring OR Procedural Vector Rune Circle */}
      {!usingCustom && defaultAssets.midBackImg ? (
        <Animated.Image
          source={defaultAssets.midBackImg}
          resizeMode="contain"
          style={[
            styles.midBackImg,
            layoutMode === 'jujutsu' && { right: -10, top: 2, width: 178, height: 178 },
            layoutMode === 'clover' && { right: -22, top: 0, width: 196, height: 196 },
            {
              opacity: auraPulse.interpolate({
                inputRange: [0, 1],
                outputRange: layoutMode === 'jujutsu' ? [0.76, 0.96] : [0.68, 0.95],
              }),
              transform: defaultAssets.spinMidBack
                ? [
                    {
                      rotate: ringSpin.interpolate({
                        inputRange: [0, 1],
                        outputRange: ['0deg', '360deg'],
                      }),
                    },
                  ]
                : [
                    {
                      scale: auraPulse.interpolate({
                        inputRange: [0, 1],
                        outputRange: [0.98, 1.04],
                      }),
                    },
                  ],
            },
          ]}
        />
      ) : null}

      {usingCustom && showRuneRing ? (
        <Animated.View
          style={[
            styles.customRuneWrap,
            {
              opacity: auraPulse.interpolate({
                inputRange: [0, 1],
                outputRange: [0.46 * glowScale, Math.min(0.95, 0.78 * glowScale)],
              }),
              transform: [
                {
                  rotate: ringSpin.interpolate({
                    inputRange: [0, 1],
                    outputRange: ['0deg', '360deg'],
                  }),
                },
              ],
            },
          ]}
        >
          <ProceduralRuneCircle
            size={188}
            outerColor={palette.auraInner}
            innerColor={palette.auraWisp}
          />
        </Animated.View>
      ) : null}

      {/* Layer 4: Swaying Parallax Chains (Default Toji scene.pkg) */}
      {!usingCustom && defaultAssets.midChainImg ? (
        <Animated.Image
          source={defaultAssets.midChainImg}
          resizeMode="contain"
          style={[
            styles.chainImg,
            {
              opacity: 0.78,
              transform: [
                {
                  translateX: chainSway.interpolate({
                    inputRange: [0, 1],
                    outputRange: [-8, 8],
                  }),
                },
                {
                  rotate: chainSway.interpolate({
                    inputRange: [0, 1],
                    outputRange: ['-3deg', '3deg'],
                  }),
                },
              ],
            },
          ]}
        />
      ) : null}

      {/* Layer 5: Foreground Character Cutout (Default OR User PNG Cutout!) */}
      {!usingCustom ? (
        <Animated.View
          style={[
            styles.heroImgWrap,
            {
              width: defaultAssets.heroStyle.width,
              height: defaultAssets.heroStyle.height,
              right: defaultAssets.heroStyle.right,
              bottom: defaultAssets.heroStyle.bottom,
              transform: [
                {
                  translateY: heroFloat.interpolate({
                    inputRange: [0, 1],
                    outputRange: [2, -5],
                  }),
                },
                {
                  scale: heroFloat.interpolate({
                    inputRange: [0, 1],
                    outputRange: [1, 1.028],
                  }),
                },
              ],
            },
          ]}
        >
          <Image
            source={defaultAssets.heroImg}
            resizeMode="contain"
            style={{ width: defaultAssets.heroStyle.width, height: defaultAssets.heroStyle.height }}
          />
        </Animated.View>
      ) : blendMode === 'cutout' ? (
        <Animated.View
          style={[
            styles.customCutoutWrap,
            {
              transform: [
                {
                  translateY: heroFloat.interpolate({
                    inputRange: [0, 1],
                    outputRange: [userFocusY + intensity.floatAmp * 0.4, userFocusY - intensity.floatAmp],
                  }),
                },
                {
                  scale: heroFloat.interpolate({
                    inputRange: [0, 1],
                    outputRange: [userScale, userScale * 1.03],
                  }),
                },
              ],
            },
          ]}
        >
          <Image
            source={{ uri: customHero.photoUri }}
            resizeMode="contain"
            style={styles.customCutoutImg}
          />
        </Animated.View>
      ) : null}

      {/* Layer 6: Atmospheric Particle System */}
      {!paused &&
        (motion === 'rain'
        ? RAIN_SEEDS.slice(0, activeParticles).map((rd, i) => (
            <RainStreak
              key={`r-${i}`}
              right={rd.right}
              len={rd.len}
              dur={rd.dur}
              delay={rd.delay}
              color={palette.rainColor}
              alpha={glowScale}
            />
          ))
        : motion === 'pulse'
          ? null
          : EMBER_SEEDS.slice(0, activeParticles).map((e, idx) => (
              <EmberParticle
                key={`e-${idx}`}
                right={e.right}
                size={e.size}
                dur={e.dur}
                delay={e.delay}
                dx={e.dx}
                color={idx % 2 === 0 ? palette.auraInner : palette.auraWisp}
                alpha={glowScale}
              />
            )))}

      {/* Optional Lightning Flash */}
      {showLightning ? (
        <Animated.View
          style={[
            StyleSheet.absoluteFill,
            { backgroundColor: palette.flashColor, opacity: lightning },
          ]}
        />
      ) : null}

      {/* Bottom edge feather into card border */}
      <LinearGradient
        colors={['transparent', 'rgba(5,5,8,0.68)']}
        style={styles.portraitFadeBottom}
      />
    </View>
  );
};

export const HeroSceneLayers = React.memo(HeroSceneLayersInner);

const styles = StyleSheet.create({
  fadePhotoWrap: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    right: 0,
    width: '66%',
    overflow: 'hidden',
  },
  fadeTopTint: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: 44,
  },
  fadeBottomTint: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    height: 42,
  },
  auraGlow: {
    position: 'absolute',
    right: -2,
    top: 18,
    width: 162,
    height: 162,
    borderRadius: 81,
  },
  auraCore: {
    position: 'absolute',
    right: 32,
    top: 52,
    width: 96,
    height: 96,
    borderRadius: 48,
  },
  shockRing: {
    position: 'absolute',
    right: 2,
    top: 26,
    width: 150,
    height: 150,
    borderRadius: 75,
    borderWidth: 1.8,
  },
  midBackImg: {
    position: 'absolute',
  },
  customRuneWrap: {
    position: 'absolute',
    right: -18,
    top: 12,
    width: 188,
    height: 188,
  },
  chainImg: {
    position: 'absolute',
    right: -28,
    bottom: 6,
    width: 240,
    height: 112,
  },
  heroImgWrap: {
    position: 'absolute',
  },
  customCutoutWrap: {
    position: 'absolute',
    right: -8,
    bottom: -4,
    width: 176,
    height: 214,
  },
  customCutoutImg: {
    width: 176,
    height: 214,
  },
  portraitFadeBottom: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    height: 36,
  },
});
