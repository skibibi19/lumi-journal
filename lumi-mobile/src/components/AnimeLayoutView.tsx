import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Animated,
  Easing,
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  type ImageSourcePropType,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import * as Haptics from 'expo-haptics';
import { Ionicons } from '@expo/vector-icons';
import {
  MEAL_META,
  SPORT_META,
  type DaySplitPlan,
  type DiaryEntry,
  type EntryType,
  type LogEntry,
  type StrengthSession,
  type UserSettings,
} from '../types';
import {
  formatDateKey,
  formatReadableDate,
  formatTime,
  shiftDateKey,
} from '../lib/dateUtils';
import type { DailyTargets } from '../lib/tdee';
import { playSound } from '../lib/soundEngine';
import { DISPLAY, DISPLAY_BLACK, MONO, SANS, SANS_BOLD } from '../theme';
import { SlidingSegmented } from './SlidingSegmented';
import { EntryVisual } from './EntryVisual';

export type AnimeLayoutId = 'jujutsu' | 'clover' | 'slayer';

interface CharacterThemeConfig {
  id: AnimeLayoutId;
  code: string;
  tagline: string;
  heroImg: ImageSourcePropType;
  bgImg?: ImageSourcePropType;
  midBackImg?: ImageSourcePropType; // moon (Toji) / rune circle (Jinwoo)
  midChainImg?: ImageSourcePropType; // parallax swaying chain (Toji)
  heroStyle: { width: number; height: number; right: number; bottom: number };
  cardGrad: [string, string];
  auraOuter: string;
  auraInner: string;
  auraWisp: string;
  borderGlow: string;
  primary: string;
  onPrimary: string;
  secondary: string;
  onSecondary: string;
  xpFill: string;
  ranks: string[];
  badgeIcon: keyof typeof Ionicons.glyphMap;
  hasRain?: boolean;
  hasLightning?: boolean;
  spinMidBack?: boolean;
}

const CHARACTER_CONFIG: Record<AnimeLayoutId, CharacterThemeConfig> = {
  jujutsu: {
    id: 'jujutsu',
    code: 'TOJI // JUJUTSU KAISEN',
    tagline: '伏黒甚爾 · Thiên Nghịch Mâu',
    heroImg: require('../../assets/anime/toji_hero.png'),
    midBackImg: require('../../assets/anime/toji_moon.png'),
    midChainImg: require('../../assets/anime/toji_chain.png'),
    heroStyle: { width: 146, height: 214, right: -4, bottom: -6 },
    cardGrad: ['#100E22', '#06060D'],
    auraOuter: '#7C5CFF',
    auraInner: '#C4B5FD',
    auraWisp: '#00E5FF',
    borderGlow: 'rgba(139,92,246,0.68)',
    primary: '#6D4AFF',
    onPrimary: '#FFFFFF',
    secondary: '#C4B5FD',
    onSecondary: '#140B2D',
    xpFill: '#00E5FF',
    ranks: ['GRADE 4', 'GRADE 3', 'GRADE 2', 'GRADE 1', 'HEAVENLY PACT'],
    badgeIcon: 'infinite-outline',
  },
  clover: {
    id: 'clover',
    code: 'SYSTEM // SOLO LEVELING',
    tagline: 'Sung Jinwoo · Arise!',
    heroImg: require('../../assets/anime/jinwoo_hero.png'),
    bgImg: require('../../assets/anime/jinwoo_bg.jpg'),
    midBackImg: require('../../assets/anime/jinwoo_ring.png'),
    heroStyle: { width: 146, height: 216, right: -4, bottom: -8 },
    cardGrad: ['#0D1029', '#050612'],
    auraOuter: '#5D3CFF',
    auraInner: '#38BDF8',
    auraWisp: '#A78BFA',
    borderGlow: 'rgba(56,189,248,0.68)',
    primary: '#5B3EFF',
    onPrimary: '#FFFFFF',
    secondary: '#38BDF8',
    onSecondary: '#03131E',
    xpFill: '#00E5FF',
    ranks: ['E-RANK', 'C-RANK', 'A-RANK', 'S-RANK', 'SHADOW MONARCH'],
    badgeIcon: 'flash-outline',
    spinMidBack: true,
  },
  slayer: {
    id: 'slayer',
    code: 'GOTHAM // THE BATMAN',
    tagline: 'Vengeance · Stand in Red',
    heroImg: require('../../assets/anime/batman_hero.png'),
    bgImg: require('../../assets/anime/batman_bg.jpg'),
    heroStyle: { width: 204, height: 204, right: -24, bottom: -2 },
    cardGrad: ['#3A0508', '#0C0203'],
    auraOuter: '#DC2626',
    auraInner: '#FF4545',
    auraWisp: '#FCA5A5',
    borderGlow: 'rgba(239,68,68,0.72)',
    primary: '#B91C1C',
    onPrimary: '#FFFFFF',
    secondary: '#FF4D4D',
    onSecondary: '#1C0303',
    xpFill: '#EF4444',
    ranks: ['DRIFTER', 'VIGILANTE', 'DETECTIVE', 'DARK KNIGHT', 'VENGEANCE'],
    badgeIcon: 'moon-outline',
    hasRain: true,
    hasLightning: true,
  },
};

export interface AnimeLayoutViewProps {
  layoutMode: AnimeLayoutId;
  selectedDate: string;
  onChangeDate: (date: string) => void;
  allEntries: LogEntry[];
  dayEntries: LogEntry[];
  diary?: DiaryEntry;
  diariesCount: number;
  strengthSessions: StrengthSession[];
  settings: UserSettings;
  eaten: number;
  burned: number;
  protein: number;
  carbs: number;
  fat: number;
  targets: DailyTargets;
  todayPlan?: DaySplitPlan;
  onOpenStrengthToday: () => void;
  onOpenCapture: (type: EntryType) => void;
  onEditEntry: (entry: LogEntry) => void;
  onGoToDiary: () => void;
}

type MissionFilter = 'all' | 'meal' | 'workout' | 'moment';

const HERO_EMBERS = [
  { right: 16, size: 4, dur: 2900, delay: 0, dx: 8 },
  { right: 48, size: 3, dur: 3400, delay: 600, dx: -10 },
  { right: 80, size: 4, dur: 2600, delay: 1100, dx: 12 },
  { right: 110, size: 3, dur: 3200, delay: 1700, dx: -8 },
  { right: 132, size: 4, dur: 3600, delay: 2100, dx: 6 },
  { right: 32, size: 3, dur: 3000, delay: 2500, dx: -12 },
];

const RAIN_DROPS = [
  { right: 10, len: 28, dur: 680, delay: 0 },
  { right: 36, len: 36, dur: 560, delay: 180 },
  { right: 64, len: 24, dur: 740, delay: 320 },
  { right: 92, len: 32, dur: 610, delay: 90 },
  { right: 120, len: 40, dur: 520, delay: 420 },
  { right: 152, len: 26, dur: 690, delay: 240 },
  { right: 186, len: 34, dur: 590, delay: 500 },
  { right: 224, len: 30, dur: 650, delay: 140 },
];

const HeroEmber: React.FC<{
  right: number;
  size: number;
  dur: number;
  delay: number;
  dx: number;
  color: string;
}> = ({ right, size, dur, delay, dx, color }) => {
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
        bottom: 14,
        right,
        width: size,
        height: size,
        borderRadius: size / 2,
        backgroundColor: color,
        opacity: p.interpolate({
          inputRange: [0, 0.2, 0.8, 1],
          outputRange: [0, 0.95, 0.5, 0],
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

const GothamRainStreak: React.FC<{
  right: number;
  len: number;
  dur: number;
  delay: number;
}> = ({ right, len, dur, delay }) => {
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
        backgroundColor: 'rgba(255,220,220,0.48)',
        opacity: p.interpolate({
          inputRange: [0, 0.15, 0.85, 1],
          outputRange: [0, 0.65, 0.55, 0],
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

export const AnimeLayoutView: React.FC<AnimeLayoutViewProps> = ({
  layoutMode,
  selectedDate,
  onChangeDate,
  allEntries,
  dayEntries,
  diary,
  diariesCount,
  strengthSessions,
  settings,
  eaten,
  burned,
  protein,
  carbs,
  fat,
  targets,
  todayPlan,
  onOpenStrengthToday,
  onOpenCapture,
  onEditEntry,
  onGoToDiary,
}) => {
  const cfg = CHARACTER_CONFIG[layoutMode];
  const [filter, setFilter] = useState<MissionFilter>('all');

  // REAL RPG stats derived from user's Vault data
  const rpg = useMemo(() => {
    const activeDates = new Set(allEntries.map((e) => e.date));
    let streak = 0;
    const today = formatDateKey(new Date());
    let cursor = today;
    for (let i = 0; i < 66; i++) {
      if (activeDates.has(cursor)) {
        streak++;
        cursor = shiftDateKey(cursor, -1);
      } else if (i === 0) {
        cursor = shiftDateKey(cursor, -1);
      } else {
        break;
      }
    }

    const totalMeals = allEntries.filter((e) => e.type === 'meal').length;
    const totalWorkouts = allEntries.filter((e) => e.type === 'workout').length;
    const totalMoments = allEntries.filter((e) => e.type === 'moment').length;
    const totalPRs = strengthSessions.reduce(
      (s, ss) =>
        s +
        (Array.isArray(ss.exercises) ? ss.exercises : []).reduce(
          (es, ex) =>
            es +
            (Array.isArray(ex.sets) ? ex.sets.filter((st) => st.isPR).length : 0),
          0
        ),
      0
    );

    const totalXP =
      totalMeals * 25 +
      totalWorkouts * 80 +
      diariesCount * 50 +
      totalMoments * 15 +
      totalPRs * 120;
    const todayXP =
      dayEntries.filter((e) => e.type === 'meal').length * 25 +
      dayEntries.filter((e) => e.type === 'workout').length * 80 +
      (diary ? 50 : 0) +
      dayEntries.filter((e) => e.type === 'moment').length * 15;

    const xpPerLevel = 250;
    const level = Math.max(1, Math.floor(totalXP / xpPerLevel) + 1);
    const levelXP = totalXP % xpPerLevel;
    const xpToNext = xpPerLevel - levelXP;
    const filledSegs = Math.max(1, Math.min(10, Math.round((levelXP / xpPerLevel) * 10)));
    const rank = cfg.ranks[Math.min(cfg.ranks.length - 1, Math.floor((level - 1) / 3))];
    const kcalPct = Math.round((eaten / Math.max(1, targets.effectiveCalories)) * 100);

    return {
      streak,
      trophies: totalWorkouts + totalPRs,
      totalXP,
      todayXP,
      level,
      xpToNext,
      filledSegs,
      rank,
      stats: [
        { code: 'CON', val: Math.min(99, Math.max(1, Math.round(totalMeals / 2) + (kcalPct >= 60 && kcalPct <= 115 ? 2 : 0))), color: cfg.secondary },
        { code: 'FOC', val: Math.min(99, Math.max(1, diariesCount + (diary ? 1 : 0))), color: cfg.auraInner },
        { code: 'DIS', val: Math.min(99, Math.max(1, streak)), color: '#FBBF24' },
        { code: 'STR', val: Math.min(99, Math.max(1, totalWorkouts + totalPRs)), color: '#FB7185' },
        { code: 'WIS', val: Math.min(99, Math.max(1, Math.round(totalMoments / 2) + Math.min(10, diariesCount))), color: '#38BDF8' },
      ],
    };
  }, [allEntries, dayEntries, diary, diariesCount, strengthSessions, eaten, targets.effectiveCalories, cfg.ranks, cfg.secondary, cfg.auraInner]);

  // 60fps native-driver live Wallpaper Engine scene animations
  const auraPulse = useRef(new Animated.Value(0)).current;
  const ringSpin = useRef(new Animated.Value(0)).current;
  const heroFloat = useRef(new Animated.Value(0)).current;
  const chainSway = useRef(new Animated.Value(0)).current;
  const lightning = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const pLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(auraPulse, {
          toValue: 1,
          duration: 2100,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
        Animated.timing(auraPulse, {
          toValue: 0,
          duration: 2100,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
      ])
    );
    const fLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(heroFloat, {
          toValue: 1,
          duration: 2600,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
        Animated.timing(heroFloat, {
          toValue: 0,
          duration: 2600,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
      ])
    );
    const cLoop = Animated.loop(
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
    );
    const rLoop = cfg.spinMidBack
      ? Animated.loop(
          Animated.timing(ringSpin, {
            toValue: 1,
            duration: 18000,
            easing: Easing.linear,
            useNativeDriver: true,
          })
        )
      : null;
    const lLoop = cfg.hasLightning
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
    cLoop.start();
    rLoop?.start();
    lLoop?.start();
    return () => {
      pLoop.stop();
      fLoop.stop();
      cLoop.stop();
      rLoop?.stop();
      lLoop?.stop();
    };
  }, [auraPulse, ringSpin, heroFloat, chainSway, lightning, cfg.spinMidBack, cfg.hasLightning]);

  const filteredMissions = useMemo(() => {
    if (filter === 'all') return dayEntries;
    return dayEntries.filter((e) => e.type === filter);
  }, [dayEntries, filter]);

  const isToday = selectedDate === formatDateKey(new Date());

  return (
    <ScrollView
      style={styles.root}
      contentContainerStyle={styles.content}
      showsVerticalScrollIndicator={false}
    >
      {/* Top RPG Status Strip */}
      <View style={styles.statusRow}>
        <View style={styles.statusPillGroup}>
          <View style={[styles.statPill, { borderColor: `${cfg.auraOuter}77` }]}>
            <Text style={{ fontSize: 11 }}>🔥</Text>
            <Text style={[styles.statPillTxt, { color: '#FFFFFF' }]}>{rpg.streak}</Text>
          </View>
          <View style={[styles.statPill, { borderColor: `${cfg.secondary}66` }]}>
            <Text style={{ fontSize: 11 }}>🏆</Text>
            <Text style={[styles.statPillTxt, { color: '#FFFFFF' }]}>{rpg.trophies}</Text>
          </View>
          <View style={[styles.statPill, { borderColor: `${cfg.xpFill}77` }]}>
            <Text style={{ fontSize: 11, color: cfg.xpFill }}>✦</Text>
            <Text style={[styles.statPillTxt, { color: cfg.xpFill }]}>
              {rpg.totalXP.toLocaleString('en-US')}
            </Text>
          </View>
        </View>

        <View style={[styles.calBadge, { backgroundColor: `${cfg.primary}30`, borderColor: cfg.primary }]}>
          <Text style={{ fontFamily: MONO, fontSize: 9.5, color: '#FFFFFF' }}>
            {eaten.toLocaleString('en-US')} / {targets.effectiveCalories.toLocaleString('en-US')} KCAL
          </Text>
        </View>
      </View>

      {/* Bold DAY Counter + Date Keys */}
      <View style={styles.dayHeader}>
        <Pressable
          onPress={() => {
            if (!isToday) {
              Haptics.selectionAsync();
              playSound('switch');
              onChangeDate(formatDateKey(new Date()));
            }
          }}
          style={{ flex: 1 }}
        >
          <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 6 }}>
            <Text style={styles.dayBig} allowFontScaling={false}>
              DAY {Math.max(1, rpg.streak || 1)}
            </Text>
            <Text style={styles.dayCap}>/ 66</Text>
            {!isToday && (
              <Text style={[styles.dayReset, { color: cfg.secondary }]}>↺ HÔM NAY</Text>
            )}
          </View>
          <Text style={[styles.daySub, { color: cfg.secondary }]}>
            {cfg.code} · {formatReadableDate(selectedDate).toUpperCase()}
          </Text>
        </Pressable>

        <View style={{ flexDirection: 'row', gap: 6 }}>
          <Pressable
            onPress={() => {
              Haptics.selectionAsync();
              playSound('tap');
              onChangeDate(shiftDateKey(selectedDate, -1));
            }}
            style={[styles.dateKey, { borderColor: cfg.borderGlow }]}
          >
            <Ionicons name="chevron-back" size={16} color="#FFFFFF" />
          </Pressable>
          <Pressable
            onPress={() => {
              Haptics.selectionAsync();
              playSound('tap');
              onChangeDate(shiftDateKey(selectedDate, 1));
            }}
            style={[styles.dateKey, { borderColor: cfg.borderGlow }]}
          >
            <Ionicons name="chevron-forward" size={16} color="#FFFFFF" />
          </Pressable>
        </View>
      </View>

      {/* =========================================================
          MULTI-LAYER LIVE WALLPAPER ENGINE HERO CARD
          ========================================================= */}
      <LinearGradient
        colors={cfg.cardGrad}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={[
          styles.heroCard,
          { borderColor: cfg.borderGlow, shadowColor: cfg.auraOuter },
        ]}
      >
        {/* Layer 1: Optional atmospheric Wallpaper Engine background (Jinwoo / Batman) */}
        {cfg.bgImg ? (
          <Animated.Image
            source={cfg.bgImg}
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

        {/* Left scrim so HUD text stays razor-sharp over crimson rain / purple energy */}
        <LinearGradient
          colors={[
            layoutMode === 'slayer' ? 'rgba(18,2,4,0.92)' : 'rgba(6,6,14,0.92)',
            layoutMode === 'slayer' ? 'rgba(26,4,6,0.68)' : 'rgba(6,6,14,0.62)',
            'rgba(0,0,0,0.08)',
          ]}
          start={{ x: 0, y: 0.5 }}
          end={{ x: 1, y: 0.5 }}
          style={StyleSheet.absoluteFill}
        />

        {/* Layer 2: Breathing Aura Glow behind character */}
        <Animated.View
          pointerEvents="none"
          style={[
            styles.auraGlow,
            {
              backgroundColor: cfg.auraOuter,
              opacity: auraPulse.interpolate({
                inputRange: [0, 1],
                outputRange: [0.22, 0.46],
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

        {/* Layer 3: Mid-back Layer — Purple Moon + Kanji (Toji) OR Spinning Rune Circle (Jinwoo) */}
        {cfg.midBackImg ? (
          <Animated.Image
            source={cfg.midBackImg}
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
                transform: cfg.spinMidBack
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

        {/* Layer 4: Swaying Parallax Chains (Toji scene.pkg!) */}
        {cfg.midChainImg ? (
          <Animated.Image
            source={cfg.midChainImg}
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

        {/* Layer 5: Real Transparent Character Silhouette (Toji / Jinwoo / Batman!) */}
        <Animated.View
          pointerEvents="none"
          style={[
            styles.heroImgWrap,
            {
              width: cfg.heroStyle.width,
              height: cfg.heroStyle.height,
              right: cfg.heroStyle.right,
              bottom: cfg.heroStyle.bottom,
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
            source={cfg.heroImg}
            resizeMode="contain"
            style={{ width: cfg.heroStyle.width, height: cfg.heroStyle.height }}
          />
        </Animated.View>

        {/* Layer 6: Diagonal Gotham Rain (Batman) + Lightning Flash OR Rising Energy Embers */}
        {cfg.hasRain ? (
          RAIN_DROPS.map((rd, i) => (
            <GothamRainStreak key={i} right={rd.right} len={rd.len} dur={rd.dur} delay={rd.delay} />
          ))
        ) : (
          HERO_EMBERS.map((e, idx) => (
            <HeroEmber
              key={idx}
              right={e.right}
              size={e.size}
              dur={e.dur}
              delay={e.delay}
              dx={e.dx}
              color={idx % 2 === 0 ? cfg.auraInner : cfg.auraWisp}
            />
          ))
        )}

        {cfg.hasLightning ? (
          <Animated.View
            pointerEvents="none"
            style={[
              StyleSheet.absoluteFill,
              { backgroundColor: '#FFE5E5', opacity: lightning },
            ]}
          />
        ) : null}

        {/* Subtle bottom feather into card edge */}
        <LinearGradient
          colors={['transparent', 'rgba(5,5,8,0.65)']}
          style={styles.portraitFadeBottom}
        />

        {/* LEFT RPG HUD STATS */}
        <View style={styles.heroLeft}>
          <Text style={styles.heroName} numberOfLines={1}>
            {settings.name || 'Vault Hero'}
          </Text>

          <View style={styles.lvRow}>
            <Text style={[styles.lvPrefix, { color: cfg.secondary }]}>LV</Text>
            <Text style={styles.lvGiant} allowFontScaling={false}>
              {rpg.level}
            </Text>
          </View>

          {/* 10-Segment Glowing XP Gauge */}
          <View style={styles.xpBarRow}>
            {Array.from({ length: 10 }).map((_, i) => (
              <View
                key={i}
                style={[
                  styles.xpSeg,
                  {
                    backgroundColor:
                      i < rpg.filledSegs ? cfg.xpFill : 'rgba(255,255,255,0.16)',
                  },
                ]}
              />
            ))}
          </View>

          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
            <Text style={styles.xpHint}>{rpg.xpToNext} XP to Lvl {rpg.level + 1}</Text>
            <View style={[styles.xpTodayPill, { backgroundColor: `${cfg.primary}44`, borderColor: cfg.primary }]}>
              <Text style={{ fontFamily: MONO, fontSize: 9, color: '#FFFFFF' }}>
                +{rpg.todayXP} today
              </Text>
            </View>
          </View>

          <View style={styles.attrRow}>
            {rpg.stats.map((st) => (
              <View key={st.code} style={styles.attrItem}>
                <Text style={styles.attrCode}>{st.code}</Text>
                <Text style={[styles.attrVal, { color: st.color }]}>{st.val}</Text>
              </View>
            ))}
          </View>

          <View style={styles.heroFooterRow}>
            <View style={[styles.rankBadge, { backgroundColor: 'rgba(0,0,0,0.68)', borderColor: cfg.secondary }]}>
              <Ionicons name={cfg.badgeIcon} size={11} color={cfg.secondary} />
              <Text style={[styles.rankTxt, { color: cfg.secondary }]}>{rpg.rank}</Text>
            </View>
            <Pressable
              onPress={() => {
                Haptics.selectionAsync();
                playSound('tap');
                onGoToDiary();
              }}
              style={[styles.diaryChip, { backgroundColor: 'rgba(255,255,255,0.12)' }]}
            >
              <Ionicons name="book-outline" size={11} color="#FFFFFF" />
              <Text style={{ fontFamily: MONO, fontSize: 9, color: '#FFFFFF' }}>
                {diary ? 'SỬA SỔ' : 'VIẾT SỔ'}
              </Text>
            </Pressable>
          </View>
        </View>
      </LinearGradient>

      {/* Compact P/C/F Energy Bars */}
      <View style={[styles.macroStrip, { borderColor: `${cfg.borderGlow}55` }]}>
        {[
          { k: 'ĐẠM', v: protein, g: targets.proteinGoal, c: cfg.secondary },
          { k: 'CARB', v: carbs, g: targets.carbsGoal, c: cfg.auraOuter },
          { k: 'BÉO', v: fat, g: targets.fatGoal, c: cfg.xpFill },
          { k: 'ĐỐT', v: burned, g: Math.max(300, burned), c: '#34D399' },
        ].map((m) => {
          const pct = Math.min(100, Math.round((m.v / Math.max(1, m.g)) * 100));
          return (
            <View key={m.k} style={styles.macroCell}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                <Text style={styles.macroLbl}>{m.k}</Text>
                <Text style={[styles.macroNum, { color: m.c }]}>
                  {m.k === 'ĐỐT' ? `+${m.v}` : `${m.v}g`}
                </Text>
              </View>
              <View style={styles.macroTrack}>
                <View style={[styles.macroFill, { width: `${pct}%`, backgroundColor: m.c }]} />
              </View>
            </View>
          );
        })}
      </View>

      {/* Mission Filter Bar + Quick Add */}
      <View style={styles.missionToolbar}>
        <SlidingSegmented
          options={[
            { key: 'all', label: `Tất cả ${dayEntries.length}` },
            { key: 'meal', label: 'Món' },
            { key: 'workout', label: 'Tập' },
            { key: 'moment', label: 'Ảnh' },
          ]}
          value={filter}
          onChange={setFilter}
          trackBg="rgba(255,255,255,0.08)"
          trackBorder="rgba(255,255,255,0.18)"
          pillBg={cfg.secondary}
          activeColor={cfg.onSecondary}
          inactiveColor="rgba(255,255,255,0.74)"
          fontFamily={SANS_BOLD}
          fontSize={11}
          height={36}
          radius={12}
          style={{ flex: 1 }}
        />
        <Pressable
          onPress={() => {
            Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
            playSound('capture');
            onOpenCapture(filter === 'workout' ? 'workout' : filter === 'moment' ? 'moment' : 'meal');
          }}
          style={[styles.addMissionBtn, { backgroundColor: cfg.primary, borderColor: cfg.secondary }]}
        >
          <Ionicons name="add" size={20} color={cfg.onPrimary} />
        </Pressable>
      </View>

      {/* Pinned Daily Quest (Today's Workout Plan) */}
      {todayPlan && todayPlan.type !== 'rest' && (
        <Pressable
          onPress={() => {
            Haptics.selectionAsync();
            playSound('switch');
            onOpenStrengthToday();
          }}
          style={[styles.questCard, { borderColor: cfg.borderGlow }]}
        >
          <LinearGradient
            colors={[`${cfg.primary}3E`, 'rgba(10,10,16,0.92)']}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={styles.questInner}
          >
            <View style={{ flex: 1, gap: 4 }}>
              <View style={[styles.questBadge, { backgroundColor: cfg.secondary }]}>
                <Text style={{ fontFamily: MONO, fontSize: 9, color: cfg.onSecondary }}>
                  ★ DAILY QUEST
                </Text>
              </View>
              <Text style={styles.questTitle} numberOfLines={1}>
                {todayPlan.label}
              </Text>
              <Text style={styles.questMeta}>
                {todayPlan.type === 'strength'
                  ? `${todayPlan.exerciseIds.length} bài tập chuẩn · +80 XP`
                  : `${todayPlan.type.toUpperCase()} · +80 XP`}
              </Text>
            </View>
            <View style={[styles.checkBox, { borderColor: cfg.secondary }]}>
              <Ionicons name="flash" size={16} color={cfg.secondary} />
            </View>
          </LinearGradient>
        </Pressable>
      )}

      {/* Full-Bleed Mission Cards */}
      <View style={{ gap: 10 }}>
        {filteredMissions.length === 0 ? (
          <Pressable
            onPress={() => {
              playSound('capture');
              onOpenCapture('meal');
            }}
            style={[styles.emptyCard, { borderColor: `${cfg.borderGlow}66` }]}
          >
            <Ionicons name={cfg.badgeIcon} size={24} color={cfg.secondary} />
            <Text style={styles.emptyTitle}>Chưa có nhiệm vụ hoàn thành</Text>
            <Text style={styles.emptySub}>
              Chạm để ghi bữa ăn, buổi tập hoặc khoảnh khắc (+XP ngay!)
            </Text>
          </Pressable>
        ) : (
          filteredMissions.map((entry) => {
            const isWorkout = entry.type === 'workout';
            const isMeal = entry.type === 'meal';
            const metaLine = isMeal
              ? `P:${entry.macros?.protein ?? 0}g · C:${entry.macros?.carbs ?? 0}g · F:${entry.macros?.fat ?? 0}g · ${formatTime(entry.createdAt)}`
              : isWorkout
                ? [
                    SPORT_META[entry.workout?.sport ?? 'other'].short,
                    entry.workout?.durationMin ? `${entry.workout.durationMin}p` : '',
                    entry.workout?.distanceKm ? `${entry.workout.distanceKm}km` : '',
                    entry.workout?.pace ?? '',
                  ]
                    .filter(Boolean)
                    .join(' · ')
                : `${entry.location ? `${entry.location} · ` : ''}${formatTime(entry.createdAt)}`;
            const badgeText = isMeal
              ? `🔥 ${entry.calories ?? 0} kcal`
              : isWorkout
                ? `⚡ +${entry.workout?.caloriesBurned ?? entry.calories ?? 0} kcal`
                : '✦ SHOT';

            return (
              <Pressable
                key={entry.id}
                onPress={() => {
                  Haptics.selectionAsync();
                  playSound('tap');
                  onEditEntry(entry);
                }}
                style={[styles.missionCard, { borderColor: isWorkout ? cfg.secondary : 'rgba(255,255,255,0.16)' }]}
              >
                {entry.photoUri ? (
                  <View pointerEvents="none" style={StyleSheet.absoluteFill}>
                    <EntryVisual
                      entry={entry}
                      style={StyleSheet.absoluteFill}
                      emojiSize={30}
                    />
                  </View>
                ) : (
                  <LinearGradient
                    colors={[`${cfg.auraOuter}2E`, '#0C0C14']}
                    start={{ x: 1, y: 0 }}
                    end={{ x: 0, y: 1 }}
                    style={StyleSheet.absoluteFill}
                  />
                )}

                <LinearGradient
                  colors={[
                    'rgba(5,5,9,0.92)',
                    'rgba(5,5,9,0.74)',
                    'rgba(5,5,9,0.34)',
                  ]}
                  start={{ x: 0, y: 0.5 }}
                  end={{ x: 1, y: 0.5 }}
                  style={StyleSheet.absoluteFill}
                />

                <View style={styles.missionInner}>
                  <View style={{ flex: 1, gap: 4 }}>
                    <View style={styles.missionBadge}>
                      <Text style={{ fontFamily: MONO, fontSize: 9.5, color: '#FFFFFF' }}>
                        {badgeText}
                      </Text>
                    </View>
                    <Text style={styles.missionTitle} numberOfLines={1}>
                      {entry.title}
                    </Text>
                    <Text style={styles.missionMeta} numberOfLines={1}>
                      {metaLine}
                    </Text>
                  </View>

                  <View
                    style={[
                      styles.checkBoxDone,
                      {
                        backgroundColor: isWorkout
                          ? cfg.secondary
                          : isMeal
                            ? cfg.primary
                            : 'rgba(255,255,255,0.2)',
                      },
                    ]}
                  >
                    <Ionicons
                      name={isWorkout ? 'barbell' : isMeal ? 'checkmark' : 'aperture'}
                      size={16}
                      color={
                        isWorkout
                          ? cfg.onSecondary
                          : isMeal
                            ? cfg.onPrimary
                            : '#FFFFFF'
                      }
                    />
                  </View>
                </View>
              </Pressable>
            );
          })
        )}
      </View>

      <Text style={styles.footerTag}>
        {cfg.tagline.toUpperCase()} · {MEAL_META.lunch.icon} {dayEntries.length} MỤC HÔM NAY
      </Text>
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: 'transparent' },
  content: { paddingHorizontal: 14, paddingTop: 10, paddingBottom: 158, gap: 12 },

  statusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  statusPillGroup: { flexDirection: 'row', gap: 6 },
  statPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: 999,
    backgroundColor: 'rgba(15,15,22,0.86)',
    borderWidth: 1,
  },
  statPillTxt: { fontFamily: MONO, fontSize: 11, fontVariant: ['tabular-nums'] },
  calBadge: { paddingHorizontal: 9, paddingVertical: 5, borderRadius: 999, borderWidth: 1 },

  dayHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  dayBig: { fontFamily: DISPLAY_BLACK, fontSize: 28, lineHeight: 34, color: '#FFFFFF', letterSpacing: -0.6 },
  dayCap: { fontFamily: MONO, fontSize: 15, color: 'rgba(255,255,255,0.45)' },
  dayReset: { fontFamily: MONO, fontSize: 9.5, marginLeft: 4 },
  daySub: { fontFamily: MONO, fontSize: 9.5, letterSpacing: 1, marginTop: 1 },
  dateKey: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: 'rgba(255,255,255,0.08)',
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },

  heroCard: {
    borderRadius: 22,
    borderWidth: 1.5,
    overflow: 'hidden',
    position: 'relative',
    minHeight: 212,
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.48,
    shadowRadius: 22,
    elevation: 10,
  },
  auraGlow: {
    position: 'absolute',
    right: -2,
    top: 18,
    width: 162,
    height: 162,
    borderRadius: 81,
  },
  midBackImg: {
    position: 'absolute',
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
  portraitFadeBottom: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    height: 36,
  },
  heroLeft: {
    padding: 16,
    width: '60%',
    gap: 7,
    zIndex: 5,
  },
  heroName: { fontFamily: DISPLAY, fontSize: 16, color: '#FFFFFF', letterSpacing: -0.2 },
  lvRow: { flexDirection: 'row', alignItems: 'flex-end', gap: 5, marginTop: -2 },
  lvPrefix: { fontFamily: MONO, fontSize: 13, marginBottom: 8 },
  lvGiant: {
    fontFamily: DISPLAY_BLACK,
    fontSize: 54,
    lineHeight: 58,
    color: '#FFFFFF',
    fontVariant: ['tabular-nums'],
    includeFontPadding: false,
  },
  xpBarRow: { flexDirection: 'row', gap: 3, marginTop: -2 },
  xpSeg: { flex: 1, height: 7, borderRadius: 2 },
  xpHint: { fontFamily: SANS, fontSize: 10.5, color: 'rgba(255,255,255,0.72)' },
  xpTodayPill: { paddingHorizontal: 7, paddingVertical: 2, borderRadius: 999, borderWidth: 1 },
  attrRow: { flexDirection: 'row', gap: 9, marginTop: 2 },
  attrItem: { alignItems: 'center', gap: 1 },
  attrCode: { fontFamily: MONO, fontSize: 8, color: 'rgba(255,255,255,0.54)' },
  attrVal: { fontFamily: DISPLAY_BLACK, fontSize: 13, fontVariant: ['tabular-nums'] },
  heroFooterRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 3 },
  rankBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  rankTxt: { fontFamily: MONO, fontSize: 8.5, letterSpacing: 0.6 },
  diaryChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 3.5,
  },

  macroStrip: {
    flexDirection: 'row',
    gap: 8,
    backgroundColor: 'rgba(12,12,18,0.88)',
    borderWidth: 1,
    borderRadius: 16,
    padding: 10,
  },
  macroCell: { flex: 1, gap: 4 },
  macroLbl: { fontFamily: MONO, fontSize: 8.5, color: 'rgba(255,255,255,0.58)' },
  macroNum: { fontFamily: MONO, fontSize: 9.5, fontVariant: ['tabular-nums'] },
  macroTrack: { height: 4, borderRadius: 2, backgroundColor: 'rgba(255,255,255,0.12)', overflow: 'hidden' },
  macroFill: { height: 4, borderRadius: 2 },

  missionToolbar: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  addMissionBtn: { width: 38, height: 36, borderRadius: 12, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },

  questCard: { borderRadius: 16, borderWidth: 1.2, overflow: 'hidden' },
  questInner: { flexDirection: 'row', alignItems: 'center', padding: 13, gap: 10 },
  questBadge: { alignSelf: 'flex-start', paddingHorizontal: 7, paddingVertical: 2, borderRadius: 999 },
  questTitle: { fontFamily: DISPLAY, fontSize: 16, color: '#FFFFFF' },
  questMeta: { fontFamily: MONO, fontSize: 10, color: 'rgba(255,255,255,0.74)' },
  checkBox: { width: 32, height: 32, borderRadius: 9, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },

  missionCard: { minHeight: 84, borderRadius: 16, borderWidth: 1, overflow: 'hidden', position: 'relative' },
  missionInner: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 14, paddingVertical: 13, gap: 10, minHeight: 84 },
  missionBadge: { alignSelf: 'flex-start', backgroundColor: 'rgba(0,0,0,0.62)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.2)', borderRadius: 999, paddingHorizontal: 8, paddingVertical: 2 },
  missionTitle: { fontFamily: DISPLAY, fontSize: 17, color: '#FFFFFF' },
  missionMeta: { fontFamily: MONO, fontSize: 10, color: 'rgba(255,255,255,0.78)' },
  checkBoxDone: { width: 32, height: 32, borderRadius: 9, alignItems: 'center', justifyContent: 'center' },

  emptyCard: { borderWidth: 1.2, borderStyle: 'dashed', borderRadius: 18, paddingVertical: 28, paddingHorizontal: 16, alignItems: 'center', gap: 6, backgroundColor: 'rgba(12,12,18,0.66)' },
  emptyTitle: { fontFamily: DISPLAY, fontSize: 15, color: '#FFFFFF' },
  emptySub: { fontFamily: SANS, fontSize: 12, color: 'rgba(255,255,255,0.68)', textAlign: 'center' },
  footerTag: { fontFamily: MONO, fontSize: 9, color: 'rgba(255,255,255,0.4)', textAlign: 'center', letterSpacing: 1.2, marginTop: 4 },
});
