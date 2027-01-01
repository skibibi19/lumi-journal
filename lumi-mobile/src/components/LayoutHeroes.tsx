import React from 'react';
import {
  Alert,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import Svg, { Circle, Defs, LinearGradient as SvgGrad, Stop } from 'react-native-svg';
import * as Haptics from 'expo-haptics';
import { Ionicons } from '@expo/vector-icons';
import {
  MEAL_META,
  SPORT_META,
  type BeverageType,
  type DaySplitPlan,
  type EntryType,
  type LayoutMode,
  type LogEntry,
} from '../types';
import { formatDateKey, formatFullDate, formatReadableDate, formatTime, shiftDateKey } from '../lib/dateUtils';
import type { DailyHydrationSummary } from '../lib/hydrationEngine';
import type { DailyTargets } from '../lib/tdee';
import { DISPLAY, DISPLAY_BLACK, MONO, SANS, SANS_BOLD } from '../theme';
import { EntryVisual } from './EntryVisual';
import { HydrationStrip } from './HydrationStrip';
import { GlassCard } from './LiquidGlass';
import { SwipeableRow } from './SwipeableRow';

export interface LayoutViewProps {
  layoutMode: LayoutMode;
  selectedDate: string;
  onChangeDate: (date: string) => void;
  dayEntries: LogEntry[];
  favorites?: LogEntry[];
  eaten: number;
  burned: number;
  protein: number;
  carbs: number;
  fat: number;
  targets: DailyTargets;
  todayPlan?: DaySplitPlan;
  hydrationSummary?: DailyHydrationSummary;
  onAddHydration?: (type: BeverageType, volumeMl?: number, label?: string) => void;
  onUndoHydration?: () => void;
  onOpenStrengthToday: (subTab?: 'strength' | 'cardio') => void;
  onOpenCapture: (type: EntryType) => void;
  onEditEntry: (entry: LogEntry) => void;
  onDeleteEntry?: (id: string) => void;
  onToggleFavorite?: (id: string) => void;
  onQuickAddFavorite?: (entry: LogEntry) => void;
  onGoToAI: () => void;
  onGoToMoments: () => void;
}

const fmt = (n: number) => Math.abs(Math.round(n)).toLocaleString('vi-VN');
const fmtComma = (n: number) => Math.abs(Math.round(n)).toLocaleString('en-US');

const SERIF_FONT = Platform.select({
  ios: 'Georgia',
  android: DISPLAY,
  default: DISPLAY,
});

const WorkoutBanner: React.FC<{
  plan?: DaySplitPlan;
  dark?: boolean;
  onPress: () => void;
}> = ({ plan, dark, onPress }) => {
  if (!plan || plan.type === 'rest') return null;
  const isStrength = plan.type === 'strength';
  return (
    <Pressable
      onPress={() => {
        Haptics.selectionAsync();
        onPress();
      }}
    >
      <GlassCard
        variant={dark ? 'dark' : 'light'}
        radius={20}
        contentStyle={styles.bannerInner}
      >
        <View
          style={[
            styles.bannerDot,
            { backgroundColor: isStrength ? '#D4FF00' : '#0057FF' },
          ]}
        >
          <Ionicons
            name={isStrength ? 'barbell-outline' : 'flash-outline'}
            size={16}
            color={isStrength ? '#111111' : '#FFFFFF'}
          />
        </View>
        <View style={{ flex: 1 }}>
          <Text
            style={[
              styles.bannerTag,
              { color: dark ? '#D4FF00' : '#2563EB' },
            ]}
          >
            LỊCH HÔM NAY · {isStrength ? `${plan.exerciseIds.length} BÀI` : plan.type.toUpperCase()}
          </Text>
          <Text
            style={[styles.bannerTitle, { color: dark ? '#FFFFFF' : '#151513' }]}
            numberOfLines={1}
          >
            {plan.label}
          </Text>
        </View>
        <Ionicons
          name="chevron-forward"
          size={18}
          color={dark ? 'rgba(255,255,255,0.6)' : '#64625A'}
        />
      </GlassCard>
    </Pressable>
  );
};

/** Renders the signature hero + macro + quick-log architecture for #2 Kinfolk -> #7 Receipt. */
export const AltLayoutView: React.FC<LayoutViewProps> = (props) => {
  const {
    layoutMode,
    selectedDate,
    onChangeDate,
    dayEntries,
    favorites = [],
    eaten,
    burned,
    protein,
    carbs,
    fat,
    targets,
    todayPlan,
    hydrationSummary,
    onAddHydration,
    onUndoHydration,
    onOpenStrengthToday,
    onOpenCapture,
    onEditEntry,
    onDeleteEntry,
    onToggleFavorite,
    onQuickAddFavorite,
    onGoToAI,
    onGoToMoments,
  } = props;

  const confirmDelete = (entry: LogEntry) => {
    if (!onDeleteEntry) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    Alert.alert('XÓA GHI CHÉP?', `"${entry.title}" sẽ bị xóa khỏi log.`, [
      { text: 'HỦY', style: 'cancel' },
      { text: 'XÓA', style: 'destructive', onPress: () => onDeleteEntry(entry.id) },
    ]);
  };

  const renderFavoritesStrip = (dark: boolean) => {
    if (!favorites.length || !onQuickAddFavorite) return null;
    return (
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={{ gap: 7, paddingVertical: 2 }}
      >
        {favorites.slice(0, 8).map((fav) => (
          <Pressable
            key={`lfav-${fav.id}`}
            onPress={() => {
              Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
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
              borderColor: dark ? 'rgba(255,255,255,0.2)' : 'rgba(15,23,42,0.14)',
              backgroundColor: dark ? 'rgba(24,27,36,0.86)' : 'rgba(255,255,255,0.88)',
            }}
          >
            <Text style={{ fontSize: 11, color: '#F59E0B' }}>★</Text>
            <Text
              style={{ fontFamily: SANS_BOLD, fontSize: 11, color: dark ? '#FFFFFF' : '#151513' }}
              numberOfLines={1}
            >
              {fav.title}
            </Text>
            {fav.calories ? (
              <Text style={{ fontFamily: MONO, fontSize: 9.5, color: dark ? '#D4FF00' : '#0057FF' }}>
                +{fav.calories}
              </Text>
            ) : null}
          </Pressable>
        ))}
      </ScrollView>
    );
  };

  const renderHydrationBar = () => {
    if (!hydrationSummary || !onAddHydration || !onUndoHydration) return null;
    return (
      <HydrationStrip
        summary={hydrationSummary}
        layoutMode={layoutMode}
        onAddDrink={onAddHydration}
        onUndoDrink={onUndoHydration}
      />
    );
  };

  const cap = Math.max(1, targets.effectiveCalories);
  const rem = cap - eaten;
  const over = eaten > cap;
  const ratio = Math.min(1, eaten / cap);
  const pct = Math.round((eaten / cap) * 100);
  const dayNum = selectedDate.split('-')[2];
  const monthNum = selectedDate.split('-')[1];
  const yearNum = selectedDate.split('-')[0];
  const isToday = selectedDate === formatDateKey(new Date());
  const meals = dayEntries.filter((e) => e.type === 'meal');
  const workouts = dayEntries.filter((e) => e.type === 'workout');
  const photoEntries = dayEntries.filter((e) => Boolean(e.photoUri || e.accentEmoji));

  const dateShiftRow = (dark = false) => (
    <View style={styles.dateRow}>
      <Pressable
        onPress={() => {
          if (!isToday) {
            Haptics.selectionAsync();
            onChangeDate(formatDateKey(new Date()));
          }
        }}
        style={{ flex: 1 }}
      >
        <Text style={[styles.smallDateLbl, { color: dark ? '#A2A29B' : '#6C7280' }]}>
          {formatFullDate(selectedDate)} {!isToday ? '· ↺ Hôm nay' : ''}
        </Text>
      </Pressable>
      <View style={{ flexDirection: 'row', gap: 6 }}>
        <Pressable
          onPress={() => {
            Haptics.selectionAsync();
            onChangeDate(shiftDateKey(selectedDate, -1));
          }}
        >
          <GlassCard variant={dark ? 'dark' : 'light'} radius={12} contentStyle={styles.navIconBtn}>
            <Ionicons name="chevron-back" size={16} color={dark ? '#FFFFFF' : '#1D1B18'} />
          </GlassCard>
        </Pressable>
        <Pressable
          onPress={() => {
            Haptics.selectionAsync();
            onChangeDate(shiftDateKey(selectedDate, 1));
          }}
        >
          <GlassCard variant={dark ? 'dark' : 'light'} radius={12} contentStyle={styles.navIconBtn}>
            <Ionicons name="chevron-forward" size={16} color={dark ? '#FFFFFF' : '#1D1B18'} />
          </GlassCard>
        </Pressable>
      </View>
    </View>
  );

  // ==================== #2 KINFOLK LEDGER ====================
  if (layoutMode === 'kinfolk') {
    return (
      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={styles.scrollPad}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.kfMasthead}>
          <Text style={[styles.kfBrand, { fontFamily: SERIF_FONT }]}>
            {formatReadableDate(selectedDate)}
          </Text>
          <Pressable onPress={() => onChangeDate(shiftDateKey(selectedDate, -1))}>
            <Text style={{ fontFamily: SANS, fontSize: 12.5, color: '#787268' }}>
              {dayNum}/{monthNum}/{yearNum}
            </Text>
          </Pressable>
        </View>
        {dateShiftRow(false)}

        <View style={{ paddingHorizontal: 4, gap: 10 }}>
          <Text style={{ fontFamily: SANS, fontSize: 13, color: '#7B756B' }}>
            Năng lượng còn lại hôm nay
          </Text>
          <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 8 }}>
            <Text
              style={{
                fontFamily: SERIF_FONT,
                fontSize: 64,
                lineHeight: 68,
                color: over ? '#DC2626' : '#1D1B18',
                fontVariant: ['tabular-nums'],
              }}
            >
              {over ? '-' : ''}
              {fmt(rem)}
            </Text>
            <Text style={{ fontFamily: SERIF_FONT, fontStyle: 'italic', fontSize: 20, color: '#7B756B' }}>
              kcal
            </Text>
          </View>
          <View style={styles.kfTrack}>
            <LinearGradient
              colors={over ? ['#DC2626', '#991B1B'] : ['#1D1B18', '#524C44']}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 0 }}
              style={{ width: `${Math.round(ratio * 100)}%`, height: '100%', borderRadius: 99 }}
            />
          </View>
          <View style={styles.rowBetween}>
            <Text style={styles.kfSubNum}>Đã ăn {fmt(eaten)}</Text>
            <Text style={styles.kfSubNum}>
              Hạn mức {fmt(cap)} {burned > 0 ? `(+${fmt(burned)})` : ''}
            </Text>
          </View>
        </View>

        <GlassCard variant="light" radius={24} contentStyle={styles.kfMacroBand}>
          <View style={styles.kfMacroCol}>
            <Text style={styles.kfMacroLbl}>Đạm</Text>
            <Text style={[styles.kfMacroVal, { fontFamily: SERIF_FONT }]}>
              {protein}
              <Text style={styles.kfMacroCap}>/{targets.proteinGoal}g</Text>
            </Text>
          </View>
          <View style={[styles.kfMacroCol, styles.kfDivider]}>
            <Text style={styles.kfMacroLbl}>Tinh bột</Text>
            <Text style={[styles.kfMacroVal, { fontFamily: SERIF_FONT }]}>
              {carbs}
              <Text style={styles.kfMacroCap}>/{targets.carbsGoal}g</Text>
            </Text>
          </View>
          <View style={[styles.kfMacroCol, styles.kfDivider]}>
            <Text style={styles.kfMacroLbl}>Chất béo</Text>
            <Text style={[styles.kfMacroVal, { fontFamily: SERIF_FONT }]}>
              {fat}
              <Text style={styles.kfMacroCap}>/{targets.fatGoal}g</Text>
            </Text>
          </View>
        </GlassCard>

        <WorkoutBanner plan={todayPlan} onPress={() => onOpenStrengthToday()} />
        {renderHydrationBar()}
        {renderFavoritesStrip(false)}

        <GlassCard variant="light" radius={26} contentStyle={{ paddingHorizontal: 12, paddingVertical: 6, gap: 4 }}>
          {dayEntries.length === 0 ? (
            <Text style={styles.emptyLight}>Chưa có món ăn hoặc buổi tập hôm nay.</Text>
          ) : (
            dayEntries.map((e, i) => (
              <SwipeableRow
                key={e.id}
                isFavorite={Boolean(e.isFavorite)}
                onDelete={() => confirmDelete(e)}
                onToggleFavorite={() => onToggleFavorite?.(e.id)}
              >
              <Pressable
                onPress={() => onEditEntry(e)}
                style={[styles.kfRow, i > 0 && { borderTopWidth: 1, borderTopColor: 'rgba(29,27,24,0.06)' }]}
              >
                <Text style={styles.kfTime}>{formatTime(e.createdAt)}</Text>
                <View style={{ flex: 1 }}>
                  <Text
                    style={{
                      fontFamily: SERIF_FONT,
                      fontSize: 16,
                      color: '#1D1B18',
                      fontStyle: e.type === 'workout' ? 'italic' : 'normal',
                    }}
                    numberOfLines={1}
                  >
                    {e.isFavorite ? '★ ' : ''}{e.title}
                  </Text>
                  <Text style={styles.kfRowSub}>
                    {e.type === 'workout'
                      ? `${SPORT_META[e.workout?.sport ?? 'other'].label} · +${fmt(e.workout?.caloriesBurned ?? e.calories ?? 0)} kcal`
                      : e.type === 'meal'
                        ? `${MEAL_META[e.mealCategory ?? 'snack'].label} · ${fmt(e.calories ?? 0)} kcal`
                        : 'Khoảnh khắc'}
                  </Text>
                </View>
                <EntryVisual entry={e} style={styles.sqThumb44} emojiSize={22} />
              </Pressable>
              </SwipeableRow>
            ))
          )}
        </GlassCard>
      </ScrollView>
    );
  }

  // ==================== #3 APPLE GLASS ====================
  if (layoutMode === 'apple') {
    const rOuter = 48;
    const rMid = 35;
    const rInner = 23;
    const cOuter = 2 * Math.PI * rOuter;
    const cMid = 2 * Math.PI * rMid;
    const cInner = 2 * Math.PI * rInner;
    const pRatio = Math.min(1, protein / Math.max(1, targets.proteinGoal));
    const cRatio = Math.min(1, carbs / Math.max(1, targets.carbsGoal));
    return (
      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={styles.scrollPad}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.rowBetween}>
          <View>
            <Text style={{ fontFamily: SANS, fontSize: 12, color: '#6C7280' }}>
              {formatFullDate(selectedDate)}
            </Text>
            <Text style={{ fontFamily: DISPLAY, fontSize: 28, color: '#1D1D1F', letterSpacing: -0.6 }}>
              {formatReadableDate(selectedDate)}
            </Text>
          </View>
          <View style={{ flexDirection: 'row', gap: 6 }}>
            <Pressable onPress={() => onChangeDate(shiftDateKey(selectedDate, -1))}>
              <GlassCard variant="light" radius={999} contentStyle={styles.apCircleBtn}>
                <Ionicons name="chevron-back" size={16} color="#007AFF" />
              </GlassCard>
            </Pressable>
            <Pressable onPress={() => onChangeDate(shiftDateKey(selectedDate, 1))}>
              <GlassCard variant="light" radius={999} contentStyle={styles.apCircleBtn}>
                <Ionicons name="chevron-forward" size={16} color="#007AFF" />
              </GlassCard>
            </Pressable>
          </View>
        </View>

        {/* Activity Rings Liquid Glass Card */}
        <GlassCard variant="light" radius={30} contentStyle={styles.apRingCard}>
          <Svg width={116} height={116} viewBox="0 0 116 116">
            <Defs>
              <SvgGrad id="agGradCal" x1="0%" y1="0%" x2="100%" y2="100%">
                <Stop offset="0%" stopColor={over ? '#FF6B5B' : '#FF5E7E'} />
                <Stop offset="100%" stopColor={over ? '#DC2626' : '#FF2D55'} />
              </SvgGrad>
            </Defs>
            <Circle cx={58} cy={58} r={rOuter} stroke="rgba(255,45,85,0.16)" strokeWidth={10} fill="none" />
            <Circle
              cx={58}
              cy={58}
              r={rOuter}
              stroke="url(#agGradCal)"
              strokeWidth={10}
              fill="none"
              strokeLinecap="round"
              strokeDasharray={`${cOuter}`}
              strokeDashoffset={`${cOuter * (1 - ratio)}`}
              rotation={-90}
              origin="58, 58"
            />
            <Circle cx={58} cy={58} r={rMid} stroke="rgba(48,209,88,0.18)" strokeWidth={9} fill="none" />
            <Circle
              cx={58}
              cy={58}
              r={rMid}
              stroke="#30D158"
              strokeWidth={9}
              fill="none"
              strokeLinecap="round"
              strokeDasharray={`${cMid}`}
              strokeDashoffset={`${cMid * (1 - pRatio)}`}
              rotation={-90}
              origin="58, 58"
            />
            <Circle cx={58} cy={58} r={rInner} stroke="rgba(0,122,255,0.16)" strokeWidth={8} fill="none" />
            <Circle
              cx={58}
              cy={58}
              r={rInner}
              stroke="#007AFF"
              strokeWidth={8}
              fill="none"
              strokeLinecap="round"
              strokeDasharray={`${cInner}`}
              strokeDashoffset={`${cInner * (1 - cRatio)}`}
              rotation={-90}
              origin="58, 58"
            />
          </Svg>

          <View style={{ flex: 1, gap: 6 }}>
            <Text style={{ fontFamily: SANS, fontSize: 12, color: '#6C7280' }}>Còn lại</Text>
            <Text style={{ fontFamily: DISPLAY_BLACK, fontSize: 34, lineHeight: 38, color: over ? '#DC2626' : '#1D1D1F', fontVariant: ['tabular-nums'] }}>
              {over ? '-' : ''}{fmt(rem)}
            </Text>
            <Text style={{ fontFamily: SANS, fontSize: 11.5, color: '#6C7280', fontVariant: ['tabular-nums'] }}>
              {fmt(eaten)} / {fmt(cap)} kcal
            </Text>
            <View style={{ gap: 3, marginTop: 2 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: '#30D158' }} />
                <Text style={styles.apStatTxt}>Đạm {protein}/{targets.proteinGoal}g</Text>
              </View>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: '#007AFF' }} />
                <Text style={styles.apStatTxt}>Carb {carbs}/{targets.carbsGoal}g</Text>
              </View>
            </View>
          </View>
        </GlassCard>

        {/* Twin Liquid Bento Pills */}
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <GlassCard variant="light" radius={24} style={{ flex: 1 }} contentStyle={{ padding: 14, gap: 2 }}>
            <Text style={{ fontFamily: SANS, fontSize: 12, color: '#6C7280' }}>Tập luyện</Text>
            <Text style={{ fontFamily: DISPLAY, fontSize: 20, color: '#F97316', fontVariant: ['tabular-nums'] }}>
              +{fmt(burned)} kcal
            </Text>
            <Text style={{ fontFamily: SANS, fontSize: 11, color: '#6C7280' }}>
              {workouts.length} buổi hôm nay
            </Text>
          </GlassCard>
          <GlassCard variant="light" radius={24} style={{ flex: 1 }} contentStyle={{ padding: 14, gap: 2 }}>
            <Text style={{ fontFamily: SANS, fontSize: 12, color: '#6C7280' }}>Chất béo</Text>
            <Text style={{ fontFamily: DISPLAY, fontSize: 20, color: '#5856D6', fontVariant: ['tabular-nums'] }}>
              {fat} / {targets.fatGoal}g
            </Text>
            <Text style={{ fontFamily: SANS, fontSize: 11, color: '#6C7280' }}>
              {Math.round((fat / Math.max(1, targets.fatGoal)) * 100)}% hạn mức
            </Text>
          </GlassCard>
        </View>

        <WorkoutBanner plan={todayPlan} onPress={() => onOpenStrengthToday()} />
        {renderHydrationBar()}
        {renderFavoritesStrip(false)}

        {/* Quick Apple Sheet List */}
        <GlassCard variant="light" radius={26} contentStyle={{ padding: 10, gap: 8 }}>
          {dayEntries.length === 0 ? (
            <Text style={styles.emptyLight}>Chạm + để ghi món ăn hoặc buổi tập đầu tiên.</Text>
          ) : (
            dayEntries.map((e) => (
              <SwipeableRow
                key={e.id}
                isFavorite={Boolean(e.isFavorite)}
                onDelete={() => confirmDelete(e)}
                onToggleFavorite={() => onToggleFavorite?.(e.id)}
              >
              <Pressable
                onPress={() => onEditEntry(e)}
                style={styles.apRow}
              >
                <EntryVisual entry={e} style={styles.sqThumb48} emojiSize={24} />
                <View style={{ flex: 1 }}>
                  <Text style={{ fontFamily: SANS_BOLD, fontSize: 14, color: '#1D1D1F' }} numberOfLines={1}>
                    {e.isFavorite ? '★ ' : ''}{e.title}
                  </Text>
                  <Text style={{ fontFamily: SANS, fontSize: 11.5, color: '#6C7280' }}>
                    {formatTime(e.createdAt)} ·{' '}
                    {e.type === 'workout'
                      ? SPORT_META[e.workout?.sport ?? 'other'].label
                      : e.type === 'meal'
                        ? MEAL_META[e.mealCategory ?? 'snack'].label
                        : 'Khoảnh khắc'}
                  </Text>
                </View>
                <View style={styles.apValPill}>
                  <Text style={{ fontFamily: MONO, fontSize: 11.5, color: e.type === 'workout' ? '#16A34A' : e.type === 'moment' ? '#007AFF' : '#1D1D1F' }}>
                    {e.type === 'workout'
                      ? `+${fmt(e.workout?.caloriesBurned ?? e.calories ?? 0)}`
                      : e.type === 'moment'
                        ? '✦ SHOT'
                        : fmt(e.calories ?? 0)}
                  </Text>
                </View>
              </Pressable>
              </SwipeableRow>
            ))
          )}
        </GlassCard>
      </ScrollView>
    );
  }

  // ==================== #4 METRO BLOCK ====================
  if (layoutMode === 'metro') {
    return (
      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={styles.scrollPad}
        showsVerticalScrollIndicator={false}
      >
        {dateShiftRow(true)}
        {/* Liquid Water Tank Hero */}
        <View style={styles.metroTank}>
          <View
            style={[
              styles.metroWater,
              { height: `${Math.max(4, Math.round(ratio * 100))}%` },
            ]}
          >
            <LinearGradient
              colors={over ? ['#FF5F56', '#DC2626'] : ['#38A2FF', '#0057FF', '#0030B4']}
              style={StyleSheet.absoluteFill}
            />
            <View style={styles.waveCrest} />
          </View>
          <View style={styles.rowBetween}>
            <View style={styles.metroBadgeDark}>
              <Text style={styles.metroBadgeTxt}>{dayNum} THÁNG {monthNum}</Text>
            </View>
            <View style={styles.metroBadgeWhite}>
              <Text style={{ fontFamily: MONO, fontSize: 11, color: '#003CC7' }}>{pct}%</Text>
            </View>
          </View>
          <View>
            <Text style={{ fontFamily: SANS_BOLD, fontSize: 12, color: 'rgba(255,255,255,0.9)' }}>
              {over ? 'Vượt hạn mức' : 'Còn được ăn'}
            </Text>
            <Text style={{ fontFamily: DISPLAY_BLACK, fontSize: 64, lineHeight: 68, color: '#FFFFFF', fontVariant: ['tabular-nums'] }}>
              {over ? '-' : ''}{fmt(rem)}
            </Text>
            <Text style={{ fontFamily: SANS_BOLD, fontSize: 12.5, color: 'rgba(255,255,255,0.92)' }}>
              {fmt(eaten)} / {fmt(cap)} kcal
            </Text>
          </View>
        </View>

        {/* Glossy Solid Color Macro Tiles */}
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <LinearGradient colors={['#FF5263', '#DC2638']} style={styles.metroTile}>
            <Text style={styles.mtLbl}>Đạm</Text>
            <Text style={styles.mtBig}>{protein}</Text>
            <Text style={styles.mtCap}>/ {targets.proteinGoal}g</Text>
          </LinearGradient>
          <LinearGradient colors={['#FFD043', '#F4A800']} style={styles.metroTile}>
            <Text style={[styles.mtLbl, { color: '#1F1500' }]}>Carb</Text>
            <Text style={[styles.mtBig, { color: '#1F1500' }]}>{carbs}</Text>
            <Text style={[styles.mtCap, { color: '#3F2A00' }]}>/ {targets.carbsGoal}g</Text>
          </LinearGradient>
          <LinearGradient colors={['#38C7B4', '#1F8A7C']} style={styles.metroTile}>
            <Text style={styles.mtLbl}>Béo</Text>
            <Text style={styles.mtBig}>{fat}</Text>
            <Text style={styles.mtCap}>/ {targets.fatGoal}g</Text>
          </LinearGradient>
        </View>

        {/* Workout + Quick Action */}
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <Pressable style={{ flex: 1.5 }} onPress={() => onOpenStrengthToday()}>
            <LinearGradient colors={['#FF7A2F', '#F04A00']} style={styles.metroActTile}>
              <Text style={styles.mtLbl}>Tập luyện hôm nay</Text>
              <Text style={{ fontFamily: DISPLAY, fontSize: 22, color: '#FFFFFF', marginTop: 4 }}>
                {burned > 0 ? `+${fmt(burned)} kcal` : 'Ghi buổi tập'}
              </Text>
            </LinearGradient>
          </Pressable>
          <Pressable style={{ flex: 1 }} onPress={() => onOpenCapture('meal')}>
            <GlassCard variant="light" radius={22} contentStyle={styles.metroNewTile}>
              <Text style={{ fontFamily: SANS, fontSize: 11, color: '#555' }}>Ghi nhanh</Text>
              <Text style={{ fontFamily: DISPLAY, fontSize: 20, color: '#111' }}>+ Mới</Text>
            </GlassCard>
          </Pressable>
        </View>

        <WorkoutBanner plan={todayPlan} dark onPress={() => onOpenStrengthToday()} />
        {renderHydrationBar()}
        {renderFavoritesStrip(true)}

        {/* Smoked glass strips with Swipe Left Delete / Swipe Right Favorite ★ */}
        <View style={{ gap: 7 }}>
          {dayEntries.map((e) => (
            <SwipeableRow
              key={e.id}
              isFavorite={Boolean(e.isFavorite)}
              onDelete={() => confirmDelete(e)}
              onToggleFavorite={() => onToggleFavorite?.(e.id)}
            >
            <Pressable onPress={() => onEditEntry(e)}>
              <GlassCard variant="dark" radius={18} contentStyle={styles.metroStrip}>
                <Text style={{ fontFamily: SANS_BOLD, fontSize: 13.5, color: '#FFFFFF', flex: 1 }} numberOfLines={1}>
                  {e.isFavorite ? '★ ' : ''}{e.title}
                </Text>
                <Text style={{ fontFamily: MONO, fontSize: 12.5, color: e.type === 'workout' ? '#4ADE80' : e.type === 'moment' ? '#93C5FD' : '#FFD043' }}>
                  {e.type === 'workout'
                    ? `+${fmt(e.workout?.caloriesBurned ?? e.calories ?? 0)}`
                    : e.type === 'moment'
                      ? '✦ SHOT'
                      : fmt(e.calories ?? 0)}
                </Text>
              </GlassCard>
            </Pressable>
            </SwipeableRow>
          ))}
        </View>
      </ScrollView>
    );
  }

  // ==================== #5 35MM DARKROOM ====================
  if (layoutMode === 'darkroom') {
    const heroPhoto = photoEntries[0];
    const stripPhotos = photoEntries.slice(1, 4);
    return (
      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={styles.scrollPad}
        showsVerticalScrollIndicator={false}
      >
        <View style={[styles.rowBetween, { paddingHorizontal: 4 }]}>
          <Text style={styles.drMono}>{dayNum}.{monthNum} · {yearNum}</Text>
          <View style={styles.drBadge}>
            <Text style={{ fontFamily: MONO, fontSize: 9.5, color: '#FF6B77' }}>35MM</Text>
          </View>
          <Text style={styles.drMono}>{String(photoEntries.length).padStart(2, '0')} SHOTS</Text>
        </View>
        {dateShiftRow(true)}

        {/* Hero Contact Frame */}
        <Pressable
          onPress={() => (heroPhoto ? onEditEntry(heroPhoto) : onOpenCapture('moment'))}
          style={styles.drHeroFrame}
        >
          {heroPhoto ? (
            <>
              <EntryVisual entry={heroPhoto} style={StyleSheet.absoluteFill} emojiSize={64} />
              <LinearGradient
                colors={['transparent', 'rgba(0,0,0,0.82)']}
                style={styles.drHeroOverlay}
              >
                <View style={{ flex: 1 }}>
                  <Text style={{ fontFamily: DISPLAY, fontSize: 19, color: '#FFFFFF' }} numberOfLines={1}>
                    {heroPhoto.title}
                  </Text>
                  <Text style={{ fontFamily: MONO, fontSize: 10.5, color: '#FFD166', marginTop: 2 }}>
                    {formatTime(heroPhoto.createdAt)} ·{' '}
                    {heroPhoto.type === 'workout'
                      ? `+${fmt(heroPhoto.workout?.caloriesBurned ?? heroPhoto.calories ?? 0)} KCAL`
                      : heroPhoto.type === 'moment'
                        ? 'MOMENT SHOT'
                        : `${fmt(heroPhoto.calories ?? 0)} KCAL`}
                  </Text>
                </View>
                <View style={styles.drExpPill}>
                  <Text style={{ fontFamily: MONO, fontSize: 9.5, color: '#FFFFFF' }}>EXP 01</Text>
                </View>
              </LinearGradient>
            </>
          ) : (
            <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 8 }}>
              <Ionicons name="aperture-outline" size={38} color="#FF6B77" />
              <Text style={{ fontFamily: MONO, fontSize: 11.5, color: '#A2A29B' }}>
                CHẠM ĐỂ CHỤP KHUNG HÌNH ĐẦU TIÊN
              </Text>
            </View>
          )}
        </Pressable>

        {/* 3 Film Strip Thumbnails */}
        {stripPhotos.length > 0 && (
          <View style={{ flexDirection: 'row', gap: 8 }}>
            {stripPhotos.map((p) => (
              <Pressable key={p.id} onPress={() => onEditEntry(p)} style={styles.drStripThumb}>
                <EntryVisual entry={p} style={StyleSheet.absoluteFill} emojiSize={32} />
                <View
                  style={[
                    styles.drThumbTag,
                    p.type === 'workout' && { backgroundColor: 'rgba(230,57,70,0.88)' },
                  ]}
                >
                  <Text style={{ fontFamily: MONO, fontSize: 9.5, color: '#FFFFFF' }}>
                    {p.type === 'workout'
                      ? `+${fmt(p.workout?.caloriesBurned ?? p.calories ?? 0)}`
                      : p.type === 'moment'
                        ? '✦'
                        : fmt(p.calories ?? 0)}
                  </Text>
                </View>
              </Pressable>
            ))}
            <Pressable onPress={onGoToMoments} style={styles.drMoreThumb}>
              <Ionicons name="grid-outline" size={20} color="#FFD166" />
              <Text style={{ fontFamily: MONO, fontSize: 9, color: '#A2A29B' }}>ALL</Text>
            </Pressable>
          </View>
        )}

        {/* Leica Smoked Glass Exposure Strip */}
        <GlassCard variant="dark" radius={24} contentStyle={{ padding: 15, gap: 10 }}>
          <View style={styles.rowBetween}>
            <Text style={{ fontFamily: MONO, fontSize: 10, color: '#A2A29B' }}>REMAINING</Text>
            <Text style={{ fontFamily: MONO, fontSize: 22, color: '#FFFFFF' }}>
              {over ? '-' : ''}{fmt(rem)}{' '}
              <Text style={{ fontSize: 12, color: '#8E8E88' }}>/ {fmt(cap)}</Text>
            </Text>
          </View>
          <View style={styles.drTrack}>
            <LinearGradient
              colors={['#FF6B77', '#E63946']}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 0 }}
              style={{ width: `${Math.round(ratio * 100)}%`, height: '100%', borderRadius: 99 }}
            />
          </View>
          <View style={styles.rowBetween}>
            <Text style={styles.drMacro}>P {protein}/{targets.proteinGoal}</Text>
            <Text style={styles.drMacro}>C {carbs}/{targets.carbsGoal}</Text>
            <Text style={styles.drMacro}>F {fat}/{targets.fatGoal}</Text>
          </View>
        </GlassCard>

        <WorkoutBanner plan={todayPlan} dark onPress={() => onOpenStrengthToday()} />
        {renderHydrationBar()}
        {renderFavoritesStrip(true)}

        {/* Darkroom Contact Log with Swipe Left Delete / Swipe Right Favorite ★ */}
        {dayEntries.length > 0 && (
          <View style={{ gap: 7 }}>
            {dayEntries.map((e) => (
              <SwipeableRow
                key={e.id}
                isFavorite={Boolean(e.isFavorite)}
                onDelete={() => confirmDelete(e)}
                onToggleFavorite={() => onToggleFavorite?.(e.id)}
              >
                <Pressable onPress={() => onEditEntry(e)}>
                  <GlassCard variant="dark" radius={18} contentStyle={styles.metroStrip}>
                    <Text style={{ fontFamily: SANS_BOLD, fontSize: 13, color: '#FFFFFF', flex: 1 }} numberOfLines={1}>
                      {e.isFavorite ? '★ ' : ''}{e.title}
                    </Text>
                    <Text style={{ fontFamily: MONO, fontSize: 11.5, color: e.type === 'workout' ? '#4ADE80' : '#FFD166' }}>
                      {e.type === 'workout'
                        ? `+${fmt(e.workout?.caloriesBurned ?? e.calories ?? 0)}`
                        : e.type === 'moment'
                          ? '✦ SHOT'
                          : `${fmt(e.calories ?? 0)}`}
                    </Text>
                  </GlassCard>
                </Pressable>
              </SwipeableRow>
            ))}
          </View>
        )}
      </ScrollView>
    );
  }

  // ==================== #6 TRANSIT TIMELINE ====================
  if (layoutMode === 'transit') {
    const nowTime = formatTime(new Date().toISOString());
    const ordered = [...dayEntries].sort((a, b) => a.createdAt.localeCompare(b.createdAt));
    return (
      <View style={{ flex: 1, flexDirection: 'row', paddingHorizontal: 12, paddingTop: 8, gap: 10 }}>
        {/* Left vertical liquid glass cylinder gauge */}
        <GlassCard
          variant="dark"
          radius={24}
          style={{ width: 46, marginBottom: Platform.OS === 'ios' ? 96 : 82 }}
          contentStyle={styles.ttCylinder}
        >
          <Text style={{ fontFamily: MONO, fontSize: 8.5, color: 'rgba(255,255,255,0.65)' }}>MAX</Text>
          <View style={styles.ttTube}>
            <View style={{ height: `${Math.max(5, Math.round(ratio * 100))}%`, width: '100%', borderRadius: 99, overflow: 'hidden' }}>
              <LinearGradient
                colors={over ? ['#FF6B6B', '#DC2626'] : ['#4ADE80', '#16A34A']}
                style={StyleSheet.absoluteFill}
              />
              <View style={{ height: 3, backgroundColor: 'rgba(255,255,255,0.65)' }} />
            </View>
          </View>
          <Text style={{ fontFamily: MONO, fontSize: 10, color: over ? '#FF6B6B' : '#4ADE80' }}>
            {pct}%
          </Text>
        </GlassCard>

        {/* Right Timeline Content */}
        <ScrollView
          style={{ flex: 1 }}
          contentContainerStyle={{ paddingBottom: 120, gap: 11 }}
          showsVerticalScrollIndicator={false}
        >
          <GlassCard variant="light" radius={22} contentStyle={styles.ttHeadCard}>
            <View>
              <Text style={{ fontFamily: MONO, fontSize: 9.5, color: '#5B646C' }}>
                LINE {dayNum} · {monthNum}/{yearNum}
              </Text>
              <Text style={{ fontFamily: DISPLAY_BLACK, fontSize: 28, lineHeight: 33, color: over ? '#DC2626' : '#14171A', fontVariant: ['tabular-nums'] }}>
                {over ? '-' : ''}{fmt(rem)}{' '}
                <Text style={{ fontFamily: SANS_BOLD, fontSize: 12, color: '#5B646C' }}>còn</Text>
              </Text>
            </View>
            <View style={{ alignItems: 'flex-end' }}>
              <Text style={{ fontFamily: MONO, fontSize: 10, color: '#5B646C' }}>IN {fmt(eaten)}</Text>
              <Text style={{ fontFamily: MONO, fontSize: 10, color: '#5B646C' }}>CAP {fmt(cap)}</Text>
            </View>
          </GlassCard>

          {dateShiftRow(false)}
          <WorkoutBanner plan={todayPlan} onPress={() => onOpenStrengthToday()} />
        {renderHydrationBar()}
          {renderFavoritesStrip(false)}

          {/* Metro route stations with Swipe Left Delete / Swipe Right Favorite ★ */}
          <View style={styles.ttTrackWrap}>
            {ordered.map((e) => {
              const isWorkout = e.type === 'workout';
              return (
                <View key={e.id} style={styles.ttStopRow}>
                  <View
                    style={[
                      styles.ttDot,
                      isWorkout && { backgroundColor: '#FF6024', borderColor: '#FFFFFF' },
                    ]}
                  />
                  <View style={{ flex: 1 }}>
                  <SwipeableRow
                    isFavorite={Boolean(e.isFavorite)}
                    onDelete={() => confirmDelete(e)}
                    onToggleFavorite={() => onToggleFavorite?.(e.id)}
                  >
                  <Pressable style={{ flex: 1 }} onPress={() => onEditEntry(e)}>
                    <GlassCard variant="light" radius={18} contentStyle={styles.ttStopCard}>
                      <View style={{ flex: 1 }}>
                        <View style={styles.rowBetween}>
                          <Text style={{ fontFamily: MONO, fontSize: 9.5, color: isWorkout ? '#EA580C' : '#606972' }}>
                            {formatTime(e.createdAt)} · {isWorkout ? 'TẬP' : e.type === 'meal' ? MEAL_META[e.mealCategory ?? 'snack'].short.toUpperCase() : 'ẢNH'}
                          </Text>
                          <Text style={{ fontFamily: MONO, fontSize: 11, color: isWorkout ? '#15803D' : e.type === 'moment' ? '#0057FF' : '#14171A' }}>
                            {isWorkout
                              ? `+${fmt(e.workout?.caloriesBurned ?? e.calories ?? 0)}`
                              : e.type === 'moment'
                                ? '✦ SHOT'
                                : fmt(e.calories ?? 0)}
                          </Text>
                        </View>
                        <Text style={{ fontFamily: SANS_BOLD, fontSize: 13.5, color: '#14171A' }} numberOfLines={1}>
                          {e.isFavorite ? '★ ' : ''}{e.title}
                        </Text>
                      </View>
                      {e.photoUri && (
                        <EntryVisual entry={e} style={styles.sqThumb40} emojiSize={18} />
                      )}
                    </GlassCard>
                  </Pressable>
                  </SwipeableRow>
                  </View>
                </View>
              );
            })}

            {/* Glowing NOW marker */}
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginLeft: -6 }}>
              <View style={styles.ttNowPill}>
                <Text style={{ fontFamily: MONO, fontSize: 9.5, color: '#FFFFFF' }}>
                  {nowTime} NOW
                </Text>
              </View>
              <LinearGradient
                colors={['#0057FF', 'transparent']}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 0 }}
                style={{ flex: 1, height: 2 }}
              />
            </View>

            {/* AI Next Stop Suggestion */}
            <Pressable onPress={onGoToAI} style={[styles.ttStopRow, { opacity: 0.85 }]}>
              <View style={styles.ttDotFuture} />
              <View style={styles.ttFutureCard}>
                <Text style={{ fontFamily: MONO, fontSize: 9, color: '#606972' }}>GỢI Ý AI</Text>
                <Text style={{ fontFamily: SANS_BOLD, fontSize: 13, color: '#14171A' }}>
                  {rem > 250
                    ? `Bữa tiếp theo khoảng ~${Math.min(700, Math.round(rem * 0.7))} kcal giàu đạm`
                    : 'Đã sát hạn mức hôm nay — ưu tiên uống nước & nghỉ sớm'}
                </Text>
              </View>
            </Pressable>
          </View>
        </ScrollView>
      </View>
    );
  }

  // ==================== #7 THERMAL RECEIPT ====================
  return (
    <ScrollView
      style={{ flex: 1 }}
      contentContainerStyle={[styles.scrollPad, { paddingBottom: 110, paddingTop: 4 }]}
      showsVerticalScrollIndicator={false}
    >
      {dateShiftRow(true)}
      <WorkoutBanner plan={todayPlan} dark onPress={() => onOpenStrengthToday()} />
        {renderHydrationBar()}
      {renderFavoritesStrip(true)}

      <View style={styles.rcShadow}>
        <View style={styles.rcPaper}>
          <View style={styles.rcHead}>
            <Text style={styles.rcLogo}>VAULT LEDGER</Text>
            <Text style={styles.rcMeta}>
              PHIẾU NĂNG LƯỢNG · {dayNum}/{monthNum}/{yearNum}
            </Text>
            <View style={styles.rcChip}>
              <Text style={{ fontFamily: MONO, fontSize: 9, color: '#1C201C' }}>
                {formatReadableDate(selectedDate).toUpperCase()} · #{dayNum}{monthNum}
              </Text>
            </View>
          </View>

          <View style={styles.rcSection}>
            {dayEntries.length === 0 ? (
              <Text style={{ fontFamily: MONO, fontSize: 11, color: '#646962', textAlign: 'center', paddingVertical: 8 }}>
                (CHƯA CÓ MỤC NÀO)
              </Text>
            ) : (
              dayEntries.map((m) => (
                <SwipeableRow
                  key={m.id}
                  isFavorite={Boolean(m.isFavorite)}
                  onDelete={() => confirmDelete(m)}
                  onToggleFavorite={() => onToggleFavorite?.(m.id)}
                >
                  <Pressable onPress={() => onEditEntry(m)} style={[styles.rowBetween, { backgroundColor: '#FAFBF8', paddingVertical: 5 }]}>
                    <Text style={styles.rcLineTxt} numberOfLines={1}>
                      {m.isFavorite ? '★ ' : ''}{m.title}
                    </Text>
                    <Text style={[styles.rcLineVal, m.type === 'workout' && { color: '#15803D' }]}>
                      {m.type === 'workout'
                        ? `+${fmtComma(m.workout?.caloriesBurned ?? m.calories ?? 0)}`
                        : m.type === 'moment'
                          ? '✦ SHOT'
                          : fmtComma(m.calories ?? 0)}
                    </Text>
                  </Pressable>
                </SwipeableRow>
              ))
            )}
            <View style={[styles.rowBetween, styles.rcSubtotal]}>
              <Text style={styles.rcBold}>TỔNG NẠP</Text>
              <Text style={styles.rcBold}>{fmtComma(eaten)}</Text>
            </View>
          </View>

          <View style={styles.rcSection}>
            <View style={styles.rowBetween}>
              <Text style={styles.rcLineTxt}>HẠN MỨC NỀN</Text>
              <Text style={styles.rcLineVal}>{fmtComma(targets.baseCalories)}</Text>
            </View>
            {burned > 0 && (
              <View style={styles.rcCreditRow}>
                <Text style={{ fontFamily: MONO, fontSize: 11, color: '#15803D' }}>
                  CREDIT: TẬP LUYỆN
                </Text>
                <Text style={{ fontFamily: MONO, fontSize: 11, color: '#15803D' }}>
                  +{fmtComma(burned)}
                </Text>
              </View>
            )}
            <View style={styles.rowBetween}>
              <Text style={styles.rcLineTxt}>TỔNG HẠN MỨC</Text>
              <Text style={styles.rcLineVal}>{fmtComma(cap)}</Text>
            </View>
          </View>

          {/* Glossy dark balance stamp */}
          <View style={styles.rcTotalPill}>
            <Text style={{ fontFamily: MONO, fontSize: 10.5, color: '#A2ABA4' }}>
              {over ? 'VƯỢT MỨC' : 'CÒN LẠI'}
            </Text>
            <Text
              style={{
                fontFamily: MONO,
                fontSize: 32,
                color: over ? '#FF6B6B' : '#4ADE80',
                fontVariant: ['tabular-nums'],
              }}
            >
              {over ? '-' : ''}{fmtComma(rem)}
            </Text>
          </View>

          <View style={{ flexDirection: 'row', gap: 6 }}>
            {[
              { lbl: 'PRO', v: `${protein}/${targets.proteinGoal}` },
              { lbl: 'CARB', v: `${carbs}/${targets.carbsGoal}` },
              { lbl: 'FAT', v: `${fat}/${targets.fatGoal}` },
            ].map((b) => (
              <View key={b.lbl} style={styles.rcMacroBox}>
                <Text style={{ fontFamily: MONO, fontSize: 9, color: '#646962' }}>{b.lbl}</Text>
                <Text style={{ fontFamily: MONO, fontSize: 11, color: '#1C201C' }}>{b.v}</Text>
              </View>
            ))}
          </View>

          {/* Crisp pseudo barcode */}
          <View style={styles.barcodeRow}>
            {[2, 1, 2, 1, 3, 1, 2, 2, 1, 3, 1, 1, 2, 2, 1, 2, 3, 1, 2, 1, 2, 1, 3, 2, 1].map((w, i) => (
              <View
                key={i}
                style={{
                  width: w * 2,
                  height: 28,
                  backgroundColor: i % 2 === 0 ? '#1F2420' : 'transparent',
                  marginRight: 2,
                }}
              />
            ))}
          </View>
          <Text style={{ fontFamily: MONO, fontSize: 8.5, color: '#646962', textAlign: 'center' }}>
            THANK YOU · KEEP LOGGING · VAULT
          </Text>
        </View>
        {/* Scalloped perforated bottom edge */}
        <View style={styles.rcScallopRow}>
          {Array.from({ length: 22 }).map((_, i) => (
            <View key={i} style={styles.rcTooth} />
          ))}
        </View>
      </View>
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  scrollPad: { paddingHorizontal: 14, paddingTop: 10, paddingBottom: 120, gap: 12 },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  dateRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  smallDateLbl: { fontFamily: SANS_BOLD, fontSize: 12 },
  navIconBtn: { width: 32, height: 32, alignItems: 'center', justifyContent: 'center' },
  emptyLight: { fontFamily: SANS, fontSize: 13, color: '#787268', textAlign: 'center', paddingVertical: 18 },

  bannerInner: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12 },
  bannerDot: { width: 34, height: 34, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  bannerTag: { fontFamily: MONO, fontSize: 9, letterSpacing: 0.7 },
  bannerTitle: { fontFamily: SANS_BOLD, fontSize: 14, marginTop: 1 },

  sqThumb40: { width: 40, height: 40, borderRadius: 12, flexShrink: 0 },
  sqThumb44: { width: 44, height: 44, borderRadius: 14, flexShrink: 0 },
  sqThumb48: { width: 48, height: 48, borderRadius: 15, flexShrink: 0 },

  // #2 Kinfolk
  kfMasthead: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(29,27,24,0.08)',
    paddingBottom: 6,
  },
  kfBrand: { fontSize: 24, fontStyle: 'italic', color: '#1D1B18' },
  kfTrack: { height: 6, borderRadius: 99, backgroundColor: 'rgba(0,0,0,0.07)', overflow: 'hidden' },
  kfSubNum: { fontFamily: SANS, fontSize: 12, color: '#787268', fontVariant: ['tabular-nums'] },
  kfMacroBand: { flexDirection: 'row', paddingVertical: 14, paddingHorizontal: 14 },
  kfMacroCol: { flex: 1, paddingHorizontal: 6 },
  kfDivider: { borderLeftWidth: 1, borderLeftColor: 'rgba(29,27,24,0.08)' },
  kfMacroLbl: { fontFamily: SANS, fontSize: 11, color: '#787268' },
  kfMacroVal: { fontSize: 22, color: '#1D1B18', marginTop: 2, fontVariant: ['tabular-nums'] },
  kfMacroCap: { fontSize: 11, color: '#9A948A' },
  kfRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 12 },
  kfTime: { fontFamily: MONO, fontSize: 10.5, color: '#9A948A', width: 40 },
  kfRowSub: { fontFamily: SANS, fontSize: 11.5, color: '#787268', marginTop: 1 },

  // #3 Apple Glass
  apCircleBtn: { width: 34, height: 34, alignItems: 'center', justifyContent: 'center' },
  apRingCard: { flexDirection: 'row', alignItems: 'center', gap: 14, padding: 16 },
  apStatTxt: { fontFamily: SANS_BOLD, fontSize: 11.5, color: '#1D1D1F', fontVariant: ['tabular-nums'] },
  apRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
    padding: 8,
    borderRadius: 18,
    backgroundColor: 'rgba(15,23,42,0.045)',
  },
  apValPill: {
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: 'rgba(15,23,42,0.1)',
  },

  // #4 Metro
  metroTank: {
    height: 228,
    borderRadius: 28,
    overflow: 'hidden',
    backgroundColor: '#0E2868',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.24)',
    padding: 16,
    justifyContent: 'space-between',
    position: 'relative',
  },
  metroWater: { position: 'absolute', left: 0, right: 0, bottom: 0 },
  waveCrest: { height: 3, width: '100%', backgroundColor: 'rgba(255,255,255,0.55)' },
  metroBadgeDark: {
    backgroundColor: 'rgba(0,0,0,0.28)',
    paddingHorizontal: 11,
    paddingVertical: 4,
    borderRadius: 999,
  },
  metroBadgeTxt: { fontFamily: MONO, fontSize: 10, color: '#FFFFFF' },
  metroBadgeWhite: {
    backgroundColor: 'rgba(255,255,255,0.95)',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
  },
  metroTile: {
    flex: 1,
    borderRadius: 22,
    padding: 12,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.28)',
  },
  mtLbl: { fontFamily: SANS_BOLD, fontSize: 11, color: 'rgba(255,255,255,0.9)' },
  mtBig: { fontFamily: DISPLAY_BLACK, fontSize: 28, color: '#FFFFFF', marginTop: 6, fontVariant: ['tabular-nums'] },
  mtCap: { fontFamily: SANS_BOLD, fontSize: 10, color: 'rgba(255,255,255,0.85)' },
  metroActTile: { borderRadius: 22, padding: 14, borderWidth: 1, borderColor: 'rgba(255,255,255,0.25)' },
  metroNewTile: { padding: 14, justifyContent: 'space-between', minHeight: 74 },
  metroStrip: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 14, paddingVertical: 12 },

  // #5 Darkroom
  drMono: { fontFamily: MONO, fontSize: 10.5, color: '#A8A8A2' },
  drBadge: {
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: 999,
    backgroundColor: 'rgba(230,57,70,0.2)',
    borderWidth: 1,
    borderColor: 'rgba(230,57,70,0.45)',
  },
  drHeroFrame: {
    aspectRatio: 1.12,
    borderRadius: 26,
    overflow: 'hidden',
    backgroundColor: '#18181B',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.2)',
  },
  drHeroOverlay: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    padding: 15,
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 8,
  },
  drExpPill: {
    backgroundColor: 'rgba(255,255,255,0.18)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.32)',
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 999,
  },
  drStripThumb: {
    flex: 1,
    aspectRatio: 1,
    borderRadius: 18,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.18)',
  },
  drThumbTag: {
    position: 'absolute',
    bottom: 6,
    left: 6,
    backgroundColor: 'rgba(0,0,0,0.6)',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 999,
  },
  drMoreThumb: {
    width: 68,
    aspectRatio: 1,
    borderRadius: 18,
    backgroundColor: 'rgba(255,255,255,0.08)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.15)',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
  },
  drTrack: { height: 6, borderRadius: 99, backgroundColor: 'rgba(255,255,255,0.1)', overflow: 'hidden' },
  drMacro: { fontFamily: MONO, fontSize: 11, color: '#D4D4CE', fontVariant: ['tabular-nums'] },

  // #6 Transit
  ttCylinder: { flex: 1, alignItems: 'center', justifyContent: 'space-between', paddingVertical: 14 },
  ttTube: {
    flex: 1,
    width: 16,
    borderRadius: 99,
    backgroundColor: 'rgba(255,255,255,0.1)',
    marginVertical: 10,
    justifyContent: 'flex-end',
    padding: 2,
    overflow: 'hidden',
  },
  ttHeadCard: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', padding: 14 },
  ttTrackWrap: {
    borderLeftWidth: 3.5,
    borderLeftColor: 'rgba(15,19,22,0.28)',
    marginLeft: 10,
    paddingLeft: 16,
    gap: 12,
    paddingVertical: 4,
  },
  ttStopRow: { flexDirection: 'row', alignItems: 'center', position: 'relative' },
  ttDot: {
    width: 14,
    height: 14,
    borderRadius: 7,
    backgroundColor: '#FFFFFF',
    borderWidth: 2.5,
    borderColor: 'rgba(20,23,26,0.55)',
    position: 'absolute',
    left: -24.5,
  },
  ttStopCard: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 11 },
  ttNowPill: {
    backgroundColor: '#0057FF',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
    shadowColor: '#0057FF',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.55,
    shadowRadius: 10,
  },
  ttDotFuture: {
    width: 12,
    height: 12,
    borderRadius: 6,
    backgroundColor: '#FFFFFF',
    borderWidth: 2,
    borderColor: '#606972',
    borderStyle: 'dashed',
    position: 'absolute',
    left: -23.5,
  },
  ttFutureCard: {
    flex: 1,
    borderRadius: 18,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: 'rgba(20,23,26,0.22)',
    backgroundColor: 'rgba(255,255,255,0.45)',
    padding: 11,
  },

  // #7 Receipt
  rcShadow: {
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 18 },
    shadowOpacity: 0.5,
    shadowRadius: 24,
    elevation: 14,
  },
  rcPaper: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: 18,
    gap: 12,
  },
  rcHead: {
    alignItems: 'center',
    borderBottomWidth: 1.2,
    borderStyle: 'dashed',
    borderColor: 'rgba(17,21,18,0.36)',
    paddingBottom: 12,
    gap: 3,
  },
  rcLogo: { fontFamily: MONO, fontSize: 17, color: '#111512', letterSpacing: 2.5 },
  rcMeta: { fontFamily: MONO, fontSize: 9.5, color: '#4C524B' },
  rcChip: {
    marginTop: 4,
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: 999,
    backgroundColor: 'rgba(17,21,18,0.09)',
  },
  rcSection: {
    borderBottomWidth: 1.2,
    borderStyle: 'dashed',
    borderColor: 'rgba(17,21,18,0.32)',
    paddingBottom: 10,
    gap: 6,
  },
  rcLineTxt: { fontFamily: MONO, fontSize: 11.5, color: '#111512', flex: 1 },
  rcLineVal: { fontFamily: MONO, fontSize: 11.5, color: '#111512', fontVariant: ['tabular-nums'] },
  rcSubtotal: {
    paddingTop: 6,
    marginTop: 2,
    borderTopWidth: 1,
    borderStyle: 'dotted',
    borderColor: 'rgba(17,21,18,0.3)',
  },
  rcBold: { fontFamily: MONO, fontSize: 12, color: '#111512' },
  rcCreditRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    backgroundColor: 'rgba(21,128,61,0.14)',
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: 9,
  },
  rcTotalPill: {
    borderRadius: 16,
    backgroundColor: '#111512',
    paddingHorizontal: 14,
    paddingVertical: 11,
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
  },
  rcMacroBox: {
    flex: 1,
    borderRadius: 12,
    backgroundColor: '#E2E6DE',
    paddingVertical: 7,
    alignItems: 'center',
  },
  barcodeRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    paddingTop: 4,
    overflow: 'hidden',
  },
  rcScallopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    backgroundColor: '#FFFFFF',
    height: 9,
    overflow: 'hidden',
    borderBottomLeftRadius: 6,
    borderBottomRightRadius: 6,
  },
  rcTooth: {
    width: 12,
    height: 12,
    borderRadius: 6,
    backgroundColor: '#0F1412',
    marginTop: 3,
  },
});
