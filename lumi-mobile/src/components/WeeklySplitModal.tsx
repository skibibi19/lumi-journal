import React, { useState } from 'react';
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
  WEEKDAY_ORDER,
  type DaySplitPlan,
  type ExerciseDef,
  type WeekdayKey,
  type WeeklyWorkoutPlan,
} from '../types';
import { SPLIT_PRESETS } from '../lib/exerciseCatalog';
import { generateWeeklySplitWithAI } from '../lib/aiService';
import { DISPLAY, MONO, SANS, SANS_BOLD, useTheme } from '../theme';
import { GlassCard } from './LiquidGlass';
import { useLayout } from '../lib/layoutContext';

interface WeeklySplitModalProps {
  visible: boolean;
  plan: WeeklyWorkoutPlan;
  catalog: ExerciseDef[];
  apiKey: string;
  onClose: () => void;
  onSave: (plan: WeeklyWorkoutPlan) => void;
}

const DAY_TYPES: Array<{ id: DaySplitPlan['type']; label: string }> = [
  { id: 'strength', label: 'Tạ' },
  { id: 'run', label: 'Chạy' },
  { id: 'swim', label: 'Bơi' },
  { id: 'cycle', label: 'Đạp' },
  { id: 'rest', label: 'Nghỉ' },
];

export const WeeklySplitModal: React.FC<WeeklySplitModalProps> = ({
  visible,
  plan,
  catalog,
  apiKey,
  onClose,
  onSave,
}) => {
  const { theme } = useTheme();
  const lp = useLayout();
  const tc = theme.colors;
  const [draft, setDraft] = useState<WeeklyWorkoutPlan>(plan);
  const [aiPrompt, setAiPrompt] = useState('');
  const [daysPerWeek, setDaysPerWeek] = useState('4');
  const [generating, setGenerating] = useState(false);

  React.useEffect(() => {
    if (visible) {
      setDraft({
        reminderTime: plan.reminderTime,
        schedule: { ...plan.schedule },
      });
    }
  }, [visible, plan]);

  const updateDay = (key: WeekdayKey, patch: Partial<DaySplitPlan>) => {
    setDraft((prev) => ({
      ...prev,
      schedule: {
        ...prev.schedule,
        [key]: { ...prev.schedule[key], ...patch },
      },
    }));
  };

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
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      Alert.alert('Đã thiết kế lịch tuần!', 'Kiểm tra từng ngày bên dưới rồi bấm Lưu.');
    } catch (err) {
      Alert.alert('Chưa tạo được lịch AI', err instanceof Error ? err.message : 'Thử lại sau nhé.');
    } finally {
      setGenerating(false);
    }
  };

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
          <View style={[styles.header, { backgroundColor: lp.isDark ? 'rgba(20,22,28,0.92)' : lp.modalBg, borderBottomColor: lp.border }]}>
            <View>
              <Text style={[styles.sub, { fontFamily: lp.eyebrowFont, color: lp.muted }]}>WEEKLY SPLIT // T2–CN</Text>
              <Text style={[styles.title, { fontFamily: lp.titleFont, fontStyle: lp.titleItalic ? 'italic' : 'normal', color: lp.ink }]}>Lịch tập tuần</Text>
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
                      setDraft({
                        reminderTime: p.plan.reminderTime,
                        schedule: { ...p.plan.schedule },
                      });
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
                  style={[styles.input, { width: 54, textAlign: 'center', backgroundColor: tc.surface, borderColor: tc.line, color: tc.ink }]}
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
                style={[styles.input, { width: 90, textAlign: 'center', fontFamily: MONO, backgroundColor: tc.surface, borderColor: tc.line, color: tc.ink }]}
              />
            </View>

            {/* Days T2-CN */}
            {WEEKDAY_ORDER.map(({ key, short, full }) => {
              const day = draft.schedule[key];
              return (
                <GlassCard key={key} variant={theme.isDark ? 'dark' : 'light'} radius={20} contentStyle={{ padding: 12, gap: 8 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                    <View style={[styles.dayBadge, { backgroundColor: day.type === 'rest' ? tc.surfaceAlt : tc.darkPlate }]}>
                      <Text style={{ fontFamily: MONO, fontSize: 11, color: day.type === 'rest' ? tc.inkSecondary : tc.volt }}>
                        {short}
                      </Text>
                    </View>
                    <TextInput
                      value={day.label}
                      onChangeText={(label) => updateDay(key, { label })}
                      placeholder={full}
                      placeholderTextColor={tc.inkTertiary}
                      style={[styles.dayTitleInput, { color: tc.ink }]}
                    />
                  </View>
                  <View style={{ flexDirection: 'row', gap: 5, flexWrap: 'wrap' }}>
                    {DAY_TYPES.map((dt) => {
                      const active = day.type === dt.id;
                      return (
                        <Pressable
                          key={dt.id}
                          onPress={() => updateDay(key, { type: dt.id })}
                          style={[
                            styles.typeChip,
                            {
                              backgroundColor: active ? tc.signal : tc.bg,
                              borderColor: tc.line,
                            },
                          ]}
                        >
                          <Text style={{ fontFamily: MONO, fontSize: 9.5, color: active ? tc.onSignal : tc.ink }}>
                            {dt.label}
                          </Text>
                        </Pressable>
                      );
                    })}
                    {day.type === 'strength' && (
                      <Text style={{ fontFamily: MONO, fontSize: 9.5, color: tc.cobalt, alignSelf: 'center', marginLeft: 4 }}>
                        {day.exerciseIds.length} bài mẫu
                      </Text>
                    )}
                  </View>
                </GlassCard>
              );
            })}

            <Pressable
              onPress={() => {
                Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
                onSave(draft);
                onClose();
              }}
              style={[styles.saveBtn, { backgroundColor: tc.signal, borderColor: tc.line }]}
            >
              <Ionicons name="checkmark" size={18} color={tc.onSignal} />
              <Text style={{ fontFamily: MONO, fontSize: 12.5, color: tc.onSignal }}>LƯU LỊCH TẬP TUẦN</Text>
            </Pressable>
          </ScrollView>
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
  },
  sub: { fontFamily: MONO, fontSize: 9.5, letterSpacing: 0.8 },
  title: { fontFamily: DISPLAY, fontSize: 20 },
  closeBtn: { width: 36, height: 36, borderRadius: 18, borderWidth: 1.2, alignItems: 'center', justifyContent: 'center' },
  body: { padding: 14, gap: 11, paddingBottom: 34 },
  sectionLbl: { fontFamily: MONO, fontSize: 9.5, letterSpacing: 0.7 },
  presetBtn: { borderWidth: 1, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 7 },
  input: { borderWidth: 1.2, borderRadius: 14, paddingHorizontal: 11, paddingVertical: 8, fontFamily: SANS, fontSize: 13.5 },
  aiBtn: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, borderRadius: 14, paddingVertical: 10 },
  dayBadge: { width: 36, height: 32, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  dayTitleInput: { flex: 1, fontFamily: SANS_BOLD, fontSize: 14, paddingVertical: 4 },
  typeChip: { borderWidth: 1, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4 },
  saveBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7, borderWidth: 1.5, borderRadius: 18, paddingVertical: 14, marginTop: 4 },
});
