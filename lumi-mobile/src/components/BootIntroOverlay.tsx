import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Animated,
  Easing,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import Svg, { Circle, G, Line, Polygon } from 'react-native-svg';
import type { AnimeLayoutId, CustomHeroConfig, LayoutMode } from '../types';
import { isValidCustomHero, resolveHeroPalette } from '../lib/heroThemes';
import { playSound } from '../lib/soundEngine';
import { APP_BUILD_NUMBER, APP_VERSION, formatVersionStamp } from '../lib/versionInfo';
import { DISPLAY, DISPLAY_BLACK, MONO } from '../theme';
import { useReducedMotion } from './AppleMotion';
import { LumiBrandMark } from './ArtElements';

export type BootIntroWorld =
  | 'instrument'
  | 'editorial'
  | 'darkroom'
  | 'receipt'
  | 'awakened';

export function getBootIntroWorld(layoutMode: LayoutMode): BootIntroWorld {
  switch (layoutMode) {
    case 'field':
    case 'metro':
    case 'transit':
      return 'instrument';
    case 'kinfolk':
    case 'apple':
      return 'editorial';
    case 'darkroom':
      return 'darkroom';
    case 'receipt':
      return 'receipt';
    case 'jujutsu':
    case 'clover':
    case 'slayer':
      return 'awakened';
    default:
      return 'instrument';
  }
}

interface BootIntroOverlayProps {
  layoutMode: LayoutMode;
  appDisplayName?: string;
  customHeroes?: Partial<Record<AnimeLayoutId, CustomHeroConfig>>;
  /** Increment to manually replay the intro from Settings (`▶ Xem thử Intro`) */
  replayNonce?: number;
  onFinished?: () => void;
}

export const BootIntroOverlay: React.FC<BootIntroOverlayProps> = ({
  layoutMode,
  appDisplayName = 'VAULT',
  customHeroes,
  replayNonce = 0,
  onFinished,
}) => {
  const reducedMotion = useReducedMotion();
  const [visible, setVisible] = useState(true);
  const doneRef = useRef(false);

  const stage = useRef(new Animated.Value(0)).current;
  const exit = useRef(new Animated.Value(0)).current;
  const flash = useRef(new Animated.Value(0)).current;

  const world = getBootIntroWorld(layoutMode);
  const title = (appDisplayName || 'VAULT').toUpperCase();

  const animePalette = useMemo(() => {
    if (world !== 'awakened') return null;
    const slot = layoutMode as AnimeLayoutId;
    const custom = customHeroes?.[slot];
    return resolveHeroPalette(slot, isValidCustomHero(custom) ? custom.auraPreset : 'auto');
  }, [world, layoutMode, customHeroes]);

  const finishIntro = useCallback(() => {
    if (doneRef.current) return;
    doneRef.current = true;
    stage.stopAnimation();
    exit.stopAnimation();
    flash.stopAnimation();
    setVisible(false);
    onFinished?.();
  }, [stage, exit, flash, onFinished]);

  useEffect(() => {
    doneRef.current = false;
    setVisible(true);
    stage.setValue(0);
    exit.setValue(0);
    flash.setValue(0);

    playSound('switch', layoutMode);

    if (reducedMotion) {
      const anim = Animated.sequence([
        Animated.delay(110),
        Animated.timing(exit, {
          toValue: 1,
          duration: 150,
          easing: Easing.out(Easing.quad),
          useNativeDriver: true,
        }),
      ]);
      anim.start(({ finished }) => {
        if (finished) finishIntro();
      });
      return () => anim.stop();
    }

    const enterAnim = Animated.parallel([
      Animated.timing(stage, {
        toValue: 1,
        duration: 330,
        easing: Easing.bezier(0.22, 1, 0.36, 1),
        useNativeDriver: true,
      }),
      ...(layoutMode === 'slayer'
        ? [
            Animated.sequence([
              Animated.delay(70),
              Animated.timing(flash, {
                toValue: 0.55,
                duration: 55,
                useNativeDriver: true,
              }),
              Animated.timing(flash, {
                toValue: 0,
                duration: 180,
                useNativeDriver: true,
              }),
            ]),
          ]
        : []),
    ]);

    const fullSeq = Animated.sequence([
      enterAnim,
      Animated.timing(exit, {
        toValue: 1,
        duration: 240,
        easing: Easing.bezier(0.32, 0, 0.67, 0),
        useNativeDriver: true,
      }),
    ]);

    fullSeq.start(({ finished }) => {
      if (finished) finishIntro();
    });

    return () => fullSeq.stop();
  }, [replayNonce]); // Intentionally triggers ONLY on cold mount & explicit replayNonce!

  if (!visible) return null;

  const backdropBg =
    world === 'editorial'
      ? layoutMode === 'kinfolk'
        ? '#F2ECE1'
        : '#F5F6FA'
      : world === 'receipt'
        ? '#0E1311'
        : world === 'darkroom'
          ? '#090A0D'
          : world === 'awakened'
            ? animePalette?.cardGrad[0] ?? '#090814'
            : layoutMode === 'metro'
              ? '#002796'
              : layoutMode === 'transit'
                ? '#0D241C'
                : '#121318';

  const overlayOpacity = exit.interpolate({
    inputRange: [0, 1],
    outputRange: [1, 0],
  });

  const overlayScale = reducedMotion
    ? 1
    : exit.interpolate({
        inputRange: [0, 1],
        outputRange: [1, world === 'receipt' ? 1.01 : 1.055],
      });

  return (
    <Animated.View
      style={[
        styles.overlay,
        {
          backgroundColor: backdropBg,
          opacity: overlayOpacity,
          transform: [{ scale: overlayScale }],
        },
      ]}
    >
      <Pressable
        onPress={finishIntro}
        accessibilityRole="button"
        accessibilityLabel="Chạm để vào ứng dụng ngay"
        style={styles.pressFill}
      >
        {/* WORLD 1: INSTRUMENT / METRO / TRANSIT */}
        {world === 'instrument' && (
          <View style={styles.centerCol}>
            <Animated.View
              style={{
                opacity: stage.interpolate({ inputRange: [0, 0.4, 1], outputRange: [0.3, 1, 1] }),
                transform: [
                  {
                    scale: stage.interpolate({ inputRange: [0, 1], outputRange: [0.9, 1] }),
                  },
                ],
                alignItems: 'center',
                gap: 12,
              }}
            >
              <LumiBrandMark size={50} />
              <Text style={[styles.heroWord, { color: '#F7F6F0' }]}>{title}</Text>
              <View style={styles.vuTrack}>
                <Animated.View
                  style={[
                    styles.vuFill,
                    {
                      backgroundColor:
                        layoutMode === 'metro'
                          ? '#FF5400'
                          : layoutMode === 'transit'
                            ? '#22C55E'
                            : '#D4FF00',
                      transform: [
                        {
                          scaleX: stage.interpolate({
                            inputRange: [0, 1],
                            outputRange: [0.08, 1],
                          }),
                        },
                      ],
                    },
                  ]}
                />
              </View>
              <Text style={[styles.codeSub, { color: 'rgba(247,246,240,0.72)' }]}>
                {layoutMode === 'transit'
                  ? `SHINKANSEN LINE // v${APP_VERSION} · B${APP_BUILD_NUMBER}`
                  : layoutMode === 'metro'
                    ? `METRO GRID // v${APP_VERSION} · B${APP_BUILD_NUMBER}`
                    : `SYS.BOOT // v${APP_VERSION} · B${APP_BUILD_NUMBER}`}
              </Text>
            </Animated.View>
          </View>
        )}

        {/* WORLD 2: KINFOLK EDITORIAL / APPLE LIQUID GLASS */}
        {world === 'editorial' && (
          <View style={styles.centerCol}>
            <Animated.View
              style={[
                styles.editorialFrame,
                {
                  borderColor:
                    layoutMode === 'kinfolk'
                      ? 'rgba(31,28,24,0.18)'
                      : 'rgba(15,23,42,0.12)',
                  backgroundColor:
                    layoutMode === 'kinfolk'
                      ? 'rgba(255,253,248,0.82)'
                      : 'rgba(255,255,255,0.88)',
                  opacity: stage.interpolate({ inputRange: [0, 0.45, 1], outputRange: [0.25, 1, 1] }),
                  transform: [
                    {
                      translateY: stage.interpolate({ inputRange: [0, 1], outputRange: [10, 0] }),
                    },
                  ],
                },
              ]}
            >
              {/* Specular light sweep */}
              <Animated.View
                pointerEvents="none"
                style={[
                  styles.specularBeam,
                  {
                    transform: [
                      {
                        translateX: stage.interpolate({
                          inputRange: [0, 1],
                          outputRange: [-150, 170],
                        }),
                      },
                      { rotate: '18deg' },
                    ],
                  },
                ]}
              />
              <LumiBrandMark size={44} />
              <Text style={[styles.heroWord, { color: '#181715', letterSpacing: 1.5 }]}>
                {title}
              </Text>
              <View
                style={{
                  width: 44,
                  height: 1,
                  backgroundColor: 'rgba(24,23,21,0.25)',
                }}
              />
              <Text style={[styles.codeSub, { color: '#615D55' }]}>
                {layoutMode === 'kinfolk'
                  ? `EDITION v${APP_VERSION} · ISSUE ${APP_BUILD_NUMBER}`
                  : `LIQUID GLASS · v${APP_VERSION} (${APP_BUILD_NUMBER})`}
              </Text>
            </Animated.View>
          </View>
        )}

        {/* WORLD 3: 35MM DARKROOM LEICA 6-BLADE APERTURE */}
        {world === 'darkroom' && (
          <View style={styles.centerCol}>
            {/* Rangefinder corner marks */}
            <View style={[styles.cropCorner, { top: 88, left: 28, borderTopWidth: 1.5, borderLeftWidth: 1.5 }]} />
            <View style={[styles.cropCorner, { top: 88, right: 28, borderTopWidth: 1.5, borderRightWidth: 1.5 }]} />
            <View style={[styles.cropCorner, { bottom: 88, left: 28, borderBottomWidth: 1.5, borderLeftWidth: 1.5 }]} />
            <View style={[styles.cropCorner, { bottom: 88, right: 28, borderBottomWidth: 1.5, borderRightWidth: 1.5 }]} />

            <Animated.View
              style={{
                alignItems: 'center',
                justifyContent: 'center',
                transform: [
                  {
                    scale: stage.interpolate({
                      inputRange: [0, 0.7, 1],
                      outputRange: [0.74, 1.04, 1.32],
                    }),
                  },
                  {
                    rotate: stage.interpolate({
                      inputRange: [0, 1],
                      outputRange: ['0deg', '30deg'],
                    }),
                  },
                ],
              }}
            >
              <Svg width={132} height={132} viewBox="0 0 132 132">
                <Circle
                  cx={66}
                  cy={66}
                  r={58}
                  stroke="rgba(255,180,67,0.42)"
                  strokeWidth={1.3}
                  fill="none"
                />
                <Polygon
                  points="66,22 104,44 104,88 66,110 28,88 28,44"
                  stroke="#CC2434"
                  strokeWidth={1.8}
                  fill="none"
                />
                <Circle
                  cx={66}
                  cy={66}
                  r={18}
                  stroke="rgba(255,255,255,0.65)"
                  strokeWidth={1.2}
                  fill="none"
                />
              </Svg>
            </Animated.View>

            <Text style={[styles.heroWord, { color: '#F5F2EB', marginTop: 10 }]}>{title}</Text>
            <Text style={[styles.codeSub, { color: '#F59E0B', marginTop: 4 }]}>
              {`35MM · ISO 400 · FW v${APP_VERSION} // B${APP_BUILD_NUMBER}`}
            </Text>
          </View>
        )}

        {/* WORLD 4: THERMAL RECEIPT PAPER FEED */}
        {world === 'receipt' && (
          <View style={styles.centerCol}>
            <View style={styles.printerSlot} />
            <Animated.View
              style={[
                styles.receiptSlip,
                {
                  transform: [
                    {
                      translateY: stage.interpolate({
                        inputRange: [0, 0.72, 1],
                        outputRange: [54, -4, -18],
                      }),
                    },
                  ],
                },
              ]}
            >
              <Text style={[styles.codeSub, { color: '#1C201C', fontSize: 10 }]}>
                *** VAULT REGISTER ***
              </Text>
              <View style={styles.receiptDash} />
              <Text style={[styles.heroWord, { color: '#111411', fontSize: 22 }]}>{title}</Text>
              <Text style={[styles.codeSub, { color: '#4B524B' }]}>
                {`FIRMWARE v${APP_VERSION} · B${APP_BUILD_NUMBER}`}
              </Text>
              <View style={styles.receiptDash} />
              <Text style={[styles.codeSub, { color: '#12803B' }]}>STATUS .......... READY</Text>
            </Animated.View>
          </View>
        )}

        {/* WORLD 5: AWAKENED RPG (#8 TOJI / #9 JINWOO / #10 BATMAN + CUSTOM HERO AURA) */}
        {world === 'awakened' && animePalette && (
          <View style={styles.centerCol}>
            <Animated.View
              pointerEvents="none"
              style={[
                StyleSheet.absoluteFill,
                { backgroundColor: animePalette.flashColor, opacity: flash },
              ]}
            />
            <Animated.View
              style={{
                alignItems: 'center',
                justifyContent: 'center',
                transform: [
                  {
                    rotate: stage.interpolate({
                      inputRange: [0, 1],
                      outputRange: ['-18deg', '28deg'],
                    }),
                  },
                  {
                    scale: stage.interpolate({
                      inputRange: [0, 1],
                      outputRange: [0.84, 1.18],
                    }),
                  },
                ],
              }}
            >
              <Svg width={154} height={154} viewBox="0 0 154 154">
                <Circle
                  cx={77}
                  cy={77}
                  r={68}
                  stroke={animePalette.auraOuter}
                  strokeOpacity={0.62}
                  strokeWidth={1.5}
                  strokeDasharray="6 5"
                  fill="none"
                />
                <Circle
                  cx={77}
                  cy={77}
                  r={50}
                  stroke={animePalette.secondary}
                  strokeOpacity={0.85}
                  strokeWidth={1.5}
                  fill="none"
                />
                <G opacity={0.7}>
                  <Line x1={77} y1={9} x2={77} y2={27} stroke={animePalette.secondary} strokeWidth={1.6} />
                  <Line x1={77} y1={127} x2={77} y2={145} stroke={animePalette.secondary} strokeWidth={1.6} />
                  <Line x1={9} y1={77} x2={27} y2={77} stroke={animePalette.secondary} strokeWidth={1.6} />
                  <Line x1={127} y1={77} x2={145} y2={77} stroke={animePalette.secondary} strokeWidth={1.6} />
                </G>
              </Svg>
            </Animated.View>

            <View
              style={[
                styles.systemPlate,
                {
                  borderColor: animePalette.borderGlow,
                  backgroundColor: 'rgba(6,8,16,0.78)',
                },
              ]}
            >
              <Text style={[styles.codeSub, { color: animePalette.secondary }]}>
                {layoutMode === 'slayer'
                  ? `[ GOTHAM BATCOMPUTER · v${APP_VERSION} ]`
                  : layoutMode === 'jujutsu'
                    ? `[ HEAVENLY PACT · v${APP_VERSION} ]`
                    : `[ SYSTEM v${APP_VERSION} · ONLINE ]`}
              </Text>
              <Text style={[styles.heroWord, { color: '#FFFFFF', fontSize: 22 }]}>{title}</Text>
            </View>
          </View>
        )}

        {/* UNIVERSAL BOTTOM FIRMWARE / VERSION STAMP */}
        <View style={styles.footerStamp}>
          <Text
            style={[
              styles.footerTxt,
              {
                color:
                  world === 'editorial'
                    ? 'rgba(24,23,21,0.56)'
                    : 'rgba(255,255,255,0.62)',
              },
            ]}
          >
            {formatVersionStamp('full')}
          </Text>
        </View>
      </Pressable>
    </Animated.View>
  );
};

const styles = StyleSheet.create({
  overlay: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    zIndex: 999,
    elevation: 40,
  },
  pressFill: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  centerCol: {
    flex: 1,
    width: '100%',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 24,
  },
  heroWord: {
    fontFamily: DISPLAY_BLACK,
    fontSize: 25,
    letterSpacing: 0.8,
  },
  codeSub: {
    fontFamily: MONO,
    fontSize: 10.5,
    letterSpacing: 0.9,
  },
  vuTrack: {
    width: 152,
    height: 6,
    borderRadius: 3,
    backgroundColor: 'rgba(255,255,255,0.14)',
    overflow: 'hidden',
  },
  vuFill: {
    width: '100%',
    height: '100%',
    borderRadius: 3,
  },
  editorialFrame: {
    paddingVertical: 28,
    paddingHorizontal: 34,
    borderRadius: 26,
    borderWidth: 1,
    alignItems: 'center',
    gap: 10,
    overflow: 'hidden',
  },
  specularBeam: {
    position: 'absolute',
    top: -40,
    bottom: -40,
    width: 48,
    backgroundColor: 'rgba(255,255,255,0.55)',
  },
  cropCorner: {
    position: 'absolute',
    width: 18,
    height: 18,
    borderColor: 'rgba(245,158,11,0.52)',
  },
  printerSlot: {
    width: 244,
    height: 8,
    borderRadius: 4,
    backgroundColor: '#050706',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.16)',
    marginBottom: -4,
  },
  receiptSlip: {
    width: 226,
    backgroundColor: '#FAFBF8',
    paddingVertical: 16,
    paddingHorizontal: 16,
    alignItems: 'center',
    gap: 7,
    borderBottomLeftRadius: 6,
    borderBottomRightRadius: 6,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.45,
    shadowRadius: 16,
    elevation: 10,
  },
  receiptDash: {
    width: '100%',
    borderBottomWidth: 1,
    borderStyle: 'dashed',
    borderColor: 'rgba(28,32,28,0.28)',
    marginVertical: 2,
  },
  systemPlate: {
    marginTop: 12,
    paddingVertical: 10,
    paddingHorizontal: 18,
    borderRadius: 14,
    borderWidth: 1.2,
    alignItems: 'center',
    gap: 3,
  },
  footerStamp: {
    paddingBottom: 34,
    alignItems: 'center',
  },
  footerTxt: {
    fontFamily: MONO,
    fontSize: 10,
    letterSpacing: 1.1,
  },
});
