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
import Svg, { Circle, G, Line, Polygon } from 'react-native-svg';
import * as Haptics from 'expo-haptics';
import { Ionicons } from '@expo/vector-icons';
import {
  MEAL_META,
  SPORT_META,
  type DaySplitPlan,
  type DiaryEntry,
  type EntryType,
  type LayoutMode,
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

interface AnimeThemeConfig {
  id: AnimeLayoutId;
  code: string;
  tagline: string;
  portrait: ImageSourcePropType;
  bgBase: string;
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
}

const ANIME_CONFIG: Record<AnimeLayoutId, AnimeThemeConfig> = {
  jujutsu: {
    id: 'jujutsu',
    code: 'DOMAIN // JUJUTSU',
    tagline: 'Lãnh Địa Chú Lực',
    portrait: require('../../assets/anime/jujutsu_hero.jpg'),
    bgBase: '#050508',
    cardGrad: ['#101222', '#070811'],
    auraOuter: '#6D4AFF',
    auraInner: '#00E5FF',
    auraWisp: '#F43F5E',
    borderGlow: 'rgba(109,74,255,0.62)',
    primary: '#6D4AFF',
    onPrimary: '#FFFFFF',
    secondary: '#00E5FF',
    onSecondary: '#041418',
    xpFill: '#00E5FF',
    ranks: ['GRADE 4', 'GRADE 3', 'GRADE 2', 'GRADE 1', 'SPECIAL GRADE'],
    badgeIcon: 'infinite-outline',
  },
  clover: {
    id: 'clover',
    code: 'GRIMOIRE // ANTI-MAGIC',
    tagline: 'Ma Pháp Hắc Ám',
    portrait: require('../../assets/anime/clover_hero.jpg'),
    bgBase: '#080707',
    cardGrad: ['#1D1013', '#0B0708'],
    auraOuter: '#E11D38',
    auraInner: '#F4B942',
    auraWisp: '#FF5C6C',
    borderGlow: 'rgba(225,29,56,0.64)',
    primary: '#C9182E',
    onPrimary: '#FFFFFF',
    secondary: '#F4B942',
    onSecondary: '#1A1102',
    xpFill: '#F4B942',
    ranks: ['INITIATE', 'JR. KNIGHT', 'SR. KNIGHT', 'CAPTAIN', 'WIZARD KING'],
    badgeIcon: 'shield-half-outline',
  },
  slayer: {
    id: 'slayer',
    code: 'NICHIRIN // SUN BREATH',
    tagline: 'Hơi Thở Mặt Trời',
    portrait: require('../../assets/anime/slayer_hero.jpg'),
    bgBase: '#070609',
    cardGrad: ['#1E120D', '#0B0807'],
    auraOuter: '#FF4F17',
    auraInner: '#FFB800',
    auraWisp: '#38BDF8',
    borderGlow: 'rgba(255,79,23,0.66)',
    primary: '#D93B0B',
    onPrimary: '#FFFFFF',
    secondary: '#FFB800',
    onSecondary: '#1A1000',
    xpFill: '#FF6A1A',
    ranks: ['MIZUNOTO', 'KANOE', 'KINOE', 'HASHIRA', 'SUN PILLAR'],
    badgeIcon: 'flame-outline',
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
  { right: 12, size: 4, dur: 2900, delay: 0, dx: 8 },
  { right: 44, size: 3, dur: 3400, delay: 600, dx: -10 },
  { right: 76, size: 5, dur: 2600, delay: 1100, dx: 12 },
  { right: 108, size: 3, dur: 3200, delay: 1700, dx: -8 },
  { right: 126, size: 4, dur: 3600, delay: 2100, dx: 6 },
  { right: 28, size: 3, dur: 3000, delay: 2500, dx: -12 },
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
        bottom: 16,
        right,
        width: size,
        height: size,
        borderRadius: size / 2,
        backgroundColor: color,
        opacity: p.interpolate({
          inputRange: [0, 0.2, 0.8, 1],
          outputRange: [0, 0.95, 0.55, 0],
        }),
        transform: [
          {
            translateY: p.interpolate({
              inputRange: [0, 1],
              outputRange: [0, -145],
            }),
          },
          {
            translateX: p.interpolate({
              inputRange: [0, 0.5, 1],
              outputRange: [0, dx, dx * 0.4],
            }),
          },
        ],
        shadowColor: color,
        shadowOffset: { width: 0, height: 0 },
        shadowOpacity: 0.9,
        shadowRadius: 5,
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
  const cfg = ANIME_CONFIG[layoutMode];
  const [filter, setFilter] = useState<MissionFilter>('all');

  // Compute REAL RPG progression stats from the user's Vault journal!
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

    const todayMeals = dayEntries.filter((e) => e.type === 'meal').length;
    const todayWorkouts = dayEntries.filter((e) => e.type === 'workout').length;
    const todayMoments = dayEntries.filter((e) => e.type === 'moment').length;
    const todayXP =
      todayMeals * 25 + todayWorkouts * 80 + (diary ? 50 : 0) + todayMoments * 15;

    const xpPerLevel = 250;
    const level = Math.max(1, Math.floor(totalXP / xpPerLevel) + 1);
    const levelXP = totalXP % xpPerLevel;
    const xpToNext = xpPerLevel - levelXP;
    const filledSegs = Math.max(1, Math.min(10, Math.round((levelXP / xpPerLevel) * 10)));
    const rankIdx = Math.min(
      cfg.ranks.length - 1,
      Math.floor((level - 1) / 3)
    );
    const rank = cfg.ranks[rankIdx];

    const kcalPct = Math.round((eaten / Math.max(1, targets.effectiveCalories)) * 100);
    const stats = [
      { code: 'CON', val: Math.min(99, Math.max(1, Math.round(totalMeals / 2) + (kcalPct >= 60 && kcalPct <= 115 ? 2 : 0))), color: cfg.secondary },
      { code: 'FOC', val: Math.min(99, Math.max(1, diariesCount + (diary ? 1 : 0))), color: cfg.auraOuter },
      { code: 'DIS', val: Math.min(99, Math.max(1, streak)), color: '#FBBF24' },
      { code: 'STR', val: Math.min(99, Math.max(1, totalWorkouts + totalPRs)), color: '#FB7185' },
      { code: 'WIS', val: Math.min(99, Math.max(1, Math.round(totalMoments / 2) + Math.min(10, diariesCount))), color: '#38BDF8' },
    ];

    return {
      streak,
      trophies: totalWorkouts + totalPRs,
      totalXP,
      todayXP,
      level,
      xpToNext,
      filledSegs,
      rank,
      stats,
    };
  }, [allEntries, dayEntries, diary, diariesCount, strengthSessions, eaten, targets.effectiveCalories, cfg.ranks, cfg.secondary, cfg.auraOuter]);

  // Continuous 60fps native-driver anime aura animations!
  const auraPulse = useRef(new Animated.Value(0)).current;
  const ringSpin = useRef(new Animated.Value(0)).current;
  const heroFloat = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const pLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(auraPulse, {
          toValue: 1,
          duration: 1800,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
        Animated.timing(auraPulse, {
          toValue: 0,
          duration: 1800,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
      ])
    );
    const rLoop = Animated.loop(
      Animated.timing(ringSpin, {
        toValue: 1,
        duration: layoutMode === 'clover' ? 18000 : layoutMode === 'jujutsu' ? 14000 : 22000,
        easing: Easing.linear,
        useNativeDriver: true,
      })
    );
    const fLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(heroFloat, {
          toValue: 1,
          duration: 2400,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
        Animated.timing(heroFloat, {
          toValue: 0,
          duration: 2400,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
      ])
    );
    pLoop.start();
    rLoop.start();
    fLoop.start();
    return () => {
      pLoop.stop();
      rLoop.stop();
      fLoop.stop();
    };
  }, [auraPulse, ringSpin, heroFloat, layoutMode]);

  const filteredMissions = useMemo(() => {
    if (filter === 'all') return dayEntries;
    return dayEntries.filter((e) => e.type === filter);
  }, [dayEntries, filter]);

  const dayOfChallenge = Math.max(1, rpg.streak || 1);
  const isToday = selectedDate === formatDateKey(new Date());

  return (
    <ScrollView
      style={styles.root}
      contentContainerStyle={styles.content}
      showsVerticalScrollIndicator={false}
    >
      {/* TOP STATUS BAR (Streak / Trophy / XP — matching Life Reset rhythm) */}
      <View style={styles.statusRow}>
        <View style={styles.statusPillGroup}>
          <View style={[styles.statPill, { borderColor: `${cfg.auraOuter}66` }]}>
            <Text style={{ fontSize: 11 }}>🔥</Text>
            <Text style={[styles.statPillTxt, { color: '#FFFFFF' }]}>{rpg.streak}</Text>
          </View>
          <View style={[styles.statPill, { borderColor: `${cfg.secondary}55` }]}>
            <Text style={{ fontSize: 11 }}>🏆</Text>
            <Text style={[styles.statPillTxt, { color: '#FFFFFF' }]}>{rpg.trophies}</Text>
          </View>
          <View style={[styles.statPill, { borderColor: `${cfg.xpFill}66` }]}>
            <Text style={{ fontSize: 11, color: cfg.xpFill }}>✦</Text>
            <Text style={[styles.statPillTxt, { color: cfg.xpFill }]}>
              {rpg.totalXP.toLocaleString('en-US')}
            </Text>
          </View>
        </View>

        <View style={[styles.calBadge, { backgroundColor: `${cfg.primary}28`, borderColor: cfg.primary }]}>
          <Text style={{ fontFamily: MONO, fontSize: 9.5, color: '#FFFFFF' }}>
            {eaten.toLocaleString('en-US')} / {targets.effectiveCalories.toLocaleString('en-US')} KCAL
          </Text>
        </View>
      </View>

      {/* BOLD DAY COUNTER + DATE KEYS */}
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
              DAY {dayOfChallenge}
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
          CENTERPIECE: LIVE ANIME RPG HERO CARD + BLAZING AURA
          ========================================================= */}
      <LinearGradient
        colors={cfg.cardGrad}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={[
          styles.heroCard,
          {
            borderColor: cfg.borderGlow,
            shadowColor: cfg.auraOuter,
          },
        ]}
      >
        {/* LIVE Rotating Arcane Crest / Domain Ring behind portrait */}
        <Animated.View
          pointerEvents="none"
          style={[
            styles.arcaneWrap,
            {
              opacity: auraPulse.interpolate({
                inputRange: [0, 1],
                outputRange: [0.35, 0.72],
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
          <Svg width={210} height={210} viewBox="0 0 210 210">
            <Circle
              cx={105}
              cy={105}
              r={94}
              stroke={cfg.auraOuter}
              strokeWidth={1.6}
              strokeDasharray={layoutMode === 'jujutsu' ? '14 8' : layoutMode === 'clover' ? '6 6' : '24 10'}
              fill="none"
            />
            <Circle
              cx={105}
              cy={105}
              r={78}
              stroke={cfg.auraInner}
              strokeWidth={1.1}
              fill="none"
              opacity={0.75}
            />
            {layoutMode === 'clover' && (
              <G>
                <Polygon
                  points="105,18 182,150 28,150"
                  stroke={cfg.auraInner}
                  strokeWidth={1}
                  fill="none"
                  opacity={0.45}
                />
                <Polygon
                  points="105,192 28,60 182,60"
                  stroke={cfg.auraOuter}
                  strokeWidth={1}
                  fill="none"
                  opacity={0.45}
                />
              </G>
            )}
            {layoutMode === 'jujutsu' && (
              <G>
                <Line x1={105} y1={8} x2={105} y2={202} stroke={cfg.auraInner} strokeWidth={0.8} opacity={0.35} />
                <Line x1={8} y1={105} x2={202} y2={105} stroke={cfg.auraInner} strokeWidth={0.8} opacity={0.35} />
              </G>
            )}
            {layoutMode === 'slayer' && (
              <G>
                <Polygon
                  points="105,12 132,78 198,105 132,132 105,198 78,132 12,105 78,78"
                  stroke={cfg.auraInner}
                  strokeWidth={1}
                  fill="none"
                  opacity={0.5}
                />
              </G>
            )}
          </Svg>
        </Animated.View>

        {/* Breathing Blazing Aura Halo */}
        <Animated.View
          pointerEvents="none"
          style={[
            styles.auraGlow,
            {
              backgroundColor: cfg.auraOuter,
              opacity: auraPulse.interpolate({
                inputRange: [0, 1],
                outputRange: [0.22, 0.44],
              }),
              transform: [
                {
                  scale: auraPulse.interpolate({
                    inputRange: [0, 1],
                    outputRange: [0.92, 1.12],
                  }),
                },
              ],
            },
          ]}
        />

        {/* Original Animated Anime Bust Portrait */}
        <Animated.View
          pointerEvents="none"
          style={[
            styles.portraitBox,
            {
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
                    outputRange: [1, 1.03],
                  }),
                },
              ],
            },
          ]}
        >
          <Image
            source={cfg.portrait}
            style={styles.portraitImg}
            resizeMode="cover"
          />
          {/* Feather bottom & left edge into dark card */}
          <LinearGradient
            colors={['transparent', cfg.cardGrad[1]]}
            style={styles.portraitFadeBottom}
          />
          <LinearGradient
            colors={[cfg.cardGrad[0], 'transparent']}
            start={{ x: 0, y: 0.5 }}
            end={{ x: 0.55, y: 0.5 }}
            style={StyleSheet.absoluteFill}
          />
        </Animated.View>

        {/* Rising Embers right behind & around the character */}
        {HERO_EMBERS.map((e, idx) => (
          <HeroEmber
            key={idx}
            right={e.right}
            size={e.size}
            dur={e.dur}
            delay={e.delay}
            dx={e.dx}
            color={idx % 2 === 0 ? cfg.auraInner : cfg.auraWisp}
          />
        ))}

        {/* LEFT RPG HUD STATS */}
        <View style={styles.heroLeft}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <Text style={styles.heroName} numberOfLines={1}>
              {settings.name || 'Vault Hero'}
            </Text>
          </View>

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
                      i < rpg.filledSegs ? cfg.xpFill : 'rgba(255,255,255,0.14)',
                    shadowColor: i < rpg.filledSegs ? cfg.xpFill : 'transparent',
                    shadowOpacity: i < rpg.filledSegs ? 0.85 : 0,
                  },
                ]}
              />
            ))}
          </View>

          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
            <Text style={styles.xpHint}>{rpg.xpToNext} XP to Lvl {rpg.level + 1}</Text>
            <View style={[styles.xpTodayPill, { backgroundColor: `${cfg.primary}38`, borderColor: cfg.primary }]}>
              <Text style={{ fontFamily: MONO, fontSize: 9, color: '#FFFFFF' }}>
                +{rpg.todayXP} today
              </Text>
            </View>
          </View>

          {/* 5 RPG Attributes */}
          <View style={styles.attrRow}>
            {rpg.stats.map((st) => (
              <View key={st.code} style={styles.attrItem}>
                <Text style={styles.attrCode}>{st.code}</Text>
                <Text style={[styles.attrVal, { color: st.color }]}>{st.val}</Text>
              </View>
            ))}
          </View>

          {/* Rank Crest + Quick Diary Pill */}
          <View style={styles.heroFooterRow}>
            <View style={[styles.rankBadge, { backgroundColor: 'rgba(0,0,0,0.62)', borderColor: cfg.secondary }]}>
              <Ionicons name={cfg.badgeIcon} size={11} color={cfg.secondary} />
              <Text style={[styles.rankTxt, { color: cfg.secondary }]}>{rpg.rank}</Text>
            </View>
            <Pressable
              onPress={() => {
                Haptics.selectionAsync();
                playSound('tap');
                onGoToDiary();
              }}
              style={[styles.diaryChip, { backgroundColor: 'rgba(255,255,255,0.1)' }]}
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

      {/* Mission Filter Segmented Bar + Quick Add */}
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
          trackBorder="rgba(255,255,255,0.16)"
          pillBg={cfg.secondary}
          activeColor={cfg.onSecondary}
          inactiveColor="rgba(255,255,255,0.72)"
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
            colors={[`${cfg.primary}3A`, 'rgba(10,10,16,0.92)']}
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

      {/* Full-Bleed Atmospheric Mission Cards */}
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
                {/* Full-bleed atmospheric photo background (resilient EntryVisual cache!) */}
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

                {/* Deep left-to-right scrim for crisp WCAG AA readability */}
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

      {/* Bottom tagline */}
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
  calBadge: {
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: 999,
    borderWidth: 1,
  },

  dayHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  dayBig: {
    fontFamily: DISPLAY_BLACK,
    fontSize: 28,
    lineHeight: 34,
    color: '#FFFFFF',
    letterSpacing: -0.6,
  },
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
    minHeight: 206,
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.42,
    shadowRadius: 22,
    elevation: 10,
  },
  arcaneWrap: {
    position: 'absolute',
    right: -28,
    top: -10,
    width: 210,
    height: 210,
    alignItems: 'center',
    justifyContent: 'center',
  },
  auraGlow: {
    position: 'absolute',
    right: 6,
    top: 18,
    width: 155,
    height: 155,
    borderRadius: 78,
  },
  portraitBox: {
    position: 'absolute',
    right: -8,
    bottom: 0,
    width: 168,
    height: 210,
    overflow: 'hidden',
  },
  portraitImg: {
    width: 168,
    height: 210,
  },
  portraitFadeBottom: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    height: 44,
  },
  heroLeft: {
    padding: 16,
    width: '62%',
    gap: 7,
    zIndex: 4,
  },
  heroName: {
    fontFamily: DISPLAY,
    fontSize: 16,
    color: '#FFFFFF',
    letterSpacing: -0.2,
  },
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
  xpSeg: {
    flex: 1,
    height: 7,
    borderRadius: 2,
    shadowOffset: { width: 0, height: 0 },
    shadowRadius: 5,
  },
  xpHint: { fontFamily: SANS, fontSize: 10.5, color: 'rgba(255,255,255,0.68)' },
  xpTodayPill: {
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 999,
    borderWidth: 1,
  },
  attrRow: { flexDirection: 'row', gap: 9, marginTop: 2 },
  attrItem: { alignItems: 'center', gap: 1 },
  attrCode: { fontFamily: MONO, fontSize: 8, color: 'rgba(255,255,255,0.52)' },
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
    backgroundColor: 'rgba(12,12,18,0.86)',
    borderWidth: 1,
    borderRadius: 16,
    padding: 10,
  },
  macroCell: { flex: 1, gap: 4 },
  macroLbl: { fontFamily: MONO, fontSize: 8.5, color: 'rgba(255,255,255,0.56)' },
  macroNum: { fontFamily: MONO, fontSize: 9.5, fontVariant: ['tabular-nums'] },
  macroTrack: {
    height: 4,
    borderRadius: 2,
    backgroundColor: 'rgba(255,255,255,0.12)',
    overflow: 'hidden',
  },
  macroFill: { height: 4, borderRadius: 2 },

  missionToolbar: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  addMissionBtn: {
    width: 38,
    height: 36,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },

  questCard: { borderRadius: 16, borderWidth: 1.2, overflow: 'hidden' },
  questInner: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 13,
    gap: 10,
  },
  questBadge: {
    alignSelf: 'flex-start',
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 999,
  },
  questTitle: { fontFamily: DISPLAY, fontSize: 16, color: '#FFFFFF' },
  questMeta: { fontFamily: MONO, fontSize: 10, color: 'rgba(255,255,255,0.72)' },
  checkBox: {
    width: 32,
    height: 32,
    borderRadius: 9,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },

  missionCard: {
    minHeight: 84,
    borderRadius: 16,
    borderWidth: 1,
    overflow: 'hidden',
    position: 'relative',
  },
  missionInner: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 13,
    gap: 10,
    minHeight: 84,
  },
  missionBadge: {
    alignSelf: 'flex-start',
    backgroundColor: 'rgba(0,0,0,0.62)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.2)',
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  missionTitle: { fontFamily: DISPLAY, fontSize: 17, color: '#FFFFFF' },
  missionMeta: { fontFamily: MONO, fontSize: 10, color: 'rgba(255,255,255,0.76)' },
  checkBoxDone: {
    width: 32,
    height: 32,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
  },

  emptyCard: {
    borderWidth: 1.2,
    borderStyle: 'dashed',
    borderRadius: 18,
    paddingVertical: 28,
    paddingHorizontal: 16,
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(12,12,18,0.66)',
  },
  emptyTitle: { fontFamily: DISPLAY, fontSize: 15, color: '#FFFFFF' },
  emptySub: {
    fontFamily: SANS,
    fontSize: 12,
    color: 'rgba(255,255,255,0.65)',
    textAlign: 'center',
  },
  footerTag: {
    fontFamily: MONO,
    fontSize: 9,
    color: 'rgba(255,255,255,0.38)',
    textAlign: 'center',
    letterSpacing: 1.2,
    marginTop: 4,
  },
});
