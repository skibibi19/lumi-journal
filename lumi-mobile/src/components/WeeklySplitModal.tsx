import React, { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import * as Haptics from 'expo-haptics';
import { Ionicons } from '@expo/vector-icons';
import {
  MUSCLE_META,
  WEEKDAY_ORDER,
  type DaySplitPlan,
  type ExerciseDef,
  type MuscleGroup,
  type WeekdayKey,
  type WeeklyWorkoutPlan,
} from '../types';
import { SPLIT_PRESETS } from '../lib/exerciseCatalog';
import { generateWeeklySplitWithAI } from '../lib/aiService';
import {
  formatDayPlanSummary,
  formatDayPlanTargets,
  reorderExerciseInDayPlan,
  resolveDayPlanExercises,
  toggleExerciseInDayPlan,
} from '../lib/planPreview';
import { playSound } from '../lib/soundEngine';
import { DISPLAY, MONO, SANS, SANS_BOLD, useTheme } from '../theme';
import { GlassCard } from './LiquidGlass';
import { useLayout } from '../lib/layoutContext';

interface WeeklySplitModalProps {
  visible: boolean;
  plan: WeeklyWorkoutPlan;
  catalog: ExerciseDef[];
  apiKey: string;
  initialFocusDay?: WeekdayKey;
  onClose: () => void;
  onSave: (plan: WeeklyWorkoutPlan) => void;
  onUpdateCatalog?: (next: ExerciseDef[]) => void;
}

const DAY_TYPES: Array<{ id: DaySplitPlan['type']; label: string }> = [
  { id: 'strength', label: 'Tạ' },
  { id: 'run', label: 'Chạy' },
  { id: 'swim', label: 'Bơi' },
  { id: 'cycle', label: 'Đạp' },
  { id: 'rest', label: 'Nghỉ' },
];

const PICKER_MUSCLES: Array<MuscleGroup | 'all'> = [
  'all',
  'chest',
  'back',
  'legs',
  'shoulders',
  'arms',
  'core',
  'cardio',
];

export const WeeklySplitModal: React.FC<WeeklySplitModalProps> = ({
  visible,
  plan,
  catalog,
  apiKey,
  initialFocusDay,
  onClose,
  onSave,
  onUpdateCatalog,
}) => {
  const { theme } = useTheme();
  const lp = useLayout();
  const tc = theme.colors;

  const [draft, setDraft] = useState<WeeklyWorkoutPlan>(plan);
  const [aiPrompt, setAiPrompt] = useState('');
  const [daysPerWeek, setDaysPerWeek] = useState('4');
  const [generating, setGenerating] = useState(false);

  // Expanded day card so user can inspect & edit all exercises / cardio targets for ANY weekday
  const [expandedDay, setExpandedDay] = useState<WeekdayKey | null>(initialFocusDay ?? '1');

  // Inline in-modal Exercise Picker overlay (avoids nested iOS pageSheet Modal crash risk!)
  const [pickerDay, setPickerDay] = useState<WeekdayKey | null>(null);
  const [pickerSearch, setPickerSearch] = useState('');
  const [pickerMuscle, setPickerMuscle] = useState<MuscleGroup | 'all'>('all');

  useEffect(() => {
    if (visible) {
      const cloned = {} as Record<WeekdayKey, DaySplitPlan>;
      for (const { key } of WEEKDAY_ORDER) {
        const src = plan.schedule[key];
        cloned[key] = src
          ? { ...src, exerciseIds: [...(src.exerciseIds ?? [])] }
          : { label: 'Nghỉ phục hồi', type: 'rest', exerciseIds: [] };
      }
      setDraft({
        reminderTime: plan.reminderTime,
        schedule: cloned,
      });
      setExpandedDay(initialFocusDay ?? (String(new Date().getDay()) as WeekdayKey));
      setPickerDay(null);
      setPickerSearch('');
      setPickerMuscle('all');
    }
  }, [visible, plan, initialFocusDay]);

  const updateDay = (key: WeekdayKey, patch: Partial<DaySplitPlan>) => {
    setDraft((prev) => ({
      ...prev,
      schedule: {
        ...prev.schedule,
        [key]: { ...prev.schedule[key], ...patch },
      },
    }));
  };

  const handleToggleExercise = (dayKey: WeekdayKey, exerciseId: string) => {
    Haptics.selectionAsync();
    playSound('tap', lp.id);
    setDraft((prev) => ({
      ...prev,
      schedule: {
        ...prev.schedule,
        [dayKey]: toggleExerciseInDayPlan(prev.schedule[dayKey], exerciseId),
      },
    }));
  };

  const handleReorderExercise = (dayKey: WeekdayKey, index: number, dir: -1 | 1) => {
    Haptics.selectionAsync();
    setDraft((prev) => ({
      ...prev,
      schedule: {
        ...prev.schedule,
        [dayKey]: reorderExerciseInDayPlan(prev.schedule[dayKey], index, dir),
      },
    }));
  };

  const handleQuickCreateExercise = () => {
    const clean = pickerSearch.trim();
    if (!clean || !pickerDay) return;
    const slug = `custom_${clean
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/đ/g, 'd')
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_|_$/g, '')
      .slice(0, 32)}_${Date.now().toString(36).slice(-4)}`;
    const muscle: MuscleGroup = pickerMuscle === 'all' ? 'other' : pickerMuscle;
    const created: ExerciseDef = {
      id: slug,
      canonicalName: clean,
      muscleGroup: muscle,
      equipment: 'other',
      aliases: [clean.toLowerCase()],
      isCustom: true,
    };
    if (onUpdateCatalog) {
      onUpdateCatalog([...catalog, created]);
    }
    handleToggleExercise(pickerDay, created.id);
    setPickerSearch('');
  };

  const filteredCatalog = useMemo(() => {
    const q = pickerSearch.trim().toLowerCase();
    return catalog.filter((ex) => {
      if (pickerMuscle !== 'all' && ex.muscleGroup !== pickerMuscle) return false;
      if (!q) return true;
      return (
        ex.canonicalName.toLowerCase().includes(q) ||
        ex.aliases.some((a) => a.toLowerCase().includes(q))
      );
    });
  }, [catalog, pickerSearch, pickerMuscle]);

  const handleAIGenerate = async () => {
    if (!aiPrompt.trim()) {
      Alert.alert('Nhập mục tiêu', 'VD: Tập 4 buổi tăng cơ + 2 buổi chạy 5km.');
      return;
    }
    setGenerating(true);
    try {
      const next = await generateWeeklySplitWithAI({
        goalText: aiPrompt.trim(),
        daysPerWeek: Math.max(2, Math.min(7, Number(daysPerWeek) || 4)),
        catalog,
        apiKey,
      });
      setDraft(next);
      setExpandedDay('1');
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      Alert.alert('Đã thiết kế lịch tuần!', 'Chạm từng thứ T2–CN bên dưới để xem & chỉnh danh sách bài tập rồi bấm Lưu.');
    } catch (err) {
      Alert.alert('Chưa tạo được lịch AI', err instanceof Error ? err.message : 'Thử lại sau nhé.');
    } finally {
      setGenerating(false);
    }
  };

  const pickerDayMeta = pickerDay
    ? WEEKDAY_ORDER.find((w) => w.key === pickerDay)
    : null;
  const pickerDayPlan = pickerDay ? draft.schedule[pickerDay] : null;

  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      <View
        style={
          Platform.OS === 'web'
            ? { flex: 1, backgroundColor: '#191918', alignItems: 'center' }
            : { flex: 1 }
        }
      >
        <SafeAreaView
          edges={['top', 'bottom']}
          style={[
            styles.root,
            { backgroundColor: lp.modalBg },
            Platform.OS === 'web' && {
              width: '100%',
              maxWidth: 430,
              borderLeftWidth: 2,
              borderRightWidth: 2,
              borderColor: '#3A3A36',
            },
          ]}
        >
          {/* Header */}
          <View
            style={[
              styles.header,
              {
                backgroundColor: lp.isDark ? 'rgba(20,22,28,0.92)' : lp.modalBg,
                borderBottomColor: lp.border,
              },
            ]}
          >
            <View style={{ flex: 1 }}>
              <Text style={[styles.sub, { fontFamily: lp.eyebrowFont, color: lp.muted }]}>
                WEEKLY SPLIT // CHẠM TỪNG NGÀY XEM BÀI
              </Text>
              <Text
                style={[
                  styles.title,
                  {
                    fontFamily: lp.titleFont,
                    fontStyle: lp.titleItalic ? 'italic' : 'normal',
                    color: lp.ink,
                  },
                ]}
              >
                Lịch tập tuần T2–CN
              </Text>
            </View>
            <Pressable
              onPress={onClose}
              style={[styles.closeBtn, { backgroundColor: lp.surfaceAlt, borderColor: lp.border }]}
            >
              <Ionicons name="close" size={20} color={lp.ink} />
            </Pressable>
          </View>

          <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
            {/* Presets */}
            <GlassCard variant={theme.isDark ? 'dark' : 'light'} radius={22} contentStyle={{ padding: 13, gap: 9 }}>
              <Text style={[styles.sectionLbl, { color: tc.inkSecondary }]}>MẪU GIÁO ÁN NHANH</Text>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 7 }}>
                {SPLIT_PRESETS.map((p) => (
                  <Pressable
                    key={p.name}
                    onPress={() => {
                      Haptics.selectionAsync();
                      playSound('switch', lp.id);
                      const cloned = {} as Record<WeekdayKey, DaySplitPlan>;
                      for (const { key } of WEEKDAY_ORDER) {
                        const src = p.plan.schedule[key];
                        cloned[key] = { ...src, exerciseIds: [...(src.exerciseIds ?? [])] };
                      }
                      setDraft({
                        reminderTime: p.plan.reminderTime,
                        schedule: cloned,
                      });
                      setExpandedDay('1');
                    }}
                    style={[styles.presetBtn, { backgroundColor: tc.volt, borderColor: tc.line }]}
                  >
                    <Text style={{ fontFamily: MONO, fontSize: 10.5, color: tc.onVolt }}>{p.name}</Text>
                  </Pressable>
                ))}
              </View>
            </GlassCard>

            {/* AI Generator */}
            <GlassCard variant={theme.isDark ? 'dark' : 'light'} radius={22} contentStyle={{ padding: 13, gap: 9 }}>
              <Text style={[styles.sectionLbl, { color: tc.cobalt }]}>✨ AI TẠO LỊCH RIÊNG</Text>
              <TextInput
                value={aiPrompt}
                onChangeText={setAiPrompt}
                placeholder="VD: Push/Pull/Legs + 2 buổi chạy 5km, 1 buổi bơi"
                placeholderTextColor={tc.inkTertiary}
                style={[styles.input, { backgroundColor: tc.surface, borderColor: tc.line, color: tc.ink }]}
              />
              <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
                <Text style={{ fontFamily: MONO, fontSize: 10.5, color: tc.inkSecondary }}>Buổi/tuần:</Text>
                <TextInput
                  value={daysPerWeek}
                  onChangeText={setDaysPerWeek}
                  keyboardType="number-pad"
                  style={[
                    styles.input,
                    {
                      width: 54,
                      textAlign: 'center',
                      backgroundColor: tc.surface,
                      borderColor: tc.line,
                      color: tc.ink,
                    },
                  ]}
                />
                <Pressable
                  onPress={handleAIGenerate}
                  disabled={generating}
                  style={[styles.aiBtn, { backgroundColor: tc.cobalt }]}
                >
                  {generating ? (
                    <ActivityIndicator size="small" color="#FFF" />
                  ) : (
                    <>
                      <Ionicons name="sparkles" size={14} color="#FFF" />
                      <Text style={{ fontFamily: MONO, fontSize: 11, color: '#FFF' }}>TẠO LỊCH AI</Text>
                    </>
                  )}
                </Pressable>
              </View>
            </GlassCard>

            {/* Reminder time */}
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 4 }}>
              <Text style={{ fontFamily: MONO, fontSize: 11, color: tc.inkSecondary }}>GIỜ NHẮC HẰNG NGÀY</Text>
              <TextInput
                value={draft.reminderTime}
                onChangeText={(v) => setDraft((prev) => ({ ...prev, reminderTime: v }))}
                placeholder="17:30"
                style={[
                  styles.input,
                  {
                    width: 90,
                    textAlign: 'center',
                    fontFamily: MONO,
                    backgroundColor: tc.surface,
                    borderColor: tc.line,
                    color: tc.ink,
                  },
                ]}
              />
            </View>

            {/* Days T2-CN with expandable Exercise List & Cardio Targets */}
            {WEEKDAY_ORDER.map(({ key, short, full }) => {
              const day = draft.schedule[key];
              const isExpanded = expandedDay === key;
              const resolvedExercises = resolveDayPlanExercises(day, catalog);
              const targets = formatDayPlanTargets(day);
              const summaryText = formatDayPlanSummary(day, catalog, 3);
              const isCardioType = day.type === 'run' || day.type === 'swim' || day.type === 'cycle';

              return (
                <GlassCard
                  key={key}
                  variant={theme.isDark ? 'dark' : 'light'}
                  radius={20}
                  contentStyle={{ padding: 12, gap: 9 }}
                >
                  {/* Row 1: Weekday badge + Editable title + Expand toggle */}
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                    <Pressable
                      onPress={() => {
                        Haptics.selectionAsync();
                        setExpandedDay(isExpanded ? null : key);
                      }}
                      style={[
                        styles.dayBadge,
                        {
                          backgroundColor: day.type === 'rest' ? tc.surfaceAlt : tc.darkPlate,
                          borderWidth: isExpanded ? 1.5 : 0,
                          borderColor: tc.signal,
                        },
                      ]}
                    >
                      <Text
                        style={{
                          fontFamily: MONO,
                          fontSize: 11,
                          color: day.type === 'rest' ? tc.inkSecondary : tc.volt,
                        }}
                      >
                        {short}
                      </Text>
                    </Pressable>
                    <TextInput
                      value={day.label}
                      onChangeText={(label) => updateDay(key, { label })}
                      placeholder={full}
                      placeholderTextColor={tc.inkTertiary}
                      style={[styles.dayTitleInput, { color: tc.ink, minWidth: 0 }]}
                    />
                    <Pressable
                      onPress={() => {
                        Haptics.selectionAsync();
                        playSound('tap', lp.id);
                        setExpandedDay(isExpanded ? null : key);
                      }}
                      hitSlop={8}
                      style={[
                        styles.expandPill,
                        {
                          backgroundColor: isExpanded ? tc.cobalt : tc.surfaceAlt,
                          borderColor: isExpanded ? 'transparent' : tc.line,
                        },
                      ]}
                    >
                      <Text
                        style={{
                          fontFamily: MONO,
                          fontSize: 9.5,
                          color: isExpanded ? '#FFFFFF' : tc.ink,
                        }}
                      >
                        {day.type === 'rest'
                          ? 'GHI CHÚ'
                          : resolvedExercises.length > 0
                            ? `${resolvedExercises.length} BÀI`
                            : 'CHI TIẾT'}
                      </Text>
                      <Ionicons
                        name={isExpanded ? 'chevron-up' : 'chevron-down'}
                        size={12}
                        color={isExpanded ? '#FFFFFF' : tc.ink}
                      />
                    </Pressable>
                  </View>

                  {/* Row 2: Type selector chips */}
                  <View style={{ flexDirection: 'row', gap: 5, flexWrap: 'wrap', alignItems: 'center' }}>
                    {DAY_TYPES.map((dt) => {
                      const active = day.type === dt.id;
                      return (
                        <Pressable
                          key={dt.id}
                          onPress={() => {
                            Haptics.selectionAsync();
                            updateDay(key, { type: dt.id });
                          }}
                          style={[
                            styles.typeChip,
                            {
                              backgroundColor: active ? tc.signal : tc.bg,
                              borderColor: tc.line,
                            },
                          ]}
                        >
                          <Text
                            style={{
                              fontFamily: MONO,
                              fontSize: 9.5,
                              color: active ? tc.onSignal : tc.ink,
                            }}
                          >
                            {dt.label}
                          </Text>
                        </Pressable>
                      );
                    })}
                    {targets.length > 0 && !isExpanded ? (
                      <Text style={{ fontFamily: MONO, fontSize: 9.5, color: tc.cobalt, marginLeft: 4 }}>
                        🎯 {targets.join(' · ')}
                      </Text>
                    ) : null}
                  </View>

                  {/* Collapsed preview line so user ALWAYS sees exercises at a glance */}
                  {!isExpanded && (
                    <Pressable
                      onPress={() => {
                        Haptics.selectionAsync();
                        setExpandedDay(key);
                      }}
                      style={[
                        styles.collapsedPreview,
                        { backgroundColor: tc.bg, borderColor: tc.line },
                      ]}
                    >
                      <Text
                        style={{ fontFamily: SANS, fontSize: 12, color: tc.inkSecondary, flex: 1 }}
                        numberOfLines={2}
                      >
                        {summaryText}
                      </Text>
                      <Ionicons name="eye-outline" size={14} color={tc.cobalt} />
                    </Pressable>
                  )}

                  {/* Expanded Drawer: Full exercise list + Reorder + Add + Cardio Targets + Notes */}
                  {isExpanded && (
                    <View
                      style={[
                        styles.expandedBox,
                        { backgroundColor: tc.bg, borderColor: tc.line },
                      ]}
                    >
                      {/* Cardio Distance / Duration Targets */}
                      {isCardioType && (
                        <View style={{ flexDirection: 'row', gap: 8 }}>
                          <View style={{ flex: 1, gap: 4 }}>
                            <Text style={{ fontFamily: MONO, fontSize: 9, color: tc.inkSecondary }}>
                              CỰ LY MỤC TIÊU (KM)
                            </Text>
                            <TextInput
                              value={day.targetDistanceKm ? String(day.targetDistanceKm) : ''}
                              onChangeText={(raw) => {
                                const n = Number(raw.replace(',', '.'));
                                updateDay(key, {
                                  targetDistanceKm:
                                    raw.trim() && Number.isFinite(n) && n > 0 ? n : undefined,
                                });
                              }}
                              keyboardType="decimal-pad"
                              placeholder={day.type === 'swim' ? 'VD: 1 (1000m)' : 'VD: 5'}
                              placeholderTextColor={tc.inkTertiary}
                              style={[
                                styles.miniInput,
                                { backgroundColor: tc.surface, borderColor: tc.line, color: tc.ink },
                              ]}
                            />
                          </View>
                          <View style={{ flex: 1, gap: 4 }}>
                            <Text style={{ fontFamily: MONO, fontSize: 9, color: tc.inkSecondary }}>
                              THỜI GIAN (PHÚT)
                            </Text>
                            <TextInput
                              value={day.targetDurationMin ? String(day.targetDurationMin) : ''}
                              onChangeText={(raw) => {
                                const n = Number(raw.replace(',', '.'));
                                updateDay(key, {
                                  targetDurationMin:
                                    raw.trim() && Number.isFinite(n) && n > 0
                                      ? Math.round(n)
                                      : undefined,
                                });
                              }}
                              keyboardType="number-pad"
                              placeholder="VD: 35"
                              placeholderTextColor={tc.inkTertiary}
                              style={[
                                styles.miniInput,
                                { backgroundColor: tc.surface, borderColor: tc.line, color: tc.ink },
                              ]}
                            />
                          </View>
                        </View>
                      )}

                      {/* Target / Coaching Note */}
                      <View style={{ gap: 4 }}>
                        <Text style={{ fontFamily: MONO, fontSize: 9, color: tc.inkSecondary }}>
                          GHI CHÚ GIÁO ÁN / PACE / KỸ THUẬT
                        </Text>
                        <TextInput
                          value={day.targetNote ?? ''}
                          onChangeText={(v) => updateDay(key, { targetNote: v || undefined })}
                          placeholder="VD: Norwegian 4×4 (85-95% HR) hoặc Plyo Box Jump + Iso..."
                          placeholderTextColor={tc.inkTertiary}
                          multiline
                          style={[
                            styles.miniInput,
                            {
                              backgroundColor: tc.surface,
                              borderColor: tc.line,
                              color: tc.ink,
                              minHeight: 38,
                            },
                          ]}
                        />
                      </View>

                      {/* Scheduled Exercises List */}
                      {day.type !== 'rest' && (
                        <View style={{ gap: 6 }}>
                          <View
                            style={{
                              flexDirection: 'row',
                              alignItems: 'center',
                              justifyContent: 'space-between',
                            }}
                          >
                            <Text style={{ fontFamily: MONO, fontSize: 9.5, color: tc.inkSecondary }}>
                              DANH SÁCH BÀI TẬP ({resolvedExercises.length})
                            </Text>
                            <Pressable
                              onPress={() => {
                                Haptics.selectionAsync();
                                playSound('tap', lp.id);
                                setPickerSearch('');
                                setPickerMuscle(isCardioType ? 'cardio' : 'all');
                                setPickerDay(key);
                              }}
                              style={[styles.addExBtn, { backgroundColor: tc.cobalt }]}
                            >
                              <Ionicons name="add" size={13} color="#FFFFFF" />
                              <Text style={{ fontFamily: MONO, fontSize: 9.5, color: '#FFFFFF' }}>
                                THÊM / CHỌN BÀI
                              </Text>
                            </Pressable>
                          </View>

                          {resolvedExercises.length === 0 ? (
                            <Text
                              style={{
                                fontFamily: SANS,
                                fontSize: 12,
                                color: tc.inkTertiary,
                                fontStyle: 'italic',
                                paddingVertical: 4,
                              }}
                            >
                              Chưa có bài mẫu nào cho {full}. Bấm "THÊM / CHỌN BÀI" để gắn bài từ thư viện ({catalog.length} bài).
                            </Text>
                          ) : (
                            resolvedExercises.map((exDef, idx) => {
                              const mMeta = MUSCLE_META[exDef.muscleGroup] ?? MUSCLE_META.other;
                              return (
                                <View
                                  key={`${key}-${exDef.id}`}
                                  style={[
                                    styles.exRow,
                                    { backgroundColor: tc.surface, borderColor: tc.line },
                                  ]}
                                >
                                  <Text
                                    style={{
                                      fontFamily: MONO,
                                      fontSize: 10,
                                      color: tc.inkTertiary,
                                      width: 20,
                                    }}
                                  >
                                    {String(idx + 1).padStart(2, '0')}
                                  </Text>
                                  <View style={{ flex: 1, minWidth: 0 }}>
                                    <Text
                                      style={{ fontFamily: SANS_BOLD, fontSize: 12.5, color: tc.ink }}
                                      numberOfLines={1}
                                    >
                                      {exDef.canonicalName}
                                    </Text>
                                    <Text style={{ fontFamily: MONO, fontSize: 9, color: mMeta.color }}>
                                      {mMeta.label.toUpperCase()}
                                    </Text>
                                  </View>
                                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 2 }}>
                                    {idx > 0 && (
                                      <Pressable
                                        onPress={() => handleReorderExercise(key, idx, -1)}
                                        hitSlop={6}
                                        style={styles.exIconBtn}
                                      >
                                        <Ionicons name="arrow-up" size={13} color={tc.inkSecondary} />
                                      </Pressable>
                                    )}
                                    {idx < resolvedExercises.length - 1 && (
                                      <Pressable
                                        onPress={() => handleReorderExercise(key, idx, 1)}
                                        hitSlop={6}
                                        style={styles.exIconBtn}
                                      >
                                        <Ionicons name="arrow-down" size={13} color={tc.inkSecondary} />
                                      </Pressable>
                                    )}
                                    <Pressable
                                      onPress={() => handleToggleExercise(key, exDef.id)}
                                      hitSlop={6}
                                      style={styles.exIconBtn}
                                    >
                                      <Ionicons name="close-circle" size={16} color="#DC2626" />
                                    </Pressable>
                                  </View>
                                </View>
                              );
                            })
                          )}
                        </View>
                      )}
                    </View>
                  )}
                </GlassCard>
              );
            })}

            <Pressable
              onPress={() => {
                Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
                playSound('success', lp.id);
                onSave(draft);
                onClose();
              }}
              style={[styles.saveBtn, { backgroundColor: tc.signal, borderColor: tc.line }]}
            >
              <Ionicons name="checkmark" size={18} color={tc.onSignal} />
              <Text style={{ fontFamily: MONO, fontSize: 12.5, color: tc.onSignal }}>LƯU LỊCH TẬP TUẦN</Text>
            </Pressable>
          </ScrollView>

          {/* In-Modal Multi-Select Exercise Picker Overlay (0 nested Modal crash risk on iOS!) */}
          {pickerDay && pickerDayPlan && (
            <View
              style={[
                styles.pickerOverlay,
                { backgroundColor: lp.modalBg },
              ]}
            >
              <View style={[styles.header, { borderBottomColor: lp.border }]}>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.sub, { fontFamily: lp.eyebrowFont, color: lp.accent }]}>
                    CHỌN BÀI CHO {pickerDayMeta?.full.toUpperCase()}
                  </Text>
                  <Text style={[styles.title, { fontFamily: lp.cardTitleFont, color: lp.ink }]}>
                    Đã chọn {pickerDayPlan.exerciseIds.length} bài
                  </Text>
                </View>
                <Pressable
                  onPress={() => setPickerDay(null)}
                  style={[styles.donePickBtn, { backgroundColor: tc.signal }]}
                >
                  <Text style={{ fontFamily: MONO, fontSize: 11, color: tc.onSignal }}>XONG ✓</Text>
                </Pressable>
              </View>

              <View style={{ padding: 12, gap: 9 }}>
                <TextInput
                  value={pickerSearch}
                  onChangeText={setPickerSearch}
                  placeholder="Tìm tên bài tập (VD: squat, bench, bơi, chạy...)"
                  placeholderTextColor={tc.inkTertiary}
                  style={[
                    styles.input,
                    { backgroundColor: tc.surface, borderColor: tc.line, color: tc.ink },
                  ]}
                />

                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={{ gap: 6 }}
                >
                  {PICKER_MUSCLES.map((m) => {
                    const active = pickerMuscle === m;
                    const label = m === 'all' ? 'Tất cả' : MUSCLE_META[m].label;
                    return (
                      <Pressable
                        key={m}
                        onPress={() => setPickerMuscle(m)}
                        style={[
                          styles.typeChip,
                          {
                            backgroundColor: active ? tc.cobalt : tc.surfaceAlt,
                            borderColor: tc.line,
                          },
                        ]}
                      >
                        <Text
                          style={{
                            fontFamily: MONO,
                            fontSize: 9.5,
                            color: active ? '#FFFFFF' : tc.ink,
                          }}
                        >
                          {label}
                        </Text>
                      </Pressable>
                    );
                  })}
                </ScrollView>

                {pickerSearch.trim().length >= 2 &&
                  !catalog.some(
                    (c) => c.canonicalName.toLowerCase() === pickerSearch.trim().toLowerCase()
                  ) && (
                    <Pressable
                      onPress={handleQuickCreateExercise}
                      style={[
                        styles.addExBtn,
                        { backgroundColor: tc.volt, alignSelf: 'flex-start', paddingVertical: 7, paddingHorizontal: 11 },
                      ]}
                    >
                      <Ionicons name="add-circle" size={14} color={tc.onVolt} />
                      <Text style={{ fontFamily: MONO, fontSize: 10, color: tc.onVolt }}>
                        TẠO & GẮN BÀI MỚI: "{pickerSearch.trim()}"
                      </Text>
                    </Pressable>
                  )}
              </View>

              <ScrollView
                style={{ flex: 1 }}
                contentContainerStyle={{ paddingHorizontal: 12, paddingBottom: 28, gap: 7 }}
                keyboardShouldPersistTaps="handled"
              >
                {filteredCatalog.map((exDef) => {
                  const selected = pickerDayPlan.exerciseIds.includes(exDef.id);
                  const mMeta = MUSCLE_META[exDef.muscleGroup] ?? MUSCLE_META.other;
                  return (
                    <Pressable
                      key={exDef.id}
                      onPress={() => handleToggleExercise(pickerDay, exDef.id)}
                      style={[
                        styles.exRow,
                        {
                          backgroundColor: selected
                            ? theme.isDark
                              ? 'rgba(59,130,246,0.22)'
                              : 'rgba(37,99,235,0.10)'
                            : tc.surface,
                          borderColor: selected ? tc.cobalt : tc.line,
                          paddingVertical: 10,
                        },
                      ]}
                    >
                      <View style={{ flex: 1, minWidth: 0 }}>
                        <Text style={{ fontFamily: SANS_BOLD, fontSize: 13, color: tc.ink }}>
                          {exDef.canonicalName}
                        </Text>
                        <Text style={{ fontFamily: MONO, fontSize: 9.5, color: mMeta.color }}>
                          {mMeta.label.toUpperCase()}
                        </Text>
                      </View>
                      <Ionicons
                        name={selected ? 'checkmark-circle' : 'add-circle-outline'}
                        size={22}
                        color={selected ? tc.cobalt : tc.inkTertiary}
                      />
                    </Pressable>
                  );
                })}
              </ScrollView>
            </View>
          )}
        </SafeAreaView>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  root: { flex: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1.5,
    gap: 10,
  },
  sub: { fontFamily: MONO, fontSize: 9.5, letterSpacing: 0.8 },
  title: { fontFamily: DISPLAY, fontSize: 20 },
  closeBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    borderWidth: 1.2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  body: { padding: 14, gap: 11, paddingBottom: 34 },
  sectionLbl: { fontFamily: MONO, fontSize: 9.5, letterSpacing: 0.7 },
  presetBtn: { borderWidth: 1, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 7 },
  input: {
    borderWidth: 1.2,
    borderRadius: 14,
    paddingHorizontal: 11,
    paddingVertical: 8,
    fontFamily: SANS,
    fontSize: 13.5,
  },
  miniInput: {
    borderWidth: 1,
    borderRadius: 11,
    paddingHorizontal: 10,
    paddingVertical: 7,
    fontFamily: SANS,
    fontSize: 12.5,
    minWidth: 0,
  },
  aiBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    borderRadius: 14,
    paddingVertical: 10,
  },
  dayBadge: { width: 36, height: 32, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  dayTitleInput: { flex: 1, fontFamily: SANS_BOLD, fontSize: 14, paddingVertical: 4 },
  expandPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 9,
    paddingVertical: 5,
  },
  typeChip: { borderWidth: 1, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4 },
  collapsedPreview: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  expandedBox: {
    borderWidth: 1,
    borderRadius: 14,
    padding: 10,
    gap: 10,
  },
  addExBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    borderRadius: 999,
    paddingHorizontal: 9,
    paddingVertical: 5,
  },
  exRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 10,
    paddingVertical: 7,
  },
  exIconBtn: {
    padding: 4,
  },
  saveBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    borderWidth: 1.5,
    borderRadius: 18,
    paddingVertical: 14,
    marginTop: 4,
  },
  pickerOverlay: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    zIndex: 20,
  },
  donePickBtn: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 999,
  },
});
