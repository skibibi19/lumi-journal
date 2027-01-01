import React, { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  useWindowDimensions,
  View,
} from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import * as Haptics from 'expo-haptics';
import { Ionicons } from '@expo/vector-icons';
import Svg, { Circle, Line, Polyline, Rect, Text as SvgText } from 'react-native-svg';
import {
  SPORT_META,
  type DailyHydrationMap,
  type DailyStepsMap,
  type DailyWeightMap,
  type DiaryEntry,
  type EntryType,
  type ExerciseDef,
  type LogEntry,
  type StrengthSession,
  type UserSettings,
} from '../types';
import { formatDateKey, getDayNumber, shiftDateKey } from '../lib/dateUtils';
import { computeHydrationStats } from '../lib/hydrationEngine';
import { calculateTDEE, computeAdaptiveTDEE, computeDailyTargets, DEFAULT_BIOMETRICS } from '../lib/tdee';
import { computeMuscleRecovery, computeWeeklyCalorieShield } from '../lib/muscleRecovery';
import { discoverPersonalCorrelations } from '../lib/correlationEngine';
import { estimateStepsFromImageWithAI, generateWeeklyCoachWithAI } from '../lib/aiService';
import { playSound } from '../lib/soundEngine';
import { DISPLAY, MONO, SANS, SANS_BOLD, useTheme } from '../theme';
import { HardwareKey, TapeLabel } from '../components/ArtElements';
import { AnimatedBar, DirectionalSlideView, animateLayout } from '../components/AppleMotion';
import { SlidingSegmented } from '../components/SlidingSegmented';
import { MuscleMapCard } from '../components/MuscleMapCard';
import { DayOverviewModal } from '../components/DayOverviewModal';
import { useLayout } from '../lib/layoutContext';
import { LayoutPaperShell, LayoutScreenHeader } from '../components/LayoutPrimitives';

interface ProgressScreenProps {
  entries: LogEntry[];
  diaries?: DiaryEntry[];
  catalog?: ExerciseDef[];
  stepsMap: DailyStepsMap;
  weightsMap: DailyWeightMap;
  hydrationMap?: DailyHydrationMap;
  strengthSessions: StrengthSession[];
  settings: UserSettings;
  userEmail: string | null;
  syncingStrava: boolean;
  onUpdateSteps: (date: string, count: number, source?: 'manual' | 'ai') => void;
  onUpdateWeight: (date: string, weightKg: number) => void;
  onApplyAdaptiveTDEE: (tdee: number) => void;
  onSaveSettings?: (next: UserSettings) => void;
  onSyncStrava: () => Promise<void>;
  onOpenCapture: (type: EntryType) => void;
  onEditEntry?: (entry: LogEntry) => void;
  onJumpToDiaryDate?: (dateKey: string) => void;
  onJumpToStrengthDate?: (dateKey: string) => void;
  onGoToSettings: () => void;
}

type PeriodDays = 7 | 14 | 30;
type MetricTab = 'calories' | 'protein' | 'burned' | 'steps';
type StatSection = 'overview' | 'body' | 'discover';
const STAT_SECTIONS: StatSection[] = ['overview', 'body', 'discover'];

const CHART_HEIGHT = 152;

export const ProgressScreen: React.FC<ProgressScreenProps> = ({
  entries,
  diaries = [],
  catalog = [],
  stepsMap,
  weightsMap,
  hydrationMap = {},
  strengthSessions,
  settings,
  userEmail,
  syncingStrava,
  onUpdateSteps,
  onUpdateWeight,
  onApplyAdaptiveTDEE,
  onSaveSettings,
  onSyncStrava,
  onOpenCapture,
  onEditEntry,
  onJumpToDiaryDate,
  onJumpToStrengthDate,
  onGoToSettings,
}) => {
  const { theme } = useTheme();
  const lp = useLayout();
  const tc = theme.colors;
  const { width: rawWinWidth } = useWindowDimensions();
  const chartWidth = Math.max(220, Math.min(rawWinWidth > 60 ? rawWinWidth : 390, 430) - 58);

  const [section, setSection] = useState<StatSection>('overview');
  const [period, setPeriod] = useState<PeriodDays>(7);
  const [metric, setMetric] = useState<MetricTab>('calories');
  const [evidenceDate, setEvidenceDate] = useState<string | null>(null);
  const [evidenceOpen, setEvidenceOpen] = useState(false);

  const handleSwitchSection = (next: StatSection) => {
    if (next === section) return;
    setSection(next);
  };

  const todayKey = formatDateKey(new Date());
  const todayStepsValue = stepsMap[todayKey] ?? 0;
  const [stepsInput, setStepsInput] = useState(String(todayStepsValue));
  const [readingStepsAI, setReadingStepsAI] = useState(false);

  // Morning weight + Adaptive TDEE + AI Weekly Coach state
  const todayWeightVal = weightsMap[todayKey];
  const [weightInput, setWeightInput] = useState(
    todayWeightVal ? String(todayWeightVal) : String(settings.biometrics?.weightKg ?? '')
  );
  const [coachText, setCoachText] = useState('');
  const [coachLive, setCoachLive] = useState(false);
  const [coachBusy, setCoachBusy] = useState(false);

  useEffect(() => {
    if (todayWeightVal) setWeightInput(String(todayWeightVal));
  }, [todayWeightVal, todayKey]);

  const formulaTDEE = useMemo(
    () => calculateTDEE({ ...DEFAULT_BIOMETRICS, ...(settings.biometrics ?? {}) }).tdee,
    [settings.biometrics]
  );
  const adaptive = useMemo(
    () => computeAdaptiveTDEE(weightsMap, entries, formulaTDEE),
    [weightsMap, entries, formulaTDEE]
  );

  const weightSeries = useMemo(() => {
    const keys = Object.keys(weightsMap).sort().slice(-14);
    return keys.map((date, idx) => {
      const windowSlice = keys.slice(Math.max(0, idx - 6), idx + 1);
      const avg7 =
        windowSlice.reduce((s, k) => s + weightsMap[k], 0) / windowSlice.length;
      return { date, raw: weightsMap[date], avg7: Number(avg7.toFixed(2)) };
    });
  }, [weightsMap]);

  const strengthPeriodStats = useMemo(() => {
    const startKey = shiftDateKey(todayKey, -(period - 1));
    const list = strengthSessions.filter((s) => s.date >= startKey && s.date <= todayKey);
    const totalVolume = list.reduce((s, x) => s + (x.totalVolume ?? 0), 0);
    const prs = list.reduce(
      (s, x) =>
        s + x.exercises.reduce((es, ex) => es + ex.sets.filter((st) => st.isPR).length, 0),
      0
    );
    return { count: list.length, totalVolume, prs };
  }, [strengthSessions, period, todayKey]);

  const handleRunWeeklyCoach = async () => {
    setCoachBusy(true);
    try {
      const res = await generateWeeklyCoachWithAI({
        entries,
        strengthSessions,
        weights: weightsMap,
        settings,
        todayKey,
      });
      setCoachText(res.summary);
      setCoachLive(res.usedLiveAI);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    } finally {
      setCoachBusy(false);
    }
  };

  const handleSaveWeight = () => {
    const val = Number(weightInput.replace(',', '.'));
    if (!Number.isFinite(val) || val <= 20 || val >= 300) {
      Alert.alert('Cân nặng chưa hợp lệ', 'Nhập số kg trong khoảng 20–300 nhé.');
      return;
    }
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    onUpdateWeight(todayKey, Number(val.toFixed(2)));
  };

  // Keep input synced when steps update from cloud pull or date rollover
  useEffect(() => {
    setStepsInput(String(todayStepsValue));
  }, [todayStepsValue, todayKey]);

  const dayStats = useMemo(() => {
    const keys = Array.from({ length: period }, (_, i) =>
      shiftDateKey(todayKey, i - (period - 1))
    );
    return keys.map((date) => {
      const dayEntries = entries.filter((e) => e.date === date);
      const meals = dayEntries.filter((e) => e.type === 'meal');
      const workouts = dayEntries.filter((e) => e.type === 'workout');

      const caloriesIn = meals.reduce((s, m) => s + (m.calories ?? 0), 0);
      const protein = meals.reduce((s, m) => s + (m.macros?.protein ?? 0), 0);
      const carbs = meals.reduce((s, m) => s + (m.macros?.carbs ?? 0), 0);
      const fat = meals.reduce((s, m) => s + (m.macros?.fat ?? 0), 0);
      const burned = workouts.reduce(
        (s, w) => s + (w.workout?.caloriesBurned ?? w.calories ?? 0),
        0
      );
      const targets = computeDailyTargets(settings, burned);
      const steps = stepsMap[date] ?? 0;
      const logged = meals.length > 0 || workouts.length > 0;
      const onTarget =
        meals.length > 0 &&
        caloriesIn >= targets.effectiveCalories * 0.8 &&
        caloriesIn <= targets.effectiveCalories * 1.15;

      return {
        date,
        caloriesIn,
        protein,
        carbs,
        fat,
        burned,
        steps,
        effectiveGoal: targets.effectiveCalories,
        proteinGoal: targets.proteinGoal,
        workouts,
        logged,
        onTarget,
      };
    });
  }, [entries, stepsMap, settings, period, todayKey]);

  const loggedDays = dayStats.filter((d) => d.logged);
  const mealDays = dayStats.filter((d) => d.caloriesIn > 0);
  const divisor = Math.max(1, mealDays.length);

  const avgCal = Math.round(mealDays.reduce((s, d) => s + d.caloriesIn, 0) / divisor);
  const avgP = Math.round(mealDays.reduce((s, d) => s + d.protein, 0) / divisor);
  const avgC = Math.round(mealDays.reduce((s, d) => s + d.carbs, 0) / divisor);
  const avgF = Math.round(mealDays.reduce((s, d) => s + d.fat, 0) / divisor);
  const totalBurned = dayStats.reduce((s, d) => s + d.burned, 0);
  const totalSteps = dayStats.reduce((s, d) => s + d.steps, 0);
  const avgSteps = Math.round(totalSteps / period);

  const onTargetDays = dayStats.filter((d) => d.onTarget).length;
  const disciplinePct = Math.round((loggedDays.length / period) * 100);
  const targetHitPct = mealDays.length > 0 ? Math.round((onTargetDays / mealDays.length) * 100) : 0;

  // Current streak ending today (or yesterday if today not logged yet)
  const streak = useMemo(() => {
    let count = 0;
    const allDates = new Set(
      entries.filter((e) => e.type === 'meal' || e.type === 'workout').map((e) => e.date)
    );
    let cursor = allDates.has(todayKey) ? todayKey : shiftDateKey(todayKey, -1);
    while (allDates.has(cursor) && count < 365) {
      count++;
      cursor = shiftDateKey(cursor, -1);
    }
    return count;
  }, [entries, todayKey]);

  const allWorkouts = useMemo(() => {
    const startKey = shiftDateKey(todayKey, -(period - 1));
    return entries
      .filter((e) => e.type === 'workout' && e.date >= startKey && e.date <= todayKey)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }, [entries, period, todayKey]);

  const totalWorkoutMin = allWorkouts.reduce(
    (s, w) => s + (w.workout?.durationMin ?? 0),
    0
  );
  const runsCount = allWorkouts.filter((w) => w.workout?.sport === 'run').length;
  const swimsCount = allWorkouts.filter((w) => w.workout?.sport === 'swim').length;

  const macroKcalTotal = Math.max(1, avgP * 4 + avgC * 4 + avgF * 9);
  const actualPPct = Math.round(((avgP * 4) / macroKcalTotal) * 100);
  const actualCPct = Math.round(((avgC * 4) / macroKcalTotal) * 100);
  const actualFPct = Math.max(0, 100 - actualPPct - actualCPct);
  const targetTargets = computeDailyTargets(settings, 0);

  const stepsGoal = settings.biometrics?.dailyStepsGoal ?? 8000;
  const todaySteps = stepsMap[todayKey] ?? 0;

  // Chart data scaling
  const metricValues = dayStats.map((d) =>
    metric === 'calories'
      ? d.caloriesIn
      : metric === 'protein'
        ? d.protein
        : metric === 'burned'
          ? d.burned
          : d.steps
  );
  const refLineValue =
    metric === 'calories'
      ? settings.dailyCalorieGoal
      : metric === 'protein'
        ? targetTargets.proteinGoal
        : metric === 'steps'
          ? stepsGoal
          : 0;
  const maxChartVal = Math.max(
    refLineValue > 0 ? refLineValue * 1.15 : 10,
    ...metricValues,
    metric === 'burned' ? 400 : 10
  );
  const barGap = period <= 7 ? 8 : period <= 14 ? 4 : 2;
  const barW = Math.max(
    4,
    (chartWidth - barGap * (dayStats.length - 1)) / Math.max(1, dayStats.length)
  );
  const refY =
    refLineValue > 0
      ? CHART_HEIGHT - 22 - (refLineValue / maxChartVal) * (CHART_HEIGHT - 34)
      : null;

  const muscleReport = useMemo(
    () =>
      computeMuscleRecovery({
        strengthSessions,
        catalog,
        workouts: entries.filter((e) => e.type === 'workout'),
        todayKey,
      }),
    [strengthSessions, catalog, entries, todayKey]
  );

  const shieldReport = useMemo(
    () =>
      computeWeeklyCalorieShield({
        entries,
        settings,
        todayKey,
      }),
    [entries, settings, todayKey]
  );

  const hydrationStats = useMemo(
    () =>
      computeHydrationStats({
        hydrationMap,
        entries,
        strengthSessions,
        settings,
        todayKey,
        periodDays: period,
      }),
    [hydrationMap, entries, strengthSessions, settings, todayKey, period]
  );

  const correlationReport = useMemo(
    () =>
      discoverPersonalCorrelations({
        entries,
        diaries,
        strengthSessions,
        stepsMap,
        weightsMap,
        hydrationMap,
        settings,
        todayKey,
      }),
    [entries, diaries, strengthSessions, stepsMap, weightsMap, hydrationMap, settings, todayKey]
  );

  const handleSaveManualSteps = () => {
    const val = Math.max(0, Math.round(Number(stepsInput) || 0));
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    onUpdateSteps(todayKey, val, 'manual');
  };

  const handlePickStepsScreenshot = async () => {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      Alert.alert('Cần quyền thư viện ảnh', 'Cho phép Vault đọc ảnh màn hình Garmin nhé.');
      return;
    }
    const res = await ImagePicker.launchImageLibraryAsync({
      allowsEditing: false,
      quality: 0.72,
      base64: true,
    });
    if (res.canceled || !res.assets[0]?.base64) return;
    setReadingStepsAI(true);
    try {
      const parsed = await estimateStepsFromImageWithAI({
        imageBase64: res.assets[0].base64,
        mimeType: 'image/jpeg',
        apiKey: settings.geminiApiKey,
      });
      setStepsInput(String(parsed.steps));
      onUpdateSteps(todayKey, parsed.steps, 'ai');
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      Alert.alert('Đã đọc bước chân!', parsed.note);
    } catch (err) {
      Alert.alert(
        'Không đọc được ảnh',
        err instanceof Error ? err.message : 'Thử lại sau nhé.'
      );
    } finally {
      setReadingStepsAI(false);
    }
  };

  const cardStyle = lp.isPaperRoll
    ? {
        backgroundColor: '#FAFBF8',
        borderColor: 'rgba(28,32,28,0.2)',
        borderWidth: 0,
        borderBottomWidth: 1,
        borderStyle: 'dashed' as const,
        borderRadius: 0,
        paddingHorizontal: 2,
      }
    : lp.id === 'transit'
      ? {
          backgroundColor: lp.cardBg,
          borderColor: lp.border,
          borderWidth: 1,
          borderLeftWidth: 4,
          borderLeftColor: lp.routeAccent ?? '#16A34A',
          borderRadius: lp.cardRadius,
        }
      : {
          backgroundColor: lp.cardBg,
          borderColor: lp.border,
          borderWidth: 1,
          borderRadius: lp.cardRadius,
        };

  return (
    <View style={styles.root}>
    <ScrollView
      style={styles.root}
      contentContainerStyle={styles.content}
      showsVerticalScrollIndicator={false}
    >
      <LayoutPaperShell>
      {/* Architecture-aware Header */}
      <LayoutScreenHeader
        eyebrow={lp.id === 'kinfolk' ? 'Tổng quan tiến độ' : 'TELEMETRY // ANALYTICS v3.2'}
        title="Tiến độ"
        accentColor={lp.accent2}
        right={
          section === 'overview' ? (
            <SlidingSegmented
              options={[
                { key: 7, label: '7D' },
                { key: 14, label: '14D' },
                { key: 30, label: '30D' },
              ]}
              value={period}
              onChange={(next) => {
                animateLayout();
                setPeriod(next as PeriodDays);
              }}
              trackBg={lp.id === 'metro' ? 'rgba(0,0,0,0.28)' : lp.surfaceAlt}
              trackBorder={lp.id === 'metro' ? 'rgba(255,255,255,0.25)' : lp.border}
              pillBg={lp.id === 'metro' ? '#FFFFFF' : lp.accent2}
              activeColor={lp.id === 'metro' ? '#0030B4' : lp.onAccent2}
              inactiveColor={lp.id === 'metro' ? '#FFFFFF' : lp.ink}
              fontFamily={lp.monoFont}
              fontSize={10.5}
              height={32}
              minOptionWidth={38}
              radius={lp.chipRadius}
            />
          ) : undefined
        }
      />

      {/* Phase 2 Anti-Clutter 3-Tab STAT Hub */}
      <SlidingSegmented
        options={[
          { key: 'overview', label: 'Tổng quan' },
          { key: 'body', label: 'Cơ thể & Tuần' },
          { key: 'discover', label: 'Khám phá' },
        ]}
        value={section}
        onChange={(v) => handleSwitchSection(v as StatSection)}
        trackBg={lp.id === 'metro' ? 'rgba(0,0,0,0.28)' : lp.surfaceAlt}
        trackBorder={lp.id === 'metro' ? 'rgba(255,255,255,0.25)' : lp.border}
        pillBg={lp.id === 'metro' ? '#FFFFFF' : lp.accent}
        activeColor={lp.id === 'metro' ? '#0030B4' : lp.onAccent}
        inactiveColor={lp.id === 'metro' ? '#FFFFFF' : lp.ink}
        fontFamily={lp.monoFont}
        fontSize={10.5}
        height={38}
        radius={lp.chipRadius}
      />

      <DirectionalSlideView
        activeIndex={STAT_SECTIONS.indexOf(section)}
        style={{ gap: 14 }}
      >
      {section === 'overview' && (
        <>

      {/* Discipline / Kỷ luật Panel */}
      <View
        style={[
          styles.oled,
          {
            backgroundColor: lp.id === 'metro' ? '#FF5400' : lp.oledBg,
            borderColor: lp.border,
            borderRadius: lp.cardRadius,
          },
        ]}
      >
        <View style={styles.rowBetween}>
          <Text style={[styles.oledCode, { fontFamily: lp.monoFont, color: lp.id === 'metro' ? 'rgba(255,255,255,0.85)' : '#8E8C84' }]}>
            DISCIPLINE // {period} DAYS
          </Text>
          <TapeLabel text={`${disciplinePct}% LOGGED`} bg={lp.accent2} color={lp.onAccent2} style={{ borderRadius: lp.chipRadius }} />
        </View>

        <View style={styles.kpiRow}>
          <View style={styles.kpiCell}>
            <Text style={styles.kpiLabel}>STREAK</Text>
            <Text style={[styles.kpiBig, { color: tc.volt }]}>
              {streak}
              <Text style={styles.kpiUnit}>d</Text>
            </Text>
          </View>
          <View style={[styles.kpiCell, styles.kpiDivider]}>
            <Text style={styles.kpiLabel}>ĐẠT MỤC TIÊU</Text>
            <Text style={styles.kpiBig}>
              {targetHitPct}
              <Text style={styles.kpiUnit}>%</Text>
            </Text>
          </View>
          <View style={[styles.kpiCell, styles.kpiDivider]}>
            <Text style={styles.kpiLabel}>ĐỐT TỔNG</Text>
            <Text style={[styles.kpiBig, { color: tc.signal }]}>
              {totalBurned >= 1000 ? `${(totalBurned / 1000).toFixed(1)}k` : totalBurned}
            </Text>
          </View>
        </View>
        <Text style={styles.oledHint}>
          * Ngày đạt mục tiêu = nạp trong khoảng 80%–115% (Base + Workout Burn).
        </Text>
      </View>

      {/* Hydration Pro Summary Card */}
      <View style={[styles.card, cardStyle]}>
        <View style={styles.rowBetween}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <Ionicons name="water-outline" size={16} color="#0EA5E9" />
            <Text style={[styles.cardTitle, { color: tc.ink }]}>Nước uống ({period} ngày)</Text>
          </View>
          <TapeLabel
            text={`STREAK ${hydrationStats.streakDays}D`}
            bg="#0EA5E9"
            color="#FFFFFF"
            style={{ borderRadius: lp.chipRadius }}
          />
        </View>
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <View style={{ flex: 1 }}>
            <Text style={{ fontFamily: MONO, fontSize: 9.5, color: tc.inkSecondary }}>HÔM NAY</Text>
            <Text style={{ fontFamily: MONO, fontSize: 16, color: tc.ink, marginTop: 2 }}>
              {hydrationStats.todaySummary.totalMl.toLocaleString('vi-VN')} ml
            </Text>
            <Text style={{ fontFamily: SANS, fontSize: 11, color: tc.inkSecondary }}>
              / {hydrationStats.todaySummary.effectiveGoalMl.toLocaleString('vi-VN')} ml ({hydrationStats.todaySummary.percent}%)
            </Text>
          </View>
          <View style={{ flex: 1 }}>
            <Text style={{ fontFamily: MONO, fontSize: 9.5, color: tc.inkSecondary }}>TRUNG BÌNH</Text>
            <Text style={{ fontFamily: MONO, fontSize: 16, color: '#0EA5E9', marginTop: 2 }}>
              {hydrationStats.avgMl.toLocaleString('vi-VN')} ml
            </Text>
            <Text style={{ fontFamily: SANS, fontSize: 11, color: tc.inkSecondary }}>
              Đạt ≥85%: {hydrationStats.daysMet}/{period} ngày
            </Text>
          </View>
        </View>
      </View>

      {/* Interactive SVG Chart Card */}
      <View style={[styles.card, cardStyle]}>
        <View style={styles.rowBetween}>
          <Text style={[styles.cardTitle, { color: tc.ink }]}>Biểu đồ {period} ngày</Text>
          <Text style={[styles.avgBadge, { color: tc.inkSecondary }]}>
            TB:{' '}
            {metric === 'calories'
              ? `${avgCal} kcal`
              : metric === 'protein'
                ? `${avgP}g`
                : metric === 'burned'
                  ? `${Math.round(totalBurned / period)} kcal`
                  : `${avgSteps.toLocaleString('vi-VN')} bước`}
          </Text>
        </View>

        <View style={styles.metricRow}>
          {(
            [
              { id: 'calories', label: 'CALO' },
              { id: 'protein', label: 'ĐẠM (P)' },
              { id: 'burned', label: 'ĐỐT' },
              { id: 'steps', label: 'BƯỚC' },
            ] as const
          ).map((m) => {
            const active = metric === m.id;
            return (
              <Pressable
                key={m.id}
                onPress={() => {
                  Haptics.selectionAsync();
                  animateLayout();
                  setMetric(m.id);
                }}
                style={[
                  styles.metricKey,
                  {
                    backgroundColor: active ? tc.darkPlate : tc.bg,
                    borderColor: active ? tc.volt : tc.line,
                  },
                ]}
              >
                <Text style={[styles.metricTxt, { color: active ? tc.volt : tc.ink }]}>
                  {m.label}
                </Text>
              </Pressable>
            );
          })}
        </View>

        <View style={{ alignItems: 'center', marginTop: 4 }}>
          <Svg width={chartWidth} height={CHART_HEIGHT}>
            {refY !== null && refY > 6 && (
              <Line
                x1={0}
                y1={refY}
                x2={chartWidth}
                y2={refY}
                stroke={tc.inkSecondary}
                strokeWidth={1}
                strokeDasharray="4,4"
              />
            )}
            {dayStats.map((d, idx) => {
              const val = metricValues[idx];
              const h = Math.max(
                val > 0 ? 4 : 2,
                (val / maxChartVal) * (CHART_HEIGHT - 34)
              );
              const x = idx * (barW + barGap);
              const y = CHART_HEIGHT - 22 - h;
              const isToday = d.date === todayKey;
              const fill =
                val === 0
                  ? tc.surfaceAlt
                  : isToday
                    ? tc.signal
                    : metric === 'burned'
                      ? tc.cobalt
                      : metric === 'protein'
                        ? tc.ink
                        : tc.volt;

              const showLabel =
                period <= 7 || (period === 14 && idx % 2 === 1) || (period === 30 && idx % 5 === 4) || isToday;

              return (
                <React.Fragment key={d.date}>
                  <Rect
                    x={x}
                    y={y}
                    width={barW}
                    height={h}
                    rx={period <= 7 ? 3 : 1}
                    fill={fill}
                    stroke={val > 0 && theme.borderWidth > 1 ? tc.line : 'none'}
                    strokeWidth={val > 0 && period <= 14 ? 0.8 : 0}
                  />
                  {showLabel && (
                    <SvgText
                      x={x + barW / 2}
                      y={CHART_HEIGHT - 6}
                      fontSize={9}
                      fill={isToday ? tc.signal : tc.inkSecondary}
                      fontWeight={isToday ? 'bold' : 'normal'}
                      textAnchor="middle"
                    >
                      {getDayNumber(d.date)}
                    </SvgText>
                  )}
                </React.Fragment>
              );
            })}
          </Svg>
        </View>
      </View>

      {/* Macro Averages vs Target % */}
      <View style={[styles.card, cardStyle]}>
        <View style={styles.rowBetween}>
          <Text style={[styles.cardTitle, { color: tc.ink }]}>Trung bình Macro</Text>
          <Text style={[styles.avgBadge, { color: tc.inkSecondary }]}>
            THỰC TẾ vs MỤC TIÊU
          </Text>
        </View>
        {[
          {
            label: 'ĐẠM (P)',
            avg: avgP,
            goal: targetTargets.proteinGoal,
            pct: actualPPct,
            targetPct: targetTargets.split.proteinPct,
            color: tc.ink,
          },
          {
            label: 'CARB (C)',
            avg: avgC,
            goal: targetTargets.carbsGoal,
            pct: actualCPct,
            targetPct: targetTargets.split.carbsPct,
            color: tc.cobalt,
          },
          {
            label: 'BÉO (F)',
            avg: avgF,
            goal: targetTargets.fatGoal,
            pct: actualFPct,
            targetPct: targetTargets.split.fatPct,
            color: tc.signal,
          },
        ].map((row) => (
          <View key={row.label} style={{ gap: 4 }}>
            <View style={styles.rowBetween}>
              <Text style={[styles.macroRowLabel, { color: tc.ink }]}>{row.label}</Text>
              <Text style={[styles.macroRowVal, { color: tc.inkSecondary }]}>
                {row.avg}g / {row.goal}g · {row.pct}% (mục tiêu {row.targetPct}%)
              </Text>
            </View>
            <AnimatedBar
              ratio={row.avg / Math.max(1, row.goal)}
              color={row.color}
              trackColor={tc.surfaceAlt}
              height={8}
            />
          </View>
        ))}
      </View>

      {/* Daily Steps Tracker (Manual + AI Garmin Screenshot) */}
      <View style={[styles.card, cardStyle]}>
        <View style={styles.rowBetween}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 7 }}>
            <Ionicons name="footsteps-outline" size={18} color={tc.ink} />
            <Text style={[styles.cardTitle, { color: tc.ink }]}>Bước chân hôm nay</Text>
          </View>
          <TapeLabel
            text={`${Math.round((todaySteps / Math.max(1, stepsGoal)) * 100)}%`}
            bg={todaySteps >= stepsGoal ? tc.volt : tc.surfaceAlt}
            color={todaySteps >= stepsGoal ? tc.onVolt : tc.ink}
            style={{ borderWidth: 1, borderColor: tc.line }}
          />
        </View>

        <Text style={[styles.stepsBig, { color: tc.ink }]}>
          {todaySteps.toLocaleString('vi-VN')}
          <Text style={[styles.stepsCap, { color: tc.inkSecondary }]}>
            {' '}/ {stepsGoal.toLocaleString('vi-VN')} bước
          </Text>
        </Text>

        <AnimatedBar
          ratio={todaySteps / Math.max(1, stepsGoal)}
          color={tc.cobalt}
          trackColor={tc.surfaceAlt}
          height={9}
        />

        <View style={styles.stepsControls}>
          <TextInput
            value={stepsInput}
            onChangeText={setStepsInput}
            keyboardType="number-pad"
            placeholder="VD: 8500"
            placeholderTextColor={tc.inkTertiary}
            style={[
              styles.stepsInput,
              { backgroundColor: tc.bg, borderColor: tc.line, color: tc.ink },
            ]}
          />
          <Pressable
            onPress={() => {
              const next = Math.max(0, todaySteps + 1000);
              setStepsInput(String(next));
              onUpdateSteps(todayKey, next, 'manual');
              Haptics.selectionAsync();
            }}
            style={[styles.stepChip, { backgroundColor: tc.bg, borderColor: tc.line }]}
          >
            <Text style={[styles.stepChipTxt, { color: tc.ink }]}>+1K</Text>
          </Pressable>
          <Pressable
            onPress={handleSaveManualSteps}
            style={[styles.stepSaveBtn, { backgroundColor: tc.volt, borderColor: tc.line }]}
          >
            <Text style={[styles.stepSaveTxt, { color: tc.onVolt }]}>LƯU</Text>
          </Pressable>
        </View>

        <Pressable
          onPress={handlePickStepsScreenshot}
          disabled={readingStepsAI}
          style={[styles.aiStepsBtn, { borderColor: tc.line, backgroundColor: tc.bg }]}
        >
          {readingStepsAI ? (
            <ActivityIndicator size="small" color={tc.cobalt} />
          ) : (
            <Ionicons name="scan-outline" size={16} color={tc.cobalt} />
          )}
          <Text style={[styles.aiStepsTxt, { color: tc.ink }]}>
            {readingStepsAI ? 'Đang đọc ảnh...' : 'Đọc số bước từ ảnh Garmin Connect (AI)'}
          </Text>
        </Pressable>
      </View>

      {/* Morning Weight Trend & Adaptive TDEE */}
      <View style={[styles.card, cardStyle]}>
        <View style={styles.rowBetween}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 7 }}>
            <Ionicons name="scale-outline" size={18} color={tc.ink} />
            <Text style={[styles.cardTitle, { color: tc.ink }]}>Cân nặng & Adaptive TDEE</Text>
          </View>
          <TapeLabel
            text={adaptive.ready ? `${adaptive.tdee} KCAL` : `${adaptive.weightDays}/7 NGÀY`}
            bg={adaptive.ready ? tc.volt : tc.surfaceAlt}
            color={adaptive.ready ? tc.onVolt : tc.ink}
            style={{ borderWidth: 1, borderColor: tc.line }}
          />
        </View>

        <View style={styles.stepsControls}>
          <TextInput
            value={weightInput}
            onChangeText={setWeightInput}
            keyboardType="decimal-pad"
            placeholder="VD: 68.2"
            placeholderTextColor={tc.inkTertiary}
            style={[
              styles.stepsInput,
              { backgroundColor: tc.bg, borderColor: tc.line, color: tc.ink },
            ]}
          />
          <Pressable
            onPress={handleSaveWeight}
            style={[styles.stepSaveBtn, { backgroundColor: tc.volt, borderColor: tc.line }]}
          >
            <Text style={[styles.stepSaveTxt, { color: tc.onVolt }]}>LƯU KG</Text>
          </Pressable>
        </View>

        {weightSeries.length >= 2 && (() => {
          const vals = weightSeries.flatMap((w) => [w.raw, w.avg7]);
          const minW = Math.min(...vals) - 0.5;
          const maxW = Math.max(...vals) + 0.5;
          const span = Math.max(1, maxW - minW);
          const wChartH = 100;
          const toX = (i: number) =>
            weightSeries.length === 1
              ? chartWidth / 2
              : (i / (weightSeries.length - 1)) * (chartWidth - 20) + 10;
          const toY = (v: number) =>
            wChartH - 18 - ((v - minW) / span) * (wChartH - 28);
          const avgPoints = weightSeries.map((w, i) => `${toX(i)},${toY(w.avg7)}`).join(' ');
          return (
            <View style={{ alignItems: 'center' }}>
              <Svg width={chartWidth} height={wChartH}>
                <Polyline
                  points={avgPoints}
                  fill="none"
                  stroke={tc.cobalt}
                  strokeWidth={2.5}
                />
                {weightSeries.map((w, i) => (
                  <Circle
                    key={w.date}
                    cx={toX(i)}
                    cy={toY(w.raw)}
                    r={3.5}
                    fill={tc.signal}
                  />
                ))}
              </Svg>
              <Text style={{ fontFamily: MONO, fontSize: 9, color: tc.inkSecondary }}>
                Chấm cam: cân ngày · Đường xanh: TB trượt 7 ngày ({weightSeries[weightSeries.length - 1].avg7} kg)
              </Text>
            </View>
          );
        })()}

        <Text style={[styles.emptyHint, { color: tc.inkSecondary, textAlign: 'left', paddingVertical: 2 }]}>
          {adaptive.note}
        </Text>
        {adaptive.ready && (
          <Pressable
            onPress={() => {
              Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
              onApplyAdaptiveTDEE(adaptive.tdee);
            }}
            style={[styles.stepSaveBtn, { backgroundColor: tc.darkPlate, borderColor: tc.line, paddingVertical: 10 }]}
          >
            <Text style={[styles.stepSaveTxt, { color: tc.volt }]}>
              ÁP DỤNG {adaptive.tdee.toLocaleString('vi-VN')} KCAL LÀM MỤC TIÊU NỀN
            </Text>
          </Pressable>
        )}
      </View>

      {/* AI Weekly Coach Card */}
      <View style={[styles.card, cardStyle]}>
        <View style={styles.rowBetween}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 7 }}>
            <Ionicons name="sparkles" size={18} color={tc.cobalt} />
            <Text style={[styles.cardTitle, { color: tc.ink }]}>AI Weekly Coach</Text>
          </View>
          <TapeLabel
            text={`${strengthPeriodStats.count} TẠ · ${strengthPeriodStats.prs} PR`}
            bg={tc.volt}
            color={tc.onVolt}
            style={{ borderWidth: 1, borderColor: tc.line }}
          />
        </View>
        <Text style={{ fontFamily: MONO, fontSize: 10, color: tc.inkSecondary }}>
          Volume {period}D: {strengthPeriodStats.totalVolume.toLocaleString('vi-VN')} kg
        </Text>
        <Pressable
          onPress={handleRunWeeklyCoach}
          disabled={coachBusy}
          style={[styles.hwBtn, { backgroundColor: tc.cobalt, borderColor: tc.line }]}
        >
          {coachBusy ? (
            <ActivityIndicator size="small" color="#FFF" />
          ) : (
            <Ionicons name="analytics-outline" size={16} color="#FFF" />
          )}
          <Text style={[styles.hwBtnTxt, { color: '#FFF' }]}>
            {coachBusy ? 'Đang phân tích tuần...' : 'NHẬN XÉT 7 NGÀY QUA'}
          </Text>
        </Pressable>
        {coachText ? (
          <View style={{ backgroundColor: tc.bg, borderRadius: 12, padding: 12, borderWidth: 1, borderColor: tc.line, gap: 4 }}>
            <Text style={{ fontFamily: MONO, fontSize: 9, color: tc.cobalt }}>
              {coachLive ? '● GEMINI COACH' : '○ LOCAL COACH'}
            </Text>
            <Text style={{ fontFamily: SANS, fontSize: 13, lineHeight: 19, color: tc.ink }}>
              {coachText}
            </Text>
          </View>
        ) : null}
      </View>

      {/* Workouts & Garmin/Strava Sync Summary */}
      <View style={[styles.card, cardStyle]}>
        <View style={styles.rowBetween}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 7 }}>
            <Ionicons name="flash-outline" size={18} color={tc.signal} />
            <Text style={[styles.cardTitle, { color: tc.ink }]}>
              Tập luyện ({allWorkouts.length} buổi)
            </Text>
          </View>
          <Text style={[styles.avgBadge, { color: tc.inkSecondary }]}>
            {totalWorkoutMin} phút · {runsCount} Run · {swimsCount} Swim
          </Text>
        </View>

        <View style={{ flexDirection: 'row', gap: 8 }}>
          <View style={{ flex: 1 }}>
            <HardwareKey
              shadowOffset={2}
              shadowColor={tc.line}
              onPress={() => onOpenCapture('workout')}
              style={[styles.hwBtn, { backgroundColor: tc.signal, borderColor: tc.line }]}
            >
              <Ionicons name="add" size={16} color={tc.onSignal} />
              <Text style={[styles.hwBtnTxt, { color: tc.onSignal }]}>GHI BUỔI TẬP</Text>
            </HardwareKey>
          </View>
          <View style={{ flex: 1 }}>
            <HardwareKey
              shadowOffset={2}
              shadowColor={tc.line}
              onPress={() => {
                if (!userEmail) {
                  onGoToSettings();
                } else {
                  onSyncStrava();
                }
              }}
              style={[styles.hwBtn, { backgroundColor: '#FC4C02', borderColor: tc.line }]}
            >
              {syncingStrava ? (
                <ActivityIndicator size="small" color="#FFF" />
              ) : (
                <Ionicons name="sync-outline" size={15} color="#FFF" />
              )}
              <Text style={[styles.hwBtnTxt, { color: '#FFF' }]}>
                {userEmail ? 'SYNC STRAVA' : 'CẤU HÌNH STRAVA'}
              </Text>
            </HardwareKey>
          </View>
        </View>

        {allWorkouts.length === 0 ? (
          <Text style={[styles.emptyHint, { color: tc.inkSecondary }]}>
            Chưa có buổi tập nào trong {period} ngày qua.
          </Text>
        ) : (
          <View style={{ gap: 7 }}>
            {allWorkouts.slice(0, 6).map((w) => {
              const m = w.workout;
              const sport = m?.sport ?? 'other';
              return (
                <View
                  key={w.id}
                  style={[
                    styles.workoutItem,
                    { backgroundColor: tc.bg, borderColor: tc.line },
                  ]}
                >
                  <Text style={{ fontSize: 20 }}>{SPORT_META[sport].icon}</Text>
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.wTitle, { color: tc.ink }]} numberOfLines={1}>
                      {w.title}
                    </Text>
                    <Text style={[styles.wMeta, { color: tc.inkSecondary }]}>
                      {w.date.slice(5)} · {m?.durationMin ?? 0}p
                      {m?.distanceKm ? ` · ${m.distanceKm}km` : ''}
                      {m?.pace ? ` · ${m.pace}` : ''}
                      {m?.avgHr ? ` · ${m.avgHr}bpm` : ''}
                    </Text>
                  </View>
                  <View style={[styles.wBurn, { backgroundColor: tc.volt, borderColor: tc.line }]}>
                    <Text style={[styles.wBurnTxt, { color: tc.onVolt }]}>
                      +{m?.caloriesBurned ?? w.calories ?? 0}
                    </Text>
                  </View>
                </View>
              );
            })}
          </View>
        )}
      </View>
      </>
      )}

      {section === 'body' && (
        <>
          <MuscleMapCard report={muscleReport} cardStyle={cardStyle} />

          {/* Weekly Calorie Bank — Cheat Day Shield */}
          <View style={[styles.card, cardStyle]}>
            <View style={styles.rowBetween}>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={{ fontFamily: lp.monoFont, fontSize: 9.5, color: lp.muted, letterSpacing: 0.8 }}>
                  WEEKLY CALORIE BANK // 7D
                </Text>
                <Text style={[styles.cardTitle, { fontFamily: lp.cardTitleFont, color: lp.ink }]}>
                  Ngân sách Calo tuần (Cheat Day Shield)
                </Text>
              </View>
              <TapeLabel
                text={
                  shieldReport.netDeltaKcal === 0
                    ? 'CÂN BẰNG'
                    : `${shieldReport.netDeltaKcal > 0 ? '+' : ''}${shieldReport.netDeltaKcal} KCAL`
                }
                bg={
                  shieldReport.status === 'cushioning'
                    ? '#F59E0B'
                    : shieldReport.status === 'refuel'
                      ? '#22C55E'
                      : lp.accent2
                }
                color={shieldReport.status === 'balanced' ? lp.onAccent2 : '#111111'}
                style={{ borderRadius: lp.chipRadius }}
              />
            </View>

            <View
              style={{
                backgroundColor: lp.oledBg,
                borderRadius: lp.innerRadius,
                padding: 13,
                gap: 6,
              }}
            >
              <View style={styles.rowBetween}>
                <View>
                  <Text style={{ fontFamily: MONO, fontSize: 8.5, color: '#8E8C84' }}>
                    MỤC TIÊU GỐC HÔM NAY
                  </Text>
                  <Text style={{ fontFamily: DISPLAY, fontSize: 20, color: '#F7F6F0' }}>
                    {shieldReport.baseTodayTarget.toLocaleString('vi-VN')} kcal
                  </Text>
                </View>
                <Ionicons name="arrow-forward" size={16} color="#D4FF00" />
                <View style={{ alignItems: 'flex-end' }}>
                  <Text style={{ fontFamily: MONO, fontSize: 8.5, color: '#D4FF00' }}>
                    MỤC TIÊU SAU SAN NHẸ
                  </Text>
                  <Text style={{ fontFamily: DISPLAY, fontSize: 20, color: '#D4FF00' }}>
                    {shieldReport.shieldTodayTarget.toLocaleString('vi-VN')} kcal
                  </Text>
                </View>
              </View>
              <Text style={{ fontFamily: lp.bodyFont, fontSize: 11.5, color: '#D6D4CC' }}>
                {shieldReport.detail}
              </Text>
            </View>

            {/* 7-day miniature balance bars */}
            <View style={{ gap: 6 }}>
              {shieldReport.dayBreakdown.map((d) => {
                const ratio = d.logged ? d.consumed / Math.max(1, d.target) : 0;
                const over = ratio > 1.12;
                return (
                  <View key={d.date} style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                    <Text style={{ fontFamily: lp.monoFont, fontSize: 10, width: 42, color: lp.muted }}>
                      {d.date === todayKey ? 'NAY' : d.date.slice(5)}
                    </Text>
                    <View style={{ flex: 1 }}>
                      <AnimatedBar
                        ratio={Math.min(1.25, ratio) / 1.25}
                        color={!d.logged ? lp.surfaceAlt : over ? '#F59E0B' : lp.accent3}
                        trackColor={lp.surfaceAlt}
                        height={7}
                      />
                    </View>
                    <Text
                      style={{
                        fontFamily: lp.monoFont,
                        fontSize: 9.5,
                        width: 86,
                        textAlign: 'right',
                        color: d.logged ? lp.ink : lp.tertiary,
                      }}
                    >
                      {d.logged ? `${d.consumed}/${d.target}` : 'Chưa ghi'}
                    </Text>
                  </View>
                );
              })}
            </View>

            {onSaveSettings && (
              <View style={[styles.rowBetween, { paddingTop: 4 }]}>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={{ fontFamily: lp.boldFont, fontSize: 12.5, color: lp.ink }}>
                    Tự động bật lá chắn Cheat Day Shield
                  </Text>
                  <Text style={{ fontFamily: lp.bodyFont, fontSize: 11, color: lp.muted }}>
                    Luôn giới hạn mức san êm ±80–150 kcal/ngày, không bao giờ ép dưới ngưỡng an toàn
                  </Text>
                </View>
                <Switch
                  value={Boolean(settings.calorieShieldEnabled)}
                  onValueChange={(next) => {
                    Haptics.selectionAsync();
                    playSound('switch', lp.id);
                    onSaveSettings({ ...settings, calorieShieldEnabled: next });
                  }}
                  trackColor={{ false: lp.surfaceAlt, true: lp.accent }}
                />
              </View>
            )}
          </View>
        </>
      )}

      {section === 'discover' && (
        <>
          <View style={[styles.card, cardStyle]}>
            <View style={styles.rowBetween}>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={{ fontFamily: lp.monoFont, fontSize: 9.5, color: lp.muted, letterSpacing: 0.8 }}>
                  ON-DEVICE CORRELATION ENGINE
                </Text>
                <Text style={[styles.cardTitle, { fontFamily: lp.cardTitleFont, color: lp.ink }]}>
                  Quy luật cơ thể của riêng bạn
                </Text>
              </View>
              <TapeLabel
                text={`${correlationReport.totalTrackedDays} NGÀY`}
                bg={lp.accent2}
                color={lp.onAccent2}
                style={{ borderRadius: lp.chipRadius }}
              />
            </View>
            <Text style={{ fontFamily: lp.bodyFont, fontSize: 12, color: lp.muted }}>
              Phân tích 100% cục bộ trên máy từ dữ liệu thật 60 ngày gần nhất — chỉ mở khóa các quy luật đủ mẫu kiểm chứng (n ≥ 5) và cho phép chạm vào ngày dẫn chứng để đối chiếu.
            </Text>
          </View>

          {correlationReport.insights.length > 0 ? (
            correlationReport.insights.map((ins, idx) => (
              <View key={ins.id} style={[styles.card, cardStyle]}>
                <View style={styles.rowBetween}>
                  <Text style={{ fontFamily: lp.monoFont, fontSize: 9.5, color: lp.accent3 }}>
                    #{idx + 1} · {ins.badge} (n={ins.sampleCount})
                  </Text>
                  <TapeLabel
                    text={ins.deltaBadge}
                    bg={lp.oledBg}
                    color="#D4FF00"
                    style={{ borderRadius: lp.chipRadius }}
                  />
                </View>

                <Text style={{ fontFamily: lp.boldFont, fontSize: 14, color: lp.ink, lineHeight: 20 }}>
                  {ins.title}
                </Text>
                <Text style={{ fontFamily: lp.bodyFont, fontSize: 12, color: lp.muted, lineHeight: 18 }}>
                  {ins.explanation}
                </Text>

                {ins.evidenceDates.length > 0 && (
                  <View style={{ gap: 6, marginTop: 2 }}>
                    <Text style={{ fontFamily: lp.monoFont, fontSize: 9, color: lp.tertiary }}>
                      NGÀY DẪN CHỨNG (CHẠM ĐỂ MỞ HỒ SƠ NGÀY):
                    </Text>
                    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                      {ins.evidenceDates.map((dKey) => (
                        <Pressable
                          key={`${ins.id}-${dKey}`}
                          onPress={() => {
                            Haptics.selectionAsync();
                            playSound('tap', lp.id);
                            setEvidenceDate(dKey);
                            setEvidenceOpen(true);
                          }}
                          style={{
                            flexDirection: 'row',
                            alignItems: 'center',
                            gap: 4,
                            paddingHorizontal: 10,
                            paddingVertical: 6,
                            borderRadius: lp.chipRadius,
                            borderWidth: 1,
                            borderColor: lp.border,
                            backgroundColor: lp.surfaceAlt,
                          }}
                        >
                          <Ionicons name="calendar-outline" size={12} color={lp.accent} />
                          <Text style={{ fontFamily: lp.monoFont, fontSize: 10, color: lp.ink }}>
                            {dKey.slice(5)}
                          </Text>
                        </Pressable>
                      ))}
                    </View>
                  </View>
                )}
              </View>
            ))
          ) : (
            <View style={[styles.card, cardStyle]}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <Ionicons name="flask-outline" size={18} color={lp.accent} />
                <Text style={{ fontFamily: lp.boldFont, fontSize: 14, color: lp.ink }}>
                  Đang tích lũy đủ 5 mẫu để chống nhiễu thống kê
                </Text>
              </View>
              <Text style={{ fontFamily: lp.bodyFont, fontSize: 12, color: lp.muted, lineHeight: 18 }}>
                Vault không đoán mò khi dữ liệu còn ít. Khi từng nhóm bên dưới chạm mốc 5/5 ngày, top 3 quy luật mạnh nhất của cơ thể bạn sẽ tự động xuất hiện tại đây:
              </Text>
            </View>
          )}

          {/* Sample Maturity Progress Card */}
          <View style={[styles.card, cardStyle]}>
            <Text style={{ fontFamily: lp.monoFont, fontSize: 9.5, color: lp.muted }}>
              TIẾN ĐỘ MẪU KIỂM CHỨNG (MỞ KHÓA Ở 5/5)
            </Text>
            <View style={{ gap: 9 }}>
              {correlationReport.trackers.map((trk) => {
                const unlocked = trk.currentSamples >= trk.requiredSamples;
                return (
                  <View key={trk.id} style={{ gap: 4 }}>
                    <View style={styles.rowBetween}>
                      <Text style={{ fontFamily: lp.bodyFont, fontSize: 12, color: lp.ink }}>
                        {trk.label}
                      </Text>
                      <Text
                        style={{
                          fontFamily: lp.monoFont,
                          fontSize: 10,
                          color: unlocked ? '#16A34A' : lp.muted,
                        }}
                      >
                        {trk.currentSamples}/{trk.requiredSamples} {unlocked ? '✓' : ''}
                      </Text>
                    </View>
                    <AnimatedBar
                      ratio={trk.currentSamples / trk.requiredSamples}
                      color={unlocked ? '#22C55E' : lp.accent3}
                      trackColor={lp.surfaceAlt}
                      height={7}
                    />
                  </View>
                );
              })}
            </View>
          </View>
        </>
      )}
      </DirectionalSlideView>
      </LayoutPaperShell>
    </ScrollView>

    <DayOverviewModal
      visible={evidenceOpen}
      dateKey={evidenceDate}
      diary={diaries.find((d) => d.date === evidenceDate)}
      entries={entries.filter((e) => e.date === evidenceDate)}
      strengthSession={strengthSessions.find((s) => s.date === evidenceDate)}
      catalog={catalog}
      settings={settings}
      onClose={() => setEvidenceOpen(false)}
      onEditDiary={(dKey) => {
        setEvidenceOpen(false);
        onJumpToDiaryDate?.(dKey);
      }}
      onOpenStrength={(dKey) => {
        setEvidenceOpen(false);
        onJumpToStrengthDate?.(dKey);
      }}
      onEditEntry={(entry) => {
        setEvidenceOpen(false);
        onEditEntry?.(entry);
      }}
    />
    </View>
  );
};

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: 'transparent' },
  content: { paddingHorizontal: 14, paddingTop: 12, paddingBottom: 162, gap: 14 },
  header: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    paddingBottom: 6,
    borderBottomWidth: 1.5,
  },
  sub: { fontFamily: MONO, fontSize: 10, letterSpacing: 1 },
  title: { fontFamily: DISPLAY, fontSize: 28, letterSpacing: -0.6 },
  periodWrap: { flexDirection: 'row', gap: 5 },
  periodKey: {
    borderWidth: 1.5,
    borderRadius: 4,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  periodTxt: { fontFamily: MONO, fontSize: 11 },

  oled: { padding: 15, borderWidth: 1.5, gap: 12 },
  oledCode: { fontFamily: MONO, fontSize: 10, color: '#8E8C84', letterSpacing: 1 },
  oledHint: { fontFamily: MONO, fontSize: 9, color: '#7D7B73' },
  kpiRow: { flexDirection: 'row', alignItems: 'center' },
  kpiCell: { flex: 1, alignItems: 'center', gap: 2 },
  kpiDivider: { borderLeftWidth: 1, borderLeftColor: '#2E2E2A' },
  kpiLabel: { fontFamily: MONO, fontSize: 9, color: '#8E8C84', letterSpacing: 0.7 },
  kpiBig: { fontFamily: DISPLAY, fontSize: 30, color: '#F7F6F0', fontVariant: ['tabular-nums'] },
  kpiUnit: { fontSize: 14, color: '#8E8C84' },

  card: { padding: 15, gap: 11 },
  cardTitle: { fontFamily: DISPLAY, fontSize: 16 },
  avgBadge: { fontFamily: MONO, fontSize: 10, fontVariant: ['tabular-nums'] },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },

  metricRow: { flexDirection: 'row', gap: 6 },
  metricKey: {
    flex: 1,
    alignItems: 'center',
    borderWidth: 1.2,
    borderRadius: 4,
    paddingVertical: 6,
  },
  metricTxt: { fontFamily: MONO, fontSize: 10 },

  macroRowLabel: { fontFamily: MONO, fontSize: 10.5 },
  macroRowVal: { fontFamily: MONO, fontSize: 10, fontVariant: ['tabular-nums'] },

  stepsBig: { fontFamily: DISPLAY, fontSize: 28, fontVariant: ['tabular-nums'] },
  stepsCap: { fontFamily: MONO, fontSize: 12 },
  stepsControls: { flexDirection: 'row', gap: 7 },
  stepsInput: {
    flex: 1,
    minWidth: 0,
    borderWidth: 1.2,
    borderRadius: 6,
    paddingHorizontal: 11,
    paddingVertical: 8,
    fontFamily: MONO,
    fontSize: 14,
  },
  stepChip: {
    borderWidth: 1.2,
    borderRadius: 6,
    paddingHorizontal: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepChipTxt: { fontFamily: MONO, fontSize: 11.5 },
  stepSaveBtn: {
    borderWidth: 1.5,
    borderRadius: 6,
    paddingHorizontal: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepSaveTxt: { fontFamily: MONO, fontSize: 11.5 },
  aiStepsBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    borderWidth: 1.2,
    borderStyle: 'dashed',
    borderRadius: 6,
    paddingVertical: 9,
  },
  aiStepsTxt: { fontFamily: SANS_BOLD, fontSize: 12 },

  hwBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    borderWidth: 1.5,
    borderRadius: 6,
    paddingVertical: 10,
  },
  hwBtnTxt: { fontFamily: MONO, fontSize: 10.5 },
  emptyHint: { fontFamily: SANS, fontSize: 12.5, textAlign: 'center', paddingVertical: 8 },
  workoutItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  wTitle: { fontFamily: SANS_BOLD, fontSize: 13 },
  wMeta: { fontFamily: MONO, fontSize: 9.5, marginTop: 1 },
  wBurn: {
    borderWidth: 1,
    borderRadius: 4,
    paddingHorizontal: 7,
    paddingVertical: 3,
  },
  wBurnTxt: { fontFamily: MONO, fontSize: 10.5, fontVariant: ['tabular-nums'] },
});
