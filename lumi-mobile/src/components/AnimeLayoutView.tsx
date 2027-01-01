import React, { useMemo, useState } from 'react';
import {
  Alert,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import * as Haptics from 'expo-haptics';
import { Ionicons } from '@expo/vector-icons';
import {
  MEAL_META,
  SPORT_META,
  type AnimeLayoutId,
  type BeverageType,
  type BossQuest,
  type CustomHeroConfig,
  type DailyHydrationMap,
  type DailyStepsMap,
  type DailyWeightMap,
  type DaySplitPlan,
  type DiaryEntry,
  type EntryType,
  type LogEntry,
  type StrengthSession,
  type UserSettings,
  type WeeklyWorkoutPlan,
} from '../types';
import type { DailyHydrationSummary } from '../lib/hydrationEngine';
import { HydrationStrip } from './HydrationStrip';
import {
  formatDateKey,
  formatReadableDate,
  formatTime,
  shiftDateKey,
} from '../lib/dateUtils';
import type { DailyTargets } from '../lib/tdee';
import type { ReactiveAtmosphereState } from '../lib/atmosphereEngine';
import {
  evaluateSoloQuestBoard,
  resolveDayCounterDisplay,
} from '../lib/questEngine';
import { isValidCustomHero, resolveHeroPalette } from '../lib/heroThemes';
import { playSound } from '../lib/soundEngine';
import { DISPLAY, DISPLAY_BLACK, MONO, SANS, SANS_BOLD } from '../theme';
import { SlidingSegmented } from './SlidingSegmented';
import { SwipeableRow } from './SwipeableRow';
import { SoloQuestBoard } from './SoloQuestBoard';
import { EntryVisual } from './EntryVisual';
import { HeroSceneLayers, type DefaultSceneAssets } from './HeroSceneLayers';
import { HeroPortraitModal } from './HeroPortraitModal';

export type { AnimeLayoutId };

interface CharacterMeta {
  id: AnimeLayoutId;
  code: string;
  label: string;
  tagline: string;
  ranks: string[];
  badgeIcon: keyof typeof Ionicons.glyphMap;
  assets: DefaultSceneAssets;
}

export const ANIME_CHARACTER_META: Record<AnimeLayoutId, CharacterMeta> = {
  jujutsu: {
    id: 'jujutsu',
    code: 'TOJI // JUJUTSU KAISEN',
    label: '#8 Toji Fushiguro',
    tagline: '伏黒甚爾 · Thiên Nghịch Mâu',
    ranks: ['GRADE 4', 'GRADE 3', 'GRADE 2', 'GRADE 1', 'HEAVENLY PACT'],
    badgeIcon: 'infinite-outline',
    assets: {
      heroImg: require('../../assets/anime/toji_hero.png'),
      midBackImg: require('../../assets/anime/toji_moon.png'),
      midChainImg: require('../../assets/anime/toji_chain.png'),
      heroStyle: { width: 146, height: 214, right: -4, bottom: -6 },
    },
  },
  clover: {
    id: 'clover',
    code: 'SYSTEM // SOLO LEVELING',
    label: '#9 Sung Jinwoo',
    tagline: 'Sung Jinwoo · Arise!',
    ranks: ['E-RANK', 'C-RANK', 'A-RANK', 'S-RANK', 'SHADOW MONARCH'],
    badgeIcon: 'flash-outline',
    assets: {
      heroImg: require('../../assets/anime/jinwoo_hero.png'),
      bgImg: require('../../assets/anime/jinwoo_bg.jpg'),
      midBackImg: require('../../assets/anime/jinwoo_ring.png'),
      heroStyle: { width: 146, height: 216, right: -4, bottom: -8 },
      spinMidBack: true,
    },
  },
  slayer: {
    id: 'slayer',
    code: 'GOTHAM // THE BATMAN',
    label: '#10 The Batman 2022',
    tagline: 'Vengeance · Stand in Red',
    ranks: ['DRIFTER', 'VIGILANTE', 'DETECTIVE', 'DARK KNIGHT', 'VENGEANCE'],
    badgeIcon: 'moon-outline',
    assets: {
      heroImg: require('../../assets/anime/batman_hero.png'),
      bgImg: require('../../assets/anime/batman_bg.jpg'),
      heroStyle: { width: 204, height: 204, right: -24, bottom: -2 },
      hasRain: true,
      hasLightning: true,
    },
  },
};

export interface AnimeLayoutViewProps {
  layoutMode: AnimeLayoutId;
  selectedDate: string;
  onChangeDate: (date: string) => void;
  allEntries: LogEntry[];
  dayEntries: LogEntry[];
  favorites?: LogEntry[];
  diary?: DiaryEntry;
  diaries?: DiaryEntry[];
  diariesCount: number;
  strengthSessions: StrengthSession[];
  workoutPlan?: WeeklyWorkoutPlan;
  stepsMap?: DailyStepsMap;
  weightsMap?: DailyWeightMap;
  hydrationMap?: DailyHydrationMap;
  hydrationSummary?: DailyHydrationSummary;
  onAddHydration?: (type: BeverageType, volumeMl?: number, label?: string) => void;
  onUndoHydration?: () => void;
  settings: UserSettings;
  eaten: number;
  burned: number;
  protein: number;
  carbs: number;
  fat: number;
  targets: DailyTargets;
  todayPlan?: DaySplitPlan;
  onOpenStrengthToday: (subTab?: 'strength' | 'cardio') => void;
  onOpenCapture: (type: EntryType) => void;
  onEditEntry: (entry: LogEntry) => void;
  onDeleteEntry?: (id: string) => void;
  onToggleFavorite?: (id: string) => void;
  onQuickAddFavorite?: (entry: LogEntry) => void;
  onSaveSettings?: (next: UserSettings) => void;
  onGoToDiary: () => void;
  paused?: boolean;
  atmosphere?: ReactiveAtmosphereState;
  onSaveCustomHero?: (
    slot: AnimeLayoutId,
    hero: CustomHeroConfig | null,
    options: { applyToAllSlots: boolean }
  ) => void;
}

type MissionFilter = 'all' | 'meal' | 'workout' | 'moment';

export const AnimeLayoutView: React.FC<AnimeLayoutViewProps> = ({
  layoutMode,
  selectedDate,
  onChangeDate,
  allEntries,
  dayEntries,
  favorites = [],
  diary,
  diaries = [],
  diariesCount,
  strengthSessions,
  workoutPlan,
  stepsMap = {},
  weightsMap = {},
  hydrationMap = {},
  hydrationSummary,
  onAddHydration,
  onUndoHydration,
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
  onDeleteEntry,
  onToggleFavorite,
  onQuickAddFavorite,
  onSaveSettings,
  onGoToDiary,
  paused,
  atmosphere,
  onSaveCustomHero,
}) => {
  const meta = ANIME_CHARACTER_META[layoutMode];
  const customHero = settings.customHeroes?.[layoutMode] ?? null;
  const usingCustom = isValidCustomHero(customHero);
  const pal = resolveHeroPalette(layoutMode, usingCustom ? customHero.auraPreset : 'auto');
  const [filter, setFilter] = useState<MissionFilter>('all');
  const [studioOpen, setStudioOpen] = useState(false);
  const [dayGoalModalOpen, setDayGoalModalOpen] = useState(false);
  const [dayGoalDraft, setDayGoalDraft] = useState(String(settings.dayCounterGoal ?? 66));

  const todayKey = formatDateKey(new Date());
  const questBoard = useMemo(
    () =>
      workoutPlan
        ? evaluateSoloQuestBoard({
            selectedDate,
            todayKey,
            workoutPlan,
            entries: allEntries,
            diaries,
            strengthSessions,
            stepsMap,
            weightsMap,
            hydrationMap,
            settings,
          })
        : null,
    [selectedDate, todayKey, workoutPlan, allEntries, diaries, strengthSessions, stepsMap, weightsMap, hydrationMap, settings]
  );

  const confirmDelete = (entry: LogEntry) => {
    if (!onDeleteEntry) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    Alert.alert('XÓA GHI CHÉP?', `"${entry.title}" sẽ bị xóa khỏi danh sách.`, [
      { text: 'HỦY', style: 'cancel' },
      { text: 'XÓA', style: 'destructive', onPress: () => onDeleteEntry(entry.id) },
    ]);
  };

  const activeCode = usingCustom ? 'CUSTOM // LIVE HERO' : meta.code;
  const activeTagline =
    usingCustom && customHero.tagline ? customHero.tagline : meta.tagline;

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
    const rank = meta.ranks[Math.min(meta.ranks.length - 1, Math.floor((level - 1) / 3))];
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
        { code: 'CON', val: Math.min(99, Math.max(1, Math.round(totalMeals / 2) + (kcalPct >= 60 && kcalPct <= 115 ? 2 : 0))), color: pal.secondary },
        { code: 'FOC', val: Math.min(99, Math.max(1, diariesCount + (diary ? 1 : 0))), color: pal.auraInner },
        { code: 'DIS', val: Math.min(99, Math.max(1, streak)), color: '#FBBF24' },
        { code: 'STR', val: Math.min(99, Math.max(1, totalWorkouts + totalPRs)), color: '#FB7185' },
        { code: 'WIS', val: Math.min(99, Math.max(1, Math.round(totalMoments / 2) + Math.min(10, diariesCount))), color: '#38BDF8' },
      ],
    };
  }, [allEntries, dayEntries, diary, diariesCount, strengthSessions, eaten, targets.effectiveCalories, meta.ranks, pal.secondary, pal.auraInner]);

  const filteredMissions = useMemo(() => {
    if (filter === 'all') return dayEntries;
    return dayEntries.filter((e) => e.type === filter);
  }, [dayEntries, filter]);

  const isToday = selectedDate === formatDateKey(new Date());

  return (
    <View style={styles.root}>
    <ScrollView
      style={styles.root}
      contentContainerStyle={styles.content}
      showsVerticalScrollIndicator={false}
    >
      {/* Top RPG Status Strip */}
      <View style={styles.statusRow}>
        <View style={styles.statusPillGroup}>
          <View style={[styles.statPill, { borderColor: `${pal.auraOuter}77` }]}>
            <Text style={{ fontSize: 11 }}>🔥</Text>
            <Text style={[styles.statPillTxt, { color: '#FFFFFF' }]}>{rpg.streak}</Text>
          </View>
          <View style={[styles.statPill, { borderColor: `${pal.secondary}66` }]}>
            <Text style={{ fontSize: 11 }}>🏆</Text>
            <Text style={[styles.statPillTxt, { color: '#FFFFFF' }]}>{rpg.trophies}</Text>
          </View>
          <View style={[styles.statPill, { borderColor: `${pal.xpFill}77` }]}>
            <Text style={{ fontSize: 11, color: pal.xpFill }}>✦</Text>
            <Text style={[styles.statPillTxt, { color: pal.xpFill }]}>
              {rpg.totalXP.toLocaleString('en-US')}
            </Text>
          </View>
          {atmosphere?.badge && (
            <View
              style={[
                styles.statPill,
                {
                  borderColor:
                    atmosphere.badge.tone === 'pr'
                      ? '#D4FF00'
                      : atmosphere.badge.tone === 'calm'
                        ? '#93C5FD'
                        : pal.secondary,
                  backgroundColor:
                    atmosphere.badge.tone === 'pr'
                      ? 'rgba(212,255,0,0.16)'
                      : 'rgba(255,255,255,0.08)',
                },
              ]}
            >
              <Text
                style={{
                  fontFamily: MONO,
                  fontSize: 8.5,
                  color:
                    atmosphere.badge.tone === 'pr'
                      ? '#D4FF00'
                      : atmosphere.badge.tone === 'calm'
                        ? '#BFDBFE'
                        : pal.secondary,
                }}
              >
                {atmosphere.badge.text}
              </Text>
            </View>
          )}
        </View>

        <View style={[styles.calBadge, { backgroundColor: `${pal.primary}30`, borderColor: pal.primary }]}>
          <Text style={{ fontFamily: MONO, fontSize: 9.5, color: '#FFFFFF' }}>
            {eaten.toLocaleString('en-US')} / {targets.effectiveCalories.toLocaleString('en-US')} KCAL
          </Text>
        </View>
      </View>

      {/* Bold DAY Counter (Customizable / 7..365 + On/Off) + Date Keys */}
      {(() => {
        const dayDisp = resolveDayCounterDisplay(rpg.streak, settings);
        return (
      <View style={styles.dayHeader}>
        <Pressable
          onPress={() => {
            if (!isToday) {
              Haptics.selectionAsync();
              playSound('switch');
              onChangeDate(formatDateKey(new Date()));
            } else if (onSaveSettings) {
              Haptics.selectionAsync();
              setDayGoalDraft(String(dayDisp.goalDays));
              setDayGoalModalOpen(true);
            }
          }}
          style={{ flex: 1 }}
        >
          <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 6 }}>
            <Text style={styles.dayBig} allowFontScaling={false}>
              DAY {dayDisp.currentDay}
            </Text>
            {dayDisp.showGoal && (
              <Text style={styles.dayCap}>/ {dayDisp.goalDays}</Text>
            )}
            {onSaveSettings && isToday && (
              <Ionicons name="options-outline" size={13} color={pal.secondary} style={{ marginLeft: 2 }} />
            )}
            {!isToday && (
              <Text style={[styles.dayReset, { color: pal.secondary }]}>↺ HÔM NAY</Text>
            )}
          </View>
          <Text style={[styles.daySub, { color: pal.secondary }]}>
            {activeCode} · {formatReadableDate(selectedDate).toUpperCase()}
          </Text>
        </Pressable>

        <View style={{ flexDirection: 'row', gap: 6 }}>
          <Pressable
            onPress={() => {
              Haptics.selectionAsync();
              playSound('tap');
              onChangeDate(shiftDateKey(selectedDate, -1));
            }}
            style={[styles.dateKey, { borderColor: pal.borderGlow }]}
          >
            <Ionicons name="chevron-back" size={16} color="#FFFFFF" />
          </Pressable>
          <Pressable
            onPress={() => {
              Haptics.selectionAsync();
              playSound('tap');
              onChangeDate(shiftDateKey(selectedDate, 1));
            }}
            style={[styles.dateKey, { borderColor: pal.borderGlow }]}
          >
            <Ionicons name="chevron-forward" size={16} color="#FFFFFF" />
          </Pressable>
        </View>
      </View>
        );
      })()}

      {/* =========================================================
          MULTI-LAYER LIVE WALLPAPER ENGINE / CUSTOM HERO CARD
          ========================================================= */}
      <LinearGradient
        colors={pal.cardGrad}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={[
          styles.heroCard,
          { borderColor: pal.borderGlow, shadowColor: pal.auraOuter },
        ]}
      >
        <HeroSceneLayers
          layoutMode={layoutMode}
          palette={pal}
          defaultAssets={meta.assets}
          customHero={customHero}
          paused={paused || studioOpen}
          atmosphere={atmosphere}
        />

        {/* LEFT RPG HUD STATS */}
        <View style={styles.heroLeft}>
          <Text style={styles.heroName} numberOfLines={1}>
            {settings.name || 'Vault Hero'}
          </Text>

          <View style={styles.lvRow}>
            <Text style={[styles.lvPrefix, { color: pal.secondary }]}>LV</Text>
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
                      i < rpg.filledSegs ? pal.xpFill : 'rgba(255,255,255,0.16)',
                  },
                ]}
              />
            ))}
          </View>

          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
            <Text style={styles.xpHint}>{rpg.xpToNext} XP to Lvl {rpg.level + 1}</Text>
            <View style={[styles.xpTodayPill, { backgroundColor: `${pal.primary}44`, borderColor: pal.primary }]}>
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
            <View style={[styles.rankBadge, { backgroundColor: 'rgba(0,0,0,0.68)', borderColor: pal.secondary }]}>
              <Ionicons name={meta.badgeIcon} size={11} color={pal.secondary} />
              <Text style={[styles.rankTxt, { color: pal.secondary }]}>{rpg.rank}</Text>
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
            {onSaveCustomHero ? (
              <Pressable
                onPress={() => {
                  Haptics.selectionAsync();
                  playSound('switch');
                  setStudioOpen(true);
                }}
                style={[styles.diaryChip, { backgroundColor: `${pal.primary}55`, borderWidth: 1, borderColor: `${pal.secondary}88` }]}
              >
                <Ionicons name="sparkles" size={11} color={pal.secondary} />
                <Text style={{ fontFamily: MONO, fontSize: 9, color: '#FFFFFF' }}>
                  {usingCustom ? 'SỬA ẢNH' : 'ĐỔI ẢNH'}
                </Text>
              </Pressable>
            ) : null}
          </View>
        </View>
      </LinearGradient>

      {/* Compact P/C/F Energy Bars */}
      <View style={[styles.macroStrip, { borderColor: `${pal.borderGlow}55` }]}>
        {[
          { k: 'ĐẠM', v: protein, g: targets.proteinGoal, c: pal.secondary },
          { k: 'CARB', v: carbs, g: targets.carbsGoal, c: pal.auraOuter },
          { k: 'BÉO', v: fat, g: targets.fatGoal, c: pal.xpFill },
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
          pillBg={pal.secondary}
          activeColor={pal.onSecondary}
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
            if (filter === 'workout') {
              onOpenStrengthToday(todayPlan && todayPlan.type !== 'rest' && todayPlan.type !== 'strength' ? 'cardio' : 'strength');
            } else {
              onOpenCapture(filter === 'moment' ? 'moment' : 'meal');
            }
          }}
          style={[styles.addMissionBtn, { backgroundColor: pal.primary, borderColor: pal.secondary }]}
        >
          <Ionicons name="add" size={20} color={pal.onPrimary} />
        </Pressable>
      </View>

      {/* MP // Mana Hydration Strip (#8 Toji / #9 Jinwoo / #10 Batman) */}
      {hydrationSummary && onAddHydration && onUndoHydration && (
        <HydrationStrip
          summary={hydrationSummary}
          layoutMode={layoutMode}
          accentOverride={pal.secondary}
          onAddDrink={onAddHydration}
          onUndoDrink={onUndoHydration}
        />
      )}

      {/* Full Canon Solo Leveling System Quest Board */}
      {questBoard && (
        <SoloQuestBoard
          board={questBoard}
          palette={pal}
          penaltyEnabled={settings.penaltyQuestEnabled !== false}
          onTogglePenalty={
            onSaveSettings
              ? (next) => onSaveSettings({ ...settings, penaltyQuestEnabled: next })
              : undefined
          }
          onAddBossQuest={
            onSaveSettings
              ? (bq: BossQuest) =>
                  onSaveSettings({
                    ...settings,
                    bossQuests: [bq, ...(settings.bossQuests ?? [])],
                  })
              : undefined
          }
          onQuestAction={(action) => {
            if (action === 'open_training_cardio') onOpenStrengthToday('cardio');
            else if (action === 'open_training_strength') onOpenStrengthToday('strength');
            else if (action === 'open_diary') onGoToDiary();
            else if (action === 'open_meal') onOpenCapture('meal');
          }}
        />
      )}

      {/* Quick-Add Favorites Strip (10-Layout Interaction Parity!) */}
      {favorites.length > 0 && onQuickAddFavorite && (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={{ gap: 7, paddingVertical: 2 }}
        >
          {favorites.slice(0, 8).map((fav) => (
            <Pressable
              key={`fav-${fav.id}`}
              onPress={() => {
                Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                playSound('tap');
                onQuickAddFavorite(fav);
              }}
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: 5,
                paddingHorizontal: 10,
                paddingVertical: 6,
                borderRadius: 999,
                borderWidth: 1,
                borderColor: `${pal.secondary}66`,
                backgroundColor: 'rgba(15,17,26,0.85)',
              }}
            >
              <Text style={{ fontSize: 11, color: '#FBBF24' }}>★</Text>
              <Text style={{ fontFamily: SANS_BOLD, fontSize: 11, color: '#FFFFFF' }} numberOfLines={1}>
                {fav.title}
              </Text>
              {fav.calories ? (
                <Text style={{ fontFamily: MONO, fontSize: 9.5, color: pal.secondary }}>
                  +{fav.calories}
                </Text>
              ) : null}
            </Pressable>
          ))}
        </ScrollView>
      )}

      {/* Full-Bleed Mission Cards with Swipe Left Delete / Swipe Right Favorite ★ */}
      <View style={{ gap: 10 }}>
        {filteredMissions.length > 0 && (
          <Text style={{ fontFamily: MONO, fontSize: 8.5, color: 'rgba(255,255,255,0.46)', letterSpacing: 0.6 }}>
            ← VUỐT TRÁI XÓA · VUỐT PHẢI THÍCH ★ →
          </Text>
        )}
        {filteredMissions.length === 0 ? (
          <Pressable
            onPress={() => {
              playSound('capture');
              onOpenCapture('meal');
            }}
            style={[styles.emptyCard, { borderColor: `${pal.borderGlow}66` }]}
          >
            <Ionicons name={meta.badgeIcon} size={24} color={pal.secondary} />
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
              <SwipeableRow
                key={entry.id}
                isFavorite={Boolean(entry.isFavorite)}
                onDelete={() => confirmDelete(entry)}
                onToggleFavorite={() => onToggleFavorite?.(entry.id)}
              >
              <Pressable
                onPress={() => {
                  Haptics.selectionAsync();
                  playSound('tap');
                  onEditEntry(entry);
                }}
                style={[styles.missionCard, { borderColor: isWorkout ? pal.secondary : 'rgba(255,255,255,0.16)' }]}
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
                    colors={[`${pal.auraOuter}2E`, '#0C0C14']}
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
                          ? pal.secondary
                          : isMeal
                            ? pal.primary
                            : 'rgba(255,255,255,0.2)',
                      },
                    ]}
                  >
                    <Ionicons
                      name={isWorkout ? 'barbell' : isMeal ? 'checkmark' : 'aperture'}
                      size={16}
                      color={
                        isWorkout
                          ? pal.onSecondary
                          : isMeal
                            ? pal.onPrimary
                            : '#FFFFFF'
                      }
                    />
                  </View>
                </View>
              </Pressable>
              </SwipeableRow>
            );
          })
        )}
      </View>

      <Text style={styles.footerTag}>
        {activeTagline.toUpperCase()} · {MEAL_META.lunch.icon} {dayEntries.length} MỤC HÔM NAY
      </Text>
    </ScrollView>

    {onSaveCustomHero ? (
      <HeroPortraitModal
        visible={studioOpen}
        layoutMode={layoutMode}
        layoutLabel={meta.label}
        userName={settings.name}
        defaultAssets={meta.assets}
        currentHero={customHero}
        onClose={() => setStudioOpen(false)}
        onSave={(hero, options) => onSaveCustomHero(layoutMode, hero, options)}
      />
    ) : null}

    {/* Customizable DAY X / N (7..365 + On/Off) Modal */}
    <Modal
      visible={dayGoalModalOpen}
      transparent
      animationType="fade"
      onRequestClose={() => setDayGoalModalOpen(false)}
    >
      <Pressable
        onPress={() => setDayGoalModalOpen(false)}
        style={{
          flex: 1,
          backgroundColor: 'rgba(0,0,0,0.68)',
          alignItems: 'center',
          justifyContent: 'center',
          padding: 20,
        }}
      >
        <Pressable
          onPress={() => {}}
          style={{
            width: '100%',
            maxWidth: 360,
            borderRadius: 22,
            borderWidth: 1.3,
            borderColor: pal.borderGlow,
            backgroundColor: '#10121C',
            padding: 18,
            gap: 13,
          }}
        >
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
            <Text style={{ fontFamily: DISPLAY, fontSize: 17, color: '#FFFFFF' }}>
              Tùy chỉnh bộ đếm DAY / Mục tiêu
            </Text>
            <Pressable onPress={() => setDayGoalModalOpen(false)}>
              <Ionicons name="close" size={20} color="#9CA3AF" />
            </Pressable>
          </View>

          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
            <View style={{ flex: 1 }}>
              <Text style={{ fontFamily: SANS_BOLD, fontSize: 13, color: '#FFFFFF' }}>
                Hiển thị mẫu số mục tiêu (/ {settings.dayCounterGoal ?? 66})
              </Text>
              <Text style={{ fontFamily: SANS, fontSize: 11, color: '#9CA3AF' }}>
                Tắt để chỉ hiện gọn "DAY {Math.max(1, rpg.streak || 1)}"
              </Text>
            </View>
            <Switch
              value={settings.showDayCounterGoal !== false}
              onValueChange={(v) => {
                onSaveSettings?.({ ...settings, showDayCounterGoal: v });
              }}
              trackColor={{ false: 'rgba(255,255,255,0.16)', true: pal.primary }}
            />
          </View>

          <View style={{ flexDirection: 'row', gap: 6 }}>
            {[30, 66, 90, 180, 365].map((preset) => {
              const active = Number(dayGoalDraft) === preset;
              return (
                <Pressable
                  key={preset}
                  onPress={() => {
                    Haptics.selectionAsync();
                    setDayGoalDraft(String(preset));
                  }}
                  style={{
                    flex: 1,
                    alignItems: 'center',
                    paddingVertical: 8,
                    borderRadius: 10,
                    borderWidth: 1,
                    borderColor: active ? pal.secondary : 'rgba(255,255,255,0.18)',
                    backgroundColor: active ? `${pal.primary}55` : 'rgba(255,255,255,0.05)',
                  }}
                >
                  <Text style={{ fontFamily: MONO, fontSize: 11, color: '#FFFFFF' }}>{preset}</Text>
                </Pressable>
              );
            })}
          </View>

          <View style={{ flexDirection: 'row', gap: 8 }}>
            <TextInput
              value={dayGoalDraft}
              onChangeText={setDayGoalDraft}
              keyboardType="number-pad"
              placeholder="7 - 365"
              placeholderTextColor="#6B7280"
              style={{
                flex: 1,
                borderWidth: 1,
                borderColor: 'rgba(255,255,255,0.2)',
                borderRadius: 12,
                paddingHorizontal: 12,
                paddingVertical: 9,
                fontFamily: MONO,
                fontSize: 14,
                color: '#FFFFFF',
              }}
            />
            <Pressable
              onPress={() => {
                const parsed = Math.min(365, Math.max(7, Math.round(Number(dayGoalDraft) || 66)));
                Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
                onSaveSettings?.({ ...settings, dayCounterGoal: parsed });
                setDayGoalModalOpen(false);
              }}
              style={{
                paddingHorizontal: 18,
                borderRadius: 12,
                backgroundColor: pal.secondary,
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Text style={{ fontFamily: MONO, fontSize: 11, color: pal.onSecondary }}>ÁP DỤNG</Text>
            </Pressable>
          </View>
        </Pressable>
      </Pressable>
    </Modal>
    </View>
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
  heroLeft: {
    padding: 16,
    width: '62%',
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
  heroFooterRow: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 5, marginTop: 3 },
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
