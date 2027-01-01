import React, { useMemo } from 'react';
import {
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import * as Haptics from 'expo-haptics';
import { Ionicons } from '@expo/vector-icons';
import {
  MEAL_META,
  MOOD_META,
  SPORT_META,
  type AnimeLayoutId,
  type BeverageType,
  type CustomHeroConfig,
  type DailyHydrationMap,
  type DailyStepsMap,
  type DailyWeightMap,
  type DaySplitPlan,
  type DiaryEntry,
  type EntryType,
  type LayoutMode,
  type LogEntry,
  type StrengthSession,
  type UserSettings,
  type WeeklyWorkoutPlan,
} from '../types';
import { formatDateKey, formatFullDate, formatReadableDate, formatTime, shiftDateKey } from '../lib/dateUtils';
import { computeDailyTargets } from '../lib/tdee';
import { computeDailyHydrationSummary } from '../lib/hydrationEngine';
import { computeWeeklyCalorieShield } from '../lib/muscleRecovery';
import type { ReactiveAtmosphereState } from '../lib/atmosphereEngine';
import { COLORS, DISPLAY, DISPLAY_BLACK, MONO, useTheme } from '../theme';
import { CalorieRing } from '../components/CalorieRing';
import { EntryVisual } from '../components/EntryVisual';
import { AltLayoutView } from '../components/LayoutHeroes';
import { AnimeLayoutView } from '../components/AnimeLayoutView';
import { HydrationStrip } from '../components/HydrationStrip';
import { GlassCard } from '../components/LiquidGlass';
import {
  AnimatedBar,
  FadeSlideIn,
  animateLayout,
} from '../components/AppleMotion';
import { SwipeableRow } from '../components/SwipeableRow';
import { HardwareKey, TapeLabel } from '../components/ArtElements';

interface TodayScreenProps {
  layoutMode: LayoutMode;
  selectedDate: string;
  onChangeDate: (date: string) => void;
  entries: LogEntry[];
  diary?: DiaryEntry;
  diaries?: DiaryEntry[];
  diariesCount?: number;
  strengthSessions?: StrengthSession[];
  workoutPlan?: WeeklyWorkoutPlan;
  stepsMap?: DailyStepsMap;
  weightsMap?: DailyWeightMap;
  hydrationMap?: DailyHydrationMap;
  todayPlan?: DaySplitPlan;
  settings: UserSettings;
  onAddHydration?: (date: string, type: BeverageType, volumeMl?: number, label?: string) => void;
  onUndoHydration?: (date: string) => void;
  onOpenCapture: (type: EntryType) => void;
  onEditEntry: (entry: LogEntry) => void;
  onDeleteEntry: (id: string) => void;
  onToggleFavorite: (id: string) => void;
  onQuickAddFavorite: (entry: LogEntry) => void;
  onSaveSettings?: (next: UserSettings) => void;
  onGoToDiary: () => void;
  onOpenStrengthToday: (subTab?: 'strength' | 'cardio') => void;
  onGoToAI: () => void;
  onGoToMoments: () => void;
  paused?: boolean;
  atmosphere?: ReactiveAtmosphereState;
  onSaveCustomHero?: (
    slot: AnimeLayoutId,
    hero: CustomHeroConfig | null,
    options: { applyToAllSlots: boolean }
  ) => void;
}

export const TodayScreen: React.FC<TodayScreenProps> = ({
  layoutMode,
  selectedDate,
  onChangeDate,
  entries,
  diary,
  diaries = [],
  diariesCount = 0,
  strengthSessions = [],
  workoutPlan,
  stepsMap = {},
  weightsMap = {},
  hydrationMap = {},
  todayPlan,
  settings,
  onAddHydration,
  onUndoHydration,
  onOpenCapture,
  onEditEntry,
  onDeleteEntry,
  onToggleFavorite,
  onQuickAddFavorite,
  onSaveSettings,
  onGoToDiary,
  onOpenStrengthToday,
  onGoToAI,
  onGoToMoments,
  paused,
  atmosphere,
  onSaveCustomHero,
}) => {
  const { theme } = useTheme();
  const tc = theme.colors;
  const favorites = useMemo(() => entries.filter((e) => e.isFavorite), [entries]);
  const dayEntries = useMemo(
    () =>
      entries
        .filter((e) => e.date === selectedDate)
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    [entries, selectedDate]
  );

  const { eaten, burned, protein, carbs, fat } = useMemo(() => {
    let eSum = 0;
    let bSum = 0;
    let pSum = 0;
    let cSum = 0;
    let fSum = 0;
    for (const item of dayEntries) {
      if (item.type === 'meal') {
        eSum += item.calories ?? 0;
        pSum += item.macros?.protein ?? 0;
        cSum += item.macros?.carbs ?? 0;
        fSum += item.macros?.fat ?? 0;
      } else if (item.type === 'workout') {
        bSum += item.workout?.caloriesBurned ?? item.calories ?? 0;
      }
    }
    return { eaten: eSum, burned: bSum, protein: pSum, carbs: cSum, fat: fSum };
  }, [dayEntries]);

  const targets = useMemo(() => {
    const todayNow = formatDateKey(new Date());
    if (settings.calorieShieldEnabled && selectedDate === todayNow) {
      const shield = computeWeeklyCalorieShield({
        entries,
        settings,
        todayKey: todayNow,
      });
      if (shield.dailyAdjustmentKcal !== 0) {
        const adjustedBase = Math.max(
          1200,
          settings.dailyCalorieGoal + shield.dailyAdjustmentKcal
        );
        return computeDailyTargets(
          { ...settings, dailyCalorieGoal: adjustedBase },
          burned
        );
      }
    }
    return computeDailyTargets(settings, burned);
  }, [settings, burned, entries, selectedDate]);

  const hydrationSummary = useMemo(
    () =>
      computeDailyHydrationSummary({
        date: selectedDate,
        hydrationMap,
        entries,
        strengthSessions,
        settings,
      }),
    [selectedDate, hydrationMap, entries, strengthSessions, settings]
  );
  const showHydration = settings.showHydrationStrip !== false && Boolean(onAddHydration && onUndoHydration);

  // Layouts #8 -> #10: Live Animated Anime RPG HUDs (Jujutsu / Black Clover / Breathing Blade)
  if (layoutMode === 'jujutsu' || layoutMode === 'clover' || layoutMode === 'slayer') {
    return (
      <AnimeLayoutView
        layoutMode={layoutMode}
        selectedDate={selectedDate}
        onChangeDate={onChangeDate}
        allEntries={entries}
        dayEntries={dayEntries}
        favorites={favorites}
        diary={diary}
        diaries={diaries}
        diariesCount={diariesCount}
        strengthSessions={strengthSessions}
        workoutPlan={workoutPlan}
        stepsMap={stepsMap}
        weightsMap={weightsMap}
        hydrationMap={hydrationMap}
        settings={settings}
        eaten={eaten}
        burned={burned}
        protein={protein}
        carbs={carbs}
        fat={fat}
        targets={targets}
        todayPlan={todayPlan}
        hydrationSummary={showHydration ? hydrationSummary : undefined}
        onAddHydration={onAddHydration ? (t, v, l) => onAddHydration(selectedDate, t, v, l) : undefined}
        onUndoHydration={onUndoHydration ? () => onUndoHydration(selectedDate) : undefined}
        onOpenStrengthToday={onOpenStrengthToday}
        onOpenCapture={onOpenCapture}
        onEditEntry={onEditEntry}
        onDeleteEntry={onDeleteEntry}
        onToggleFavorite={onToggleFavorite}
        onQuickAddFavorite={onQuickAddFavorite}
        onSaveSettings={onSaveSettings}
        onGoToDiary={onGoToDiary}
        paused={paused}
        atmosphere={atmosphere}
        onSaveCustomHero={onSaveCustomHero}
      />
    );
  }

  // Layouts #2 Kinfolk -> #7 Thermal Receipt render their own distinct Liquid Glass architecture
  if (layoutMode !== 'field') {
    return (
      <AltLayoutView
        layoutMode={layoutMode}
        selectedDate={selectedDate}
        onChangeDate={onChangeDate}
        dayEntries={dayEntries}
        favorites={favorites}
        eaten={eaten}
        burned={burned}
        protein={protein}
        carbs={carbs}
        fat={fat}
        targets={targets}
        todayPlan={todayPlan}
        hydrationSummary={showHydration ? hydrationSummary : undefined}
        onAddHydration={onAddHydration ? (t, v, l) => onAddHydration(selectedDate, t, v, l) : undefined}
        onUndoHydration={onUndoHydration ? () => onUndoHydration(selectedDate) : undefined}
        onOpenStrengthToday={onOpenStrengthToday}
        onOpenCapture={onOpenCapture}
        onEditEntry={onEditEntry}
        onDeleteEntry={onDeleteEntry}
        onToggleFavorite={onToggleFavorite}
        onQuickAddFavorite={onQuickAddFavorite}
        onGoToAI={onGoToAI}
        onGoToMoments={onGoToMoments}
      />
    );
  }

  const dayNum = selectedDate.split('-')[2];
  const monthNum = selectedDate.split('-')[1];
  const yearNum = selectedDate.split('-')[0];

  const macroRows = [
    { code: 'P', label: 'ĐẠM', value: protein, goal: targets.proteinGoal, color: tc.ink },
    { code: 'C', label: 'CARB', value: carbs, goal: targets.carbsGoal, color: tc.cobalt },
    { code: 'F', label: 'BÉO', value: fat, goal: targets.fatGoal, color: tc.signal },
  ];

  const confirmDelete = (entry: LogEntry) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    Alert.alert('DELETE ENTRY?', `"${entry.title}" sẽ bị xóa khỏi log.`, [
      { text: 'HỦY', style: 'cancel' },
      {
        text: 'XÓA',
        style: 'destructive',
        onPress: () => onDeleteEntry(entry.id),
      },
    ]);
  };

  return (
    <ScrollView
      style={styles.root}
      contentContainerStyle={styles.content}
      showsVerticalScrollIndicator={false}
    >
      {/* Brutalist Asymmetric Date Ticker (iOS-safe static font metrics + tap-to-today) */}
      <View style={[styles.dateHero, { borderBottomColor: tc.line }]}>
        <Pressable
          style={styles.dateLeft}
          onPress={() => {
            const today = formatDateKey(new Date());
            if (selectedDate !== today) {
              Haptics.selectionAsync();
              animateLayout();
              onChangeDate(today);
            }
          }}
        >
          <Text
            style={[styles.giantDay, { color: tc.ink }]}
            numberOfLines={1}
            allowFontScaling={false}
          >
            {dayNum}
          </Text>
          <View style={styles.dateMeta}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
              <TapeLabel
                text={formatReadableDate(selectedDate).toUpperCase()}
                bg={tc.darkPlate}
                color={tc.volt}
              />
              {atmosphere?.badge && (
                <TapeLabel
                  text={atmosphere.badge.text}
                  bg={
                    atmosphere.badge.tone === 'pr'
                      ? tc.volt
                      : atmosphere.badge.tone === 'calm'
                        ? tc.cobalt
                        : tc.signal
                  }
                  color={
                    atmosphere.badge.tone === 'pr'
                      ? tc.onVolt
                      : '#FFFFFF'
                  }
                />
              )}
              {selectedDate !== formatDateKey(new Date()) && (
                <Text style={[styles.jumpTodayTxt, { color: tc.signal }]}>↺ HÔM NAY</Text>
              )}
            </View>
            <Text
              style={[styles.dateMono, { color: tc.inkSecondary }]}
              numberOfLines={1}
              adjustsFontSizeToFit
            >
              {monthNum}.{yearNum} // {formatFullDate(selectedDate).split(',')[0].toUpperCase()}
            </Text>
          </View>
        </Pressable>

        <View style={styles.dateNav}>
          <Pressable
            onPress={() => {
              Haptics.selectionAsync();
              animateLayout();
              onChangeDate(shiftDateKey(selectedDate, -1));
            }}
            style={[styles.navKey, { backgroundColor: tc.surface, borderColor: tc.line, borderRadius: Math.min(theme.radius, 12) }]}
          >
            <Ionicons name="chevron-back" size={18} color={tc.ink} />
          </Pressable>
          <Pressable
            onPress={() => {
              Haptics.selectionAsync();
              animateLayout();
              onChangeDate(shiftDateKey(selectedDate, 1));
            }}
            style={[styles.navKey, { backgroundColor: tc.surface, borderColor: tc.line, borderRadius: Math.min(theme.radius, 12) }]}
          >
            <Ionicons name="chevron-forward" size={18} color={tc.ink} />
          </Pressable>
        </View>
      </View>

      {/* Dark OLED 20-Segment LED VU-Meter (Burn-Adjusted) */}
      <CalorieRing
        eaten={eaten}
        goal={targets.effectiveCalories}
        baseGoal={targets.baseCalories}
        burned={burned}
      />

      {/* Exposed 3-Column Macro Matrix */}
      <View style={[styles.matrix, { backgroundColor: tc.surface, borderColor: tc.line, borderRadius: Math.min(theme.radius, 16) }]}>
        {macroRows.map((m, idx) => (
          <View
            key={m.code}
            style={[
              styles.matrixCell,
              idx < 2 && [styles.matrixDivider, { borderRightColor: tc.line }],
            ]}
          >
            <View style={styles.matrixHead}>
              <Text style={[styles.matrixCode, { color: tc.inkTertiary }]}>[{m.code}]</Text>
              <Text style={[styles.matrixLabel, { color: tc.ink }]}>{m.label}</Text>
            </View>
            <Text style={[styles.matrixNum, { color: tc.ink }]}>
              {m.value}
              <Text style={[styles.matrixCap, { color: tc.inkSecondary }]}>/{m.goal}g</Text>
            </Text>
            <AnimatedBar
              ratio={m.value / Math.max(1, m.goal)}
              color={m.color}
              trackColor={tc.surfaceAlt}
              height={7}
            />
          </View>
        ))}
      </View>

      {/* Tactile Hardware Key Triggers (aligned single-line row) */}
      <View style={styles.actionRow}>
        <View style={{ flex: 1.08 }}>
          <HardwareKey
            shadowColor={tc.line}
            onPress={() => {
              Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
              onOpenCapture('meal');
            }}
            style={[styles.hwBtn, { backgroundColor: tc.signal, borderColor: tc.line, borderRadius: Math.min(theme.radius, 12) }]}
          >
            <Ionicons name="add" size={15} color={tc.onSignal} />
            <Text style={[styles.hwBtnTxt, { color: tc.onSignal }]} numberOfLines={1}>MÓN ĂN</Text>
          </HardwareKey>
        </View>
        <View style={{ flex: 0.92 }}>
          <HardwareKey
            shadowColor={tc.line}
            onPress={() => {
              Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
              onOpenStrengthToday();
            }}
            style={[styles.hwBtn, { backgroundColor: tc.volt, borderColor: tc.line, borderRadius: Math.min(theme.radius, 12) }]}
          >
            <Ionicons name="flash-outline" size={14} color={tc.onVolt} />
            <Text style={[styles.hwBtnTxt, { color: tc.onVolt }]} numberOfLines={1}>TẬP</Text>
          </HardwareKey>
        </View>
        <View style={{ flex: 0.95 }}>
          <HardwareKey
            shadowColor={tc.line}
            onPress={() => {
              Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
              onOpenCapture('moment');
            }}
            style={[styles.hwBtn, { backgroundColor: tc.surface, borderColor: tc.line, borderRadius: Math.min(theme.radius, 12) }]}
          >
            <Ionicons name="aperture-outline" size={14} color={tc.ink} />
            <Text style={[styles.hwBtnTxt, { color: tc.ink }]} numberOfLines={1}>35MM</Text>
          </HardwareKey>
        </View>
        <View style={{ flex: 0.78 }}>
          <HardwareKey
            shadowColor={tc.line}
            onPress={() => {
              Haptics.selectionAsync();
              onGoToAI();
            }}
            style={[styles.hwBtn, { backgroundColor: tc.cobalt, borderColor: tc.line, borderRadius: Math.min(theme.radius, 12) }]}
          >
            <Ionicons name="terminal-outline" size={14} color="#FFF" />
            <Text style={[styles.hwBtnTxt, { color: '#FFF' }]} numberOfLines={1}>AI</Text>
          </HardwareKey>
        </View>
      </View>

      {/* Smart Hydration Pro Strip (#1 Field Instrument) */}
      {showHydration && onAddHydration && onUndoHydration && (
        <HydrationStrip
          summary={hydrationSummary}
          layoutMode={layoutMode}
          onAddDrink={(t, v, l) => onAddHydration(selectedDate, t, v, l)}
          onUndoDrink={() => onUndoHydration(selectedDate)}
        />
      )}

      {/* Synthesizer Preset Bank — Quick-Add Favorites */}
      {favorites.length > 0 && (
        <View style={styles.presetBlock}>
          <View style={styles.presetHead}>
            <TapeLabel text="PRESET BANK // FAVORITES" bg={COLORS.volt} color={COLORS.ink} />
            <Text style={styles.presetHint}>TAP TO CLONE</Text>
          </View>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.presetScroll}
          >
            {favorites.map((fav, idx) => (
              <HardwareKey
                key={fav.id}
                shadowOffset={2}
                onPress={() => {
                  Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
                  animateLayout();
                  onQuickAddFavorite(fav);
                }}
                style={styles.presetKey}
              >
                <Text style={styles.presetCode}>[P{idx + 1}]</Text>
                <View style={{ maxWidth: 138 }}>
                  <Text style={styles.presetTitle} numberOfLines={1}>
                    {fav.title}
                  </Text>
                  <Text style={styles.presetSub}>
                    {fav.type === 'meal' ? `${fav.calories ?? 0} KCAL +` : 'SHOT +'}
                  </Text>
                </View>
              </HardwareKey>
            ))}
          </ScrollView>
        </View>
      )}

      {/* Diary Dossier Bar */}
      <Pressable
        onPress={() => {
          Haptics.selectionAsync();
          onGoToDiary();
        }}
        style={[styles.dossierBar, { backgroundColor: tc.surface, borderColor: tc.line, borderLeftColor: tc.signal, borderRadius: 20 }]}
      >
        <View style={{ flex: 1, gap: 4 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <TapeLabel text="FIELD NOTE" bg={tc.darkPlate} color={tc.volt} />
            {diary?.mood && <Text style={{ fontSize: 13 }}>{MOOD_META[diary.mood].emoji}</Text>}
          </View>
          <Text style={[styles.dossierTitle, { color: tc.ink }]} numberOfLines={1}>
            {diary ? diary.title : 'NO ENTRY FOR THIS DATE'}
          </Text>
          <Text style={[styles.dossierBody, { color: tc.inkSecondary }]} numberOfLines={2}>
            {diary
              ? diary.content
              : 'Chạm để mở sổ nhật ký & ghi lại hành trình hôm nay.'}
          </Text>
        </View>
        <Ionicons name="arrow-forward" size={20} color={tc.ink} />
      </Pressable>

      {/* Today's Split Reminder Banner */}
      {todayPlan && todayPlan.type !== 'rest' && (
        <Pressable
          onPress={() => {
            Haptics.selectionAsync();
            onOpenStrengthToday();
          }}
        >
          <GlassCard variant={theme.isDark ? 'dark' : 'light'} radius={20} contentStyle={{ flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12 }}>
            <View style={{ width: 34, height: 34, borderRadius: 12, backgroundColor: tc.volt, alignItems: 'center', justifyContent: 'center' }}>
              <Ionicons name={todayPlan.type === 'strength' ? 'barbell-outline' : 'flash-outline'} size={17} color={tc.onVolt} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={{ fontFamily: MONO, fontSize: 9, color: tc.cobalt }}>
                LỊCH HÔM NAY · {todayPlan.type === 'strength' ? `${todayPlan.exerciseIds.length} BÀI TẠ` : todayPlan.type.toUpperCase()}
              </Text>
              <Text style={{ fontFamily: DISPLAY, fontSize: 14, color: tc.ink }} numberOfLines={1}>
                {todayPlan.label}
              </Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color={tc.inkSecondary} />
          </GlassCard>
        </Pressable>
      )}

      {/* Exposed Field Log Timeline */}
      <View style={[styles.logHeader, { borderTopColor: tc.line }]}>
        <View>
          <Text style={[styles.logTitle, { color: tc.ink }]}>FIELD LOG</Text>
          <Text style={[styles.logSub, { color: tc.inkSecondary }]}>← SWIPE DEL  ·  SWIPE FAV →</Text>
        </View>
        <TapeLabel
          text={`${String(dayEntries.length).padStart(2, '0')} ITEMS`}
          bg={tc.surfaceAlt}
          color={tc.ink}
          style={{ borderWidth: 1, borderColor: tc.line }}
        />
      </View>

      {dayEntries.length === 0 ? (
        <View style={[styles.emptyBox, { backgroundColor: tc.surface, borderColor: tc.line }]}>
          <Text style={[styles.emptyCode, { color: tc.ink }]}>[ 00 // EMPTY ]</Text>
          <Text style={[styles.emptySub, { color: tc.inkSecondary }]}>
            Bấm MÓN ĂN, TẬP hoặc 35MM để ghi bản ghi đầu tiên.
          </Text>
        </View>
      ) : (
        <View style={{ gap: 10 }}>
          {dayEntries.map((entry, idx) => (
            <FadeSlideIn key={entry.id} delay={Math.min(idx * 40, 200)} offsetY={10}>
              <SwipeableRow
                isFavorite={entry.isFavorite}
                onDelete={() => confirmDelete(entry)}
                onToggleFavorite={() => {
                  animateLayout();
                  onToggleFavorite(entry.id);
                }}
              >
                <Pressable
                  onPress={() => {
                    Haptics.selectionAsync();
                    onEditEntry(entry);
                  }}
                  style={[styles.logRow, { backgroundColor: tc.surface, borderColor: tc.line, borderRadius: 20 }]}
                >
                  {/* Index rail */}
                  <View style={[styles.indexRail, { backgroundColor: tc.surfaceAlt, borderRightColor: tc.line }]}>
                    <Text style={[styles.indexNum, { color: tc.ink }]}>
                      {String(idx + 1).padStart(2, '0')}
                    </Text>
                    <Text style={[styles.indexTime, { color: tc.inkSecondary }]}>{formatTime(entry.createdAt)}</Text>
                    {entry.isFavorite && (
                      <View style={[styles.favDot, { backgroundColor: tc.volt, borderColor: tc.line }]}>
                        <Text style={[styles.favDotTxt, { color: tc.onVolt }]}>★</Text>
                      </View>
                    )}
                  </View>

                  <EntryVisual
                    entry={entry}
                    style={[styles.thumb, { borderColor: tc.line }]}
                    emojiSize={28}
                  />

                  <View style={styles.logBody}>
                    <View style={styles.logTop}>
                      <Text style={[styles.logType, { color: tc.inkSecondary }]}>
                        {entry.type === 'meal'
                          ? MEAL_META[entry.mealCategory ?? 'snack'].short.toUpperCase()
                          : entry.type === 'workout'
                            ? `${SPORT_META[entry.workout?.sport ?? 'other'].short}${entry.workout?.source === 'strava' ? ' // STRAVA' : ''}`
                            : 'MOMENT'}
                        {entry.aiEstimated ? ' // AI' : ''}
                      </Text>
                      {entry.type === 'meal' && (
                        <View style={[styles.kcalStamp, { backgroundColor: tc.signal, borderColor: tc.line }]}>
                          <Text style={[styles.kcalStampTxt, { color: tc.onSignal }]}>
                            {entry.calories ?? 0}
                          </Text>
                        </View>
                      )}
                      {entry.type === 'workout' && (
                        <View style={[styles.kcalStamp, { backgroundColor: tc.volt, borderColor: tc.line }]}>
                          <Text style={[styles.kcalStampTxt, { color: tc.onVolt }]}>
                            +{entry.workout?.caloriesBurned ?? entry.calories ?? 0}
                          </Text>
                        </View>
                      )}
                    </View>

                    <Text style={[styles.entryTitle, { color: tc.ink }]} numberOfLines={2}>
                      {entry.title}
                    </Text>

                    {entry.portionDescription ? (
                      <Text style={[styles.portionTxt, { color: tc.cobalt }]} numberOfLines={2}>
                        &gt; {entry.portionDescription}
                      </Text>
                    ) : null}

                    {entry.type === 'workout' && entry.workout ? (
                      <Text style={[styles.portionTxt, { color: tc.cobalt }]} numberOfLines={2}>
                        {[
                          entry.workout.durationMin ? `${entry.workout.durationMin}p` : '',
                          entry.workout.distanceKm ? `${entry.workout.distanceKm}km` : '',
                          entry.workout.pace ?? '',
                          entry.workout.avgHr ? `${entry.workout.avgHr}bpm` : '',
                        ]
                          .filter(Boolean)
                          .join(' · ')}
                      </Text>
                    ) : null}

                    {entry.note ? (
                      <Text style={[styles.entryNote, { color: tc.inkSecondary }]} numberOfLines={2}>
                        {entry.note}
                      </Text>
                    ) : null}

                    {entry.type === 'meal' && entry.macros ? (
                      <Text style={[styles.macroLine, { color: tc.inkTertiary }]}>
                        P:{entry.macros.protein} C:{entry.macros.carbs} F:{entry.macros.fat}
                      </Text>
                    ) : entry.location ? (
                      <Text style={[styles.macroLine, { color: tc.inkTertiary }]}>LOC // {entry.location.toUpperCase()}</Text>
                    ) : null}
                  </View>
                </Pressable>
              </SwipeableRow>
            </FadeSlideIn>
          ))}
        </View>
      )}
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: 'transparent' },
  content: { paddingHorizontal: 14, paddingTop: 12, paddingBottom: 162, gap: 14 },

  dateHero: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    paddingBottom: 8,
    borderBottomWidth: 1.5,
    borderBottomColor: COLORS.ink,
  },
  dateLeft: {
    flex: 1,
    flexShrink: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
  },
  giantDay: {
    fontFamily: DISPLAY_BLACK,
    fontSize: 52,
    lineHeight: 60,
    letterSpacing: -1.8,
    includeFontPadding: false,
    color: COLORS.ink,
    fontVariant: ['tabular-nums'],
    minWidth: 58,
  },
  dateMeta: { flexShrink: 1, gap: 4 },
  jumpTodayTxt: { fontFamily: MONO, fontSize: 9, letterSpacing: 0.4 },
  dateMono: {
    fontFamily: MONO,
    fontSize: 10.5,
    color: COLORS.inkSecondary,
    letterSpacing: 0.4,
  },
  dateNav: { flexDirection: 'row', gap: 6, flexShrink: 0 },
  navKey: {
    width: 36,
    height: 36,
    borderRadius: 3,
    borderWidth: 1.5,
    borderColor: COLORS.ink,
    backgroundColor: COLORS.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },

  matrix: {
    flexDirection: 'row',
    backgroundColor: COLORS.surface,
    borderWidth: 1.5,
    borderColor: COLORS.ink,
    borderRadius: 4,
  },
  matrixCell: { flex: 1, padding: 10, gap: 5 },
  matrixDivider: { borderRightWidth: 1.5, borderRightColor: COLORS.ink },
  matrixHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  matrixCode: { fontFamily: MONO, fontSize: 9.5, fontWeight: '700', color: COLORS.inkTertiary },
  matrixLabel: { fontFamily: MONO, fontSize: 9.5, fontWeight: '700', color: COLORS.ink },
  matrixNum: {
    fontFamily: DISPLAY,
    fontSize: 17,
    fontWeight: '800',
    color: COLORS.ink,
    fontVariant: ['tabular-nums'],
  },
  matrixCap: { fontSize: 11, fontWeight: '500', color: COLORS.inkSecondary },

  actionRow: { flexDirection: 'row', gap: 10, paddingRight: 3, paddingBottom: 3 },
  hwBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    borderWidth: 1.5,
    borderColor: COLORS.ink,
    borderRadius: 4,
    paddingVertical: 12,
    paddingHorizontal: 6,
  },
  hwBtnTxt: {
    fontFamily: MONO,
    fontSize: 10.5,
    fontWeight: '700',
    letterSpacing: 0.4,
    color: COLORS.ink,
  },

  presetBlock: { gap: 8 },
  presetHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  presetHint: { fontFamily: MONO, fontSize: 9, color: COLORS.inkSecondary, letterSpacing: 0.8 },
  presetScroll: { gap: 10, paddingRight: 6, paddingBottom: 4 },
  presetKey: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: COLORS.volt,
    borderWidth: 1.5,
    borderColor: COLORS.ink,
    borderRadius: 4,
    paddingHorizontal: 11,
    paddingVertical: 8,
  },
  presetCode: {
    fontFamily: MONO,
    fontSize: 11,
    fontWeight: '700',
    color: COLORS.ink,
    backgroundColor: COLORS.surface,
    paddingHorizontal: 4,
    paddingVertical: 2,
    borderWidth: 1,
    borderColor: COLORS.ink,
  },
  presetTitle: { fontSize: 12.5, fontWeight: '800', color: COLORS.ink },
  presetSub: { fontFamily: MONO, fontSize: 9.5, fontWeight: '700', color: COLORS.voltDark },

  dossierBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: COLORS.surface,
    borderWidth: 1.5,
    borderColor: COLORS.ink,
    borderLeftWidth: 6,
    borderLeftColor: COLORS.ink,
    borderRadius: 4,
    padding: 13,
  },
  dossierTitle: { fontFamily: DISPLAY, fontSize: 16, fontWeight: '800', color: COLORS.ink },
  dossierBody: { fontSize: 13, color: COLORS.inkSecondary, lineHeight: 18 },

  logHeader: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    paddingTop: 4,
    borderTopWidth: 1.5,
    borderTopColor: COLORS.ink,
  },
  logTitle: {
    fontFamily: DISPLAY,
    fontSize: 22,
    fontWeight: '900',
    letterSpacing: -0.4,
    color: COLORS.ink,
  },
  logSub: { fontFamily: MONO, fontSize: 9, color: COLORS.inkSecondary, letterSpacing: 0.7 },

  emptyBox: {
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: COLORS.ink,
    borderRadius: 4,
    padding: 26,
    alignItems: 'center',
    gap: 6,
    backgroundColor: COLORS.surface,
  },
  emptyCode: { fontFamily: MONO, fontSize: 13, fontWeight: '700', color: COLORS.ink },
  emptySub: { fontSize: 12.5, color: COLORS.inkSecondary, textAlign: 'center' },

  logRow: {
    flexDirection: 'row',
    backgroundColor: COLORS.surface,
    borderWidth: 1.5,
    borderColor: COLORS.ink,
    borderRadius: 4,
    overflow: 'hidden',
    alignItems: 'center',
    minHeight: 84,
  },
  indexRail: {
    width: 44,
    alignSelf: 'stretch',
    backgroundColor: COLORS.surfaceAlt,
    borderRightWidth: 1.5,
    borderRightColor: COLORS.ink,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 8,
    gap: 2,
  },
  indexNum: {
    fontFamily: DISPLAY,
    fontSize: 15,
    fontWeight: '900',
    color: COLORS.ink,
    fontVariant: ['tabular-nums'],
  },
  indexTime: {
    fontFamily: MONO,
    fontSize: 8.5,
    color: COLORS.inkSecondary,
    fontVariant: ['tabular-nums'],
  },
  favDot: {
    marginTop: 3,
    backgroundColor: COLORS.volt,
    borderWidth: 1,
    borderColor: COLORS.ink,
    paddingHorizontal: 3,
    borderRadius: 2,
  },
  favDotTxt: { fontSize: 9, color: COLORS.ink },
  thumb: {
    width: 72,
    height: 72,
    flexShrink: 0,
    borderRadius: 6,
    marginLeft: 8,
    marginVertical: 6,
    borderWidth: 1.2,
    borderColor: COLORS.ink,
  },
  logBody: { flex: 1, padding: 10, gap: 3, justifyContent: 'center' },
  logTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 6 },
  logType: { fontFamily: MONO, fontSize: 9.5, fontWeight: '700', color: COLORS.inkSecondary, letterSpacing: 0.6 },
  kcalStamp: {
    backgroundColor: COLORS.signal,
    borderWidth: 1,
    borderColor: COLORS.ink,
    paddingHorizontal: 6,
    paddingVertical: 1,
    borderRadius: 2,
  },
  kcalStampTxt: {
    fontFamily: MONO,
    fontSize: 10.5,
    fontWeight: '700',
    color: '#111111',
    fontVariant: ['tabular-nums'],
  },
  entryTitle: { fontSize: 14.5, fontWeight: '800', color: COLORS.ink, lineHeight: 18 },
  portionTxt: { fontFamily: MONO, fontSize: 10.5, color: COLORS.cobalt, lineHeight: 14 },
  entryNote: { fontSize: 12, color: COLORS.inkSecondary, lineHeight: 16 },
  macroLine: {
    fontFamily: MONO,
    fontSize: 9.5,
    color: COLORS.inkTertiary,
    marginTop: 2,
    fontVariant: ['tabular-nums'],
  },
});
