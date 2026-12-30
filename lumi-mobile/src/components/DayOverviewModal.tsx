import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import * as Haptics from 'expo-haptics';
import { Ionicons } from '@expo/vector-icons';
import {
  MEAL_META,
  MOOD_META,
  SPORT_META,
  type DiaryEntry,
  type ExerciseDef,
  type LogEntry,
  type StrengthSession,
  type UserSettings,
} from '../types';
import { formatFullDate, formatReadableDate, formatTime } from '../lib/dateUtils';
import { formatCardioSummary, isCardioExercise } from '../lib/exerciseCatalog';
import { computeDailyTargets } from '../lib/tdee';
import { useLayout } from '../lib/layoutContext';
import { MONO } from '../theme';
import { EntryVisual } from './EntryVisual';
import { LayoutCard, LayoutPaperShell, LayoutScreenHeader } from './LayoutPrimitives';

interface DayOverviewModalProps {
  visible: boolean;
  dateKey: string | null;
  diary?: DiaryEntry;
  entries: LogEntry[];
  strengthSession?: StrengthSession;
  catalog: ExerciseDef[];
  settings: UserSettings;
  onClose: () => void;
  onEditDiary: (dateKey: string) => void;
  onOpenStrength: (dateKey: string) => void;
  onEditEntry: (entry: LogEntry) => void;
}

export const DayOverviewModal: React.FC<DayOverviewModalProps> = ({
  visible,
  dateKey,
  diary,
  entries,
  strengthSession,
  catalog,
  settings,
  onClose,
  onEditDiary,
  onOpenStrength,
  onEditEntry,
}) => {
  const lp = useLayout();
  // Keep last non-null date mounted while iOS pageSheet animates dismissal
  // (returning null when visible flips false causes UIKit/Fabric SIGABRT crashes).
  const [displayDate, setDisplayDate] = useState<string | null>(dateKey);
  const pendingActionRef = useRef<(() => void) | null>(null);
  const fallbackTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (visible && dateKey) {
      setDisplayDate(dateKey);
    }
  }, [visible, dateKey]);

  const flushPendingAction = useCallback(() => {
    if (fallbackTimerRef.current) {
      clearTimeout(fallbackTimerRef.current);
      fallbackTimerRef.current = null;
    }
    const action = pendingActionRef.current;
    pendingActionRef.current = null;
    if (action) {
      action();
    }
  }, []);

  useEffect(() => {
    return () => {
      if (fallbackTimerRef.current) {
        clearTimeout(fallbackTimerRef.current);
        fallbackTimerRef.current = null;
      }
      pendingActionRef.current = null;
    };
  }, []);

  const closeAndRun = useCallback(
    (action: () => void) => {
      Haptics.selectionAsync();
      pendingActionRef.current = action;
      onClose();
      if (fallbackTimerRef.current) clearTimeout(fallbackTimerRef.current);
      // iOS triggers native onDismiss when pageSheet finishes closing; fallback handles Android/web/edge cases.
      fallbackTimerRef.current = setTimeout(
        flushPendingAction,
        Platform.OS === 'ios' ? 650 : 80
      );
    },
    [onClose, flushPendingAction]
  );

  const handlePlainClose = useCallback(() => {
    Haptics.selectionAsync();
    pendingActionRef.current = null;
    if (fallbackTimerRef.current) {
      clearTimeout(fallbackTimerRef.current);
      fallbackTimerRef.current = null;
    }
    onClose();
  }, [onClose]);

  const activeDate = visible ? dateKey ?? displayDate : displayDate;

  const dayData = useMemo(() => {
    if (!activeDate) {
      return {
        meals: [] as LogEntry[],
        standaloneWorkouts: [] as LogEntry[],
        moments: [] as LogEntry[],
        eaten: 0,
        burned: 0,
        protein: 0,
        carbs: 0,
        fat: 0,
      };
    }
    const dayItems = entries.filter((e) => e.date === activeDate);
    const meals = dayItems
      .filter((e) => e.type === 'meal')
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
    const workouts = dayItems
      .filter((e) => e.type === 'workout')
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
    const standaloneWorkouts = strengthSession
      ? workouts.filter(
          (w) =>
            w.id !== strengthSession.linkedEntryId &&
            w.id !== `entry-gym-${activeDate}`
        )
      : workouts;
    const moments = dayItems
      .filter((e) => e.type === 'moment')
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt));

    const eaten = meals.reduce((s, m) => s + (m.calories ?? 0), 0);
    const burned = workouts.reduce(
      (s, w) => s + (w.workout?.caloriesBurned ?? w.calories ?? 0),
      0
    );
    const protein = meals.reduce((s, m) => s + (m.macros?.protein ?? 0), 0);
    const carbs = meals.reduce((s, m) => s + (m.macros?.carbs ?? 0), 0);
    const fat = meals.reduce((s, m) => s + (m.macros?.fat ?? 0), 0);
    return { meals, standaloneWorkouts, moments, eaten, burned, protein, carbs, fat };
  }, [activeDate, entries, strengthSession]);

  const targets = computeDailyTargets(settings, dayData.burned);
  const diaryPhotoEntry: LogEntry | null = diary?.photoUri
    ? {
        id: `preview-${diary.id}`,
        type: 'moment',
        date: diary.date,
        createdAt: diary.updatedAt,
        title: diary.title,
        photoUri: diary.photoUri,
        mood: diary.mood,
      }
    : null;
  const strengthPhotoEntry: LogEntry | null = strengthSession?.photoUri
    ? {
        id: `preview-${strengthSession.id}`,
        type: 'workout',
        date: strengthSession.date,
        createdAt: strengthSession.updatedAt,
        title: strengthSession.title,
        photoUri: strengthSession.photoUri,
      }
    : null;

  return (
    <Modal
      visible={visible && Boolean(activeDate)}
      animationType="slide"
      presentationStyle="pageSheet"
      onDismiss={flushPendingAction}
      onRequestClose={handlePlainClose}
    >
      {activeDate ? (
      <View
        style={
          Platform.OS === 'web'
            ? { flex: 1, backgroundColor: '#121212', alignItems: 'center' }
            : { flex: 1 }
        }
      >
        <SafeAreaView
          style={[
            styles.root,
            { backgroundColor: lp.canvasBg },
            Platform.OS === 'web' && {
              width: '100%',
              maxWidth: 430,
              borderLeftWidth: 2,
              borderRightWidth: 2,
              borderColor: '#3A3A36',
            },
          ]}
          edges={['top', 'bottom']}
        >
          <ScrollView
            style={{ flex: 1 }}
            contentContainerStyle={styles.scroll}
            showsVerticalScrollIndicator={false}
          >
            <LayoutPaperShell>
              <LayoutScreenHeader
                eyebrow={`DAY DOSSIER // ${formatReadableDate(activeDate).toUpperCase()}`}
                title={formatFullDate(activeDate)}
                accentColor={lp.accent}
                right={
                  <Pressable
                    onPress={handlePlainClose}
                    style={[
                      styles.closeBtn,
                      {
                        backgroundColor: lp.isPaperRoll ? '#ECEEE8' : lp.surfaceAlt,
                        borderColor: lp.border,
                      },
                    ]}
                    hitSlop={8}
                  >
                    <Ionicons name="close" size={20} color={lp.ink} />
                  </Pressable>
                }
              />

              {/* Daily Nutrition KPI Strip */}
              <LayoutCard contentStyle={styles.kpiRow} routeColor={lp.accent2}>
                <View style={styles.kpiItem}>
                  <Text style={[styles.kpiLbl, { fontFamily: lp.monoFont, color: lp.muted }]}>
                    NẠP
                  </Text>
                  <Text style={[styles.kpiVal, { fontFamily: lp.monoFont, color: lp.ink }]}>
                    {dayData.eaten.toLocaleString('vi-VN')}
                  </Text>
                </View>
                <View style={[styles.kpiDiv, { backgroundColor: lp.border }]} />
                <View style={styles.kpiItem}>
                  <Text style={[styles.kpiLbl, { fontFamily: lp.monoFont, color: lp.muted }]}>
                    ĐỐT
                  </Text>
                  <Text style={[styles.kpiVal, { fontFamily: lp.monoFont, color: lp.positive }]}>
                    +{dayData.burned.toLocaleString('vi-VN')}
                  </Text>
                </View>
                <View style={[styles.kpiDiv, { backgroundColor: lp.border }]} />
                <View style={styles.kpiItem}>
                  <Text style={[styles.kpiLbl, { fontFamily: lp.monoFont, color: lp.muted }]}>
                    MỤC TIÊU
                  </Text>
                  <Text style={[styles.kpiVal, { fontFamily: lp.monoFont, color: lp.ink }]}>
                    {targets.effectiveCalories.toLocaleString('vi-VN')}
                  </Text>
                </View>
                <View style={[styles.kpiDiv, { backgroundColor: lp.border }]} />
                <View style={styles.kpiItem}>
                  <Text style={[styles.kpiLbl, { fontFamily: lp.monoFont, color: lp.muted }]}>
                    P / C / F
                  </Text>
                  <Text style={[styles.macroMini, { fontFamily: lp.monoFont, color: lp.accent3 }]}>
                    {dayData.protein}/{dayData.carbs}/{dayData.fat}g
                  </Text>
                </View>
              </LayoutCard>

              {/* Section 1: Written Diary (single editable entry per day) */}
              <LayoutCard contentStyle={{ padding: 14, gap: 10 }} routeColor={lp.accent}>
                <View style={styles.secHead}>
                  <Text style={[styles.secTitle, { fontFamily: lp.cardTitleFont, color: lp.ink }]}>
                    Nhật ký viết
                  </Text>
                  <Pressable
                    onPress={() => closeAndRun(() => onEditDiary(activeDate))}
                    style={[
                      styles.actionPill,
                      { backgroundColor: lp.accent2, borderRadius: lp.chipRadius },
                    ]}
                  >
                    <Ionicons
                      name={diary ? 'create-outline' : 'add'}
                      size={13}
                      color={lp.onAccent2}
                    />
                    <Text style={{ fontFamily: lp.monoFont, fontSize: 10, color: lp.onAccent2 }}>
                      {diary ? 'CHỈNH SỬA' : 'VIẾT NGÀY NÀY'}
                    </Text>
                  </Pressable>
                </View>

                {diary ? (
                  <>
                    <View style={styles.metaLine}>
                      <Text style={{ fontSize: 15 }}>
                        {(MOOD_META[diary.mood] ?? MOOD_META.calm).emoji}
                      </Text>
                      <View
                        style={[
                          styles.tagBadge,
                          {
                            backgroundColor: lp.surfaceAlt,
                            borderColor: lp.border,
                            borderRadius: lp.chipRadius,
                          },
                        ]}
                      >
                        <Text style={{ fontFamily: lp.monoFont, fontSize: 9.5, color: lp.ink }}>
                          {diary.tag}
                        </Text>
                      </View>
                      <Text style={{ fontFamily: lp.monoFont, fontSize: 9.5, color: lp.tertiary }}>
                        Cập nhật {formatTime(diary.updatedAt)}
                      </Text>
                    </View>

                    {diaryPhotoEntry ? (
                      <EntryVisual
                        entry={diaryPhotoEntry}
                        style={[styles.heroPhoto, { borderRadius: lp.innerRadius }]}
                        emojiSize={42}
                      />
                    ) : null}

                    <Text style={[styles.diaryTitle, { fontFamily: lp.cardTitleFont, color: lp.ink }]}>
                      {diary.title}
                    </Text>
                    {diary.content ? (
                      <Text style={[styles.diaryBody, { fontFamily: lp.bodyFont, color: lp.muted }]}>
                        {diary.content}
                      </Text>
                    ) : null}
                    {diary.highlight ? (
                      <Text style={[styles.highlightTxt, { fontFamily: lp.monoFont, color: lp.accent3 }]}>
                        ✦ {diary.highlight}
                      </Text>
                    ) : null}
                  </>
                ) : (
                  <Text style={{ fontFamily: lp.bodyFont, fontSize: 13, color: lp.muted }}>
                    Chưa có bài nhật ký viết cho ngày này. Chạm nút ở góc phải để ghi lại — mỗi ngày 1 bài duy nhất, sửa thêm/bớt thoải mái.
                  </Text>
                )}
              </LayoutCard>

              {/* Section 2: Meals Eaten (with square photos) */}
              <LayoutCard contentStyle={{ padding: 14, gap: 10 }} routeColor={lp.accent2}>
                <View style={styles.secHead}>
                  <Text style={[styles.secTitle, { fontFamily: lp.cardTitleFont, color: lp.ink }]}>
                    Món đã ăn ({dayData.meals.length})
                  </Text>
                  <Text style={{ fontFamily: lp.monoFont, fontSize: 10.5, color: lp.muted }}>
                    {dayData.eaten.toLocaleString('vi-VN')} KCAL
                  </Text>
                </View>

                {dayData.meals.length === 0 ? (
                  <Text style={{ fontFamily: lp.bodyFont, fontSize: 13, color: lp.muted }}>
                    Chưa ghi món ăn nào trong ngày này.
                  </Text>
                ) : (
                  <View style={{ gap: 8 }}>
                    {dayData.meals.map((meal) => (
                      <Pressable
                        key={meal.id}
                        onPress={() => closeAndRun(() => onEditEntry(meal))}
                        style={[
                          styles.itemRow,
                          {
                            backgroundColor: lp.surfaceAlt,
                            borderColor: lp.border,
                            borderRadius: lp.innerRadius,
                          },
                        ]}
                      >
                        <EntryVisual
                          entry={meal}
                          style={[styles.squareThumb, { borderRadius: Math.max(8, lp.innerRadius - 4) }]}
                          emojiSize={26}
                        />
                        <View style={{ flex: 1, gap: 2 }}>
                          <Text
                            style={{ fontFamily: lp.monoFont, fontSize: 9, color: lp.tertiary }}
                          >
                            {(MEAL_META[meal.mealCategory ?? 'snack'] ?? MEAL_META.snack).short.toUpperCase()} · {formatTime(meal.createdAt)}
                          </Text>
                          <Text
                            style={{ fontFamily: lp.boldFont, fontSize: 14, color: lp.ink }}
                            numberOfLines={1}
                          >
                            {meal.title}
                          </Text>
                          {meal.macros ? (
                            <Text
                              style={{ fontFamily: lp.monoFont, fontSize: 10, color: lp.muted }}
                            >
                              P:{meal.macros.protein} C:{meal.macros.carbs} F:{meal.macros.fat}
                            </Text>
                          ) : null}
                        </View>
                        <View style={[styles.kcalPill, { backgroundColor: lp.accent, borderRadius: 8 }]}>
                          <Text style={{ fontFamily: MONO, fontSize: 11, color: lp.onAccent }}>
                            {meal.calories ?? 0}
                          </Text>
                        </View>
                      </Pressable>
                    ))}
                  </View>
                )}
              </LayoutCard>

              {/* Section 3: Strength & Cardio Workouts */}
              <LayoutCard contentStyle={{ padding: 14, gap: 10 }} routeColor={lp.accent3}>
                <View style={styles.secHead}>
                  <Text style={[styles.secTitle, { fontFamily: lp.cardTitleFont, color: lp.ink }]}>
                    Tập luyện & Tập tạ
                  </Text>
                  <Pressable
                    onPress={() => closeAndRun(() => onOpenStrength(activeDate))}
                    style={[
                      styles.actionPill,
                      {
                        backgroundColor: lp.surfaceAlt,
                        borderWidth: 1,
                        borderColor: lp.border,
                        borderRadius: lp.chipRadius,
                      },
                    ]}
                  >
                    <Ionicons name="barbell-outline" size={13} color={lp.ink} />
                    <Text style={{ fontFamily: lp.monoFont, fontSize: 10, color: lp.ink }}>
                      {strengthSession ? 'MỞ TẬP TẠ' : 'GHI TẬP TẠ'}
                    </Text>
                  </Pressable>
                </View>

                {strengthSession ? (
                  <View style={{ gap: 9 }}>
                    {strengthPhotoEntry ? (
                      <EntryVisual
                        entry={strengthPhotoEntry}
                        style={[styles.heroPhoto, { borderRadius: lp.innerRadius }]}
                        emojiSize={42}
                      />
                    ) : null}
                    <View style={styles.secHead}>
                      <Text style={{ fontFamily: lp.boldFont, fontSize: 15, color: lp.ink, flex: 1 }}>
                        {strengthSession.title}
                      </Text>
                      <Text style={{ fontFamily: lp.monoFont, fontSize: 10.5, color: lp.positive }}>
                        +{strengthSession.estimatedCalories} kcal
                      </Text>
                    </View>
                    <Text style={{ fontFamily: lp.monoFont, fontSize: 10, color: lp.muted }}>
                      {strengthSession.durationMin} phút
                      {strengthSession.totalVolume > 0
                        ? ` · Volume ${strengthSession.totalVolume.toLocaleString('vi-VN')} kg`
                        : ''}
                    </Text>

                    <View style={{ gap: 6 }}>
                      {(Array.isArray(strengthSession.exercises)
                        ? strengthSession.exercises
                        : []
                      ).map((ex, idx) => {
                        const safeSets = Array.isArray(ex.sets) ? ex.sets : [];
                        const cardioMode = isCardioExercise(ex, catalog);
                        const hasPR = !cardioMode && safeSets.some((st) => st.isPR);
                        return (
                          <View
                            key={`${ex.exerciseId}-${idx}`}
                            style={[
                              styles.exSummaryRow,
                              {
                                backgroundColor: lp.surfaceAlt,
                                borderColor: lp.border,
                                borderRadius: Math.max(8, lp.innerRadius - 4),
                              },
                            ]}
                          >
                            <View style={{ flex: 1 }}>
                              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                                <Text style={{ fontFamily: lp.boldFont, fontSize: 13, color: lp.ink }} numberOfLines={1}>
                                  {ex.name}
                                </Text>
                                {hasPR ? (
                                  <View style={styles.prBadge}>
                                    <Text style={{ fontFamily: MONO, fontSize: 8.5, color: '#111' }}>
                                      PR!
                                    </Text>
                                  </View>
                                ) : null}
                              </View>
                              <Text style={{ fontFamily: lp.monoFont, fontSize: 9.5, color: lp.muted, marginTop: 2 }}>
                                {cardioMode
                                  ? formatCardioSummary(ex.exerciseId, ex.cardio)
                                  : safeSets
                                      .map((st) => `${st.weightKg}kg×${st.reps}`)
                                      .join('  ·  ')}
                              </Text>
                            </View>
                          </View>
                        );
                      })}
                    </View>
                  </View>
                ) : null}

                {dayData.standaloneWorkouts.map((w) => (
                  <Pressable
                    key={w.id}
                    onPress={() => closeAndRun(() => onEditEntry(w))}
                    style={[
                      styles.itemRow,
                      {
                        backgroundColor: lp.surfaceAlt,
                        borderColor: lp.border,
                        borderRadius: lp.innerRadius,
                      },
                    ]}
                  >
                    <EntryVisual
                      entry={w}
                      style={[styles.squareThumb, { borderRadius: Math.max(8, lp.innerRadius - 4) }]}
                      emojiSize={26}
                    />
                    <View style={{ flex: 1, gap: 2 }}>
                      <Text style={{ fontFamily: lp.monoFont, fontSize: 9, color: lp.tertiary }}>
                        {(SPORT_META[w.workout?.sport ?? 'other'] ?? SPORT_META.other).short} · {formatTime(w.createdAt)}
                      </Text>
                      <Text style={{ fontFamily: lp.boldFont, fontSize: 14, color: lp.ink }} numberOfLines={1}>
                        {w.title}
                      </Text>
                      <Text style={{ fontFamily: lp.monoFont, fontSize: 10, color: lp.muted }}>
                        {w.workout?.durationMin ? `${w.workout.durationMin}p` : ''}
                        {w.workout?.distanceKm ? ` · ${w.workout.distanceKm} km` : ''}
                        {w.workout?.pace ? ` · ${w.workout.pace}` : ''}
                      </Text>
                    </View>
                    <Text style={{ fontFamily: MONO, fontSize: 11, color: lp.positive }}>
                      +{w.workout?.caloriesBurned ?? w.calories ?? 0}
                    </Text>
                  </Pressable>
                ))}

                {!strengthSession && dayData.standaloneWorkouts.length === 0 ? (
                  <Text style={{ fontFamily: lp.bodyFont, fontSize: 13, color: lp.muted }}>
                    Chưa có buổi tập nào trong ngày này.
                  </Text>
                ) : null}
              </LayoutCard>

              {/* Section 4: Other Moments */}
              {dayData.moments.length > 0 ? (
                <LayoutCard contentStyle={{ padding: 14, gap: 10 }} routeColor={lp.accent}>
                  <Text style={[styles.secTitle, { fontFamily: lp.cardTitleFont, color: lp.ink }]}>
                    Khoảnh khắc khác ({dayData.moments.length})
                  </Text>
                  <ScrollView
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    contentContainerStyle={{ gap: 10 }}
                  >
                    {dayData.moments.map((m) => (
                      <Pressable
                        key={m.id}
                        onPress={() => closeAndRun(() => onEditEntry(m))}
                        style={{ width: 92, gap: 4 }}
                      >
                        <EntryVisual
                          entry={m}
                          style={[styles.momentThumb, { borderRadius: lp.innerRadius }]}
                          emojiSize={28}
                        />
                        <Text
                          style={{ fontFamily: lp.bodyFont, fontSize: 11, color: lp.ink }}
                          numberOfLines={1}
                        >
                          {m.title}
                        </Text>
                      </Pressable>
                    ))}
                  </ScrollView>
                </LayoutCard>
              ) : null}
            </LayoutPaperShell>
          </ScrollView>
        </SafeAreaView>
      </View>
      ) : null}
    </Modal>
  );
};

const styles = StyleSheet.create({
  root: { flex: 1 },
  scroll: { paddingHorizontal: 14, paddingTop: 12, paddingBottom: 38, gap: 13 },
  closeBtn: {
    width: 36,
    height: 36,
    borderRadius: 999,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  kpiRow: {
    paddingVertical: 12,
    paddingHorizontal: 10,
    flexDirection: 'row',
    alignItems: 'center',
  },
  kpiItem: { flex: 1, alignItems: 'center', gap: 2 },
  kpiDiv: { width: 1, height: 26 },
  kpiLbl: { fontSize: 8.5, letterSpacing: 0.6 },
  kpiVal: { fontSize: 14.5, fontVariant: ['tabular-nums'] },
  macroMini: { fontSize: 10.5, fontVariant: ['tabular-nums'] },
  secHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  secTitle: { fontSize: 16.5 },
  actionPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  metaLine: { flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' },
  tagBadge: { borderWidth: 1, paddingHorizontal: 8, paddingVertical: 2 },
  heroPhoto: { width: '100%', aspectRatio: 1.35 },
  diaryTitle: { fontSize: 18 },
  diaryBody: { fontSize: 13.5, lineHeight: 20 },
  highlightTxt: { fontSize: 11.5 },
  itemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 8,
    borderWidth: 1,
  },
  squareThumb: { width: 58, height: 58 },
  kcalPill: { paddingHorizontal: 8, paddingVertical: 4 },
  exSummaryRow: { borderWidth: 1, paddingHorizontal: 10, paddingVertical: 8 },
  prBadge: {
    backgroundColor: '#D4FF00',
    paddingHorizontal: 6,
    paddingVertical: 1,
    borderRadius: 999,
  },
  momentThumb: { width: 92, height: 92 },
});
