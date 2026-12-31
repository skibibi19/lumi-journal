import React, { useEffect, useMemo, useRef, useState, type ComponentRef } from 'react';
import {
  ActivityIndicator,
  Keyboard,
  KeyboardAvoidingView,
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
import type {
  CoachMemory,
  ExerciseDef,
  WeeklyWorkoutPlan,
} from '../types';
import { askWorkoutCoachWithAI, getActiveAIProfile } from '../lib/aiService';
import { resolveWeeklyPlanPreview } from '../lib/planPreview';
import { playSound } from '../lib/soundEngine';
import { useLayout } from '../lib/layoutContext';
import { DISPLAY, MONO, SANS, SANS_BOLD } from '../theme';

interface CoachMsg {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  modelUsed?: string;
  suggestedPlan?: WeeklyWorkoutPlan;
  suggestedExerciseIds?: string[];
  appliedPlan?: boolean;
}

interface WorkoutCoachModalProps {
  visible: boolean;
  catalog: ExerciseDef[];
  workoutPlan: WeeklyWorkoutPlan;
  coachMemory?: CoachMemory;
  muscleSummary?: string;
  apiKey?: string;
  onClose: () => void;
  onApplyPlan: (plan: WeeklyWorkoutPlan) => void;
  onAddExerciseToToday?: (exerciseId: string) => void;
  onSaveMemoryFact?: (fact: string) => void;
}

const STARTER_PROMPTS = [
  'Lên lịch 4 buổi chạy (Long Run + Norwegian 4x4) + 4 buổi tạ',
  'Lên lịch 4 buổi tạ + 2 buổi bơi 1000m, thứ 5 nghỉ',
  'Nhóm cơ nào đang hồi tốt để tập hôm nay?',
  'Đau nhẹ vai thì thay bài đẩy ngực bằng bài nào?',
];

export const WorkoutCoachModal: React.FC<WorkoutCoachModalProps> = ({
  visible,
  catalog,
  workoutPlan,
  coachMemory,
  muscleSummary,
  apiKey,
  onClose,
  onApplyPlan,
  onAddExerciseToToday,
  onSaveMemoryFact,
}) => {
  const lp = useLayout();
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [keyboardOpen, setKeyboardOpen] = useState(false);
  const chatScrollRef = useRef<ComponentRef<typeof ScrollView>>(null);
  const [messages, setMessages] = useState<CoachMsg[]>([
    {
      id: 'welcome-coach',
      role: 'assistant',
      content:
        'Chào bạn! Mình là Trợ lý Huấn Luyện AI tích hợp ngay trong Nhật ký Tập Luyện. Mình có thể lên lịch tuần áp dụng 1 chạm, đổi bài theo độ mỏi cơ, và tự ghi nhớ thói quen tập của bạn qua từng tuần.',
    },
  ]);

  const scrollToLatest = (delay = 90) => {
    setTimeout(() => {
      chatScrollRef.current?.scrollToEnd({ animated: true });
    }, delay);
  };

  useEffect(() => {
    if (!visible) {
      setKeyboardOpen(false);
      return;
    }
    const showEvent = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const hideEvent = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';
    const showSub = Keyboard.addListener(showEvent, () => {
      setKeyboardOpen(true);
      scrollToLatest(110);
    });
    const hideSub = Keyboard.addListener(hideEvent, () => {
      setKeyboardOpen(false);
    });
    return () => {
      showSub.remove();
      hideSub.remove();
    };
  }, [visible]);

  useEffect(() => {
    if (visible) scrollToLatest(80);
  }, [messages.length, busy, visible]);

  const catMap = useMemo(
    () => new Map(catalog.map((c) => [c.id, c])),
    [catalog]
  );

  const sendQuestion = async (rawText: string) => {
    const q = rawText.trim();
    if (!q || busy) return;
    Haptics.selectionAsync();
    playSound('tap', lp.id);
    const userMsg: CoachMsg = {
      id: `u-${Date.now()}`,
      role: 'user',
      content: q,
    };
    const nextHist = [...messages, userMsg];
    setMessages(nextHist);
    setInput('');
    setBusy(true);
    try {
      const res = await askWorkoutCoachWithAI({
        question: q,
        history: nextHist.map((m) => ({ role: m.role, content: m.content })),
        catalog,
        workoutPlan,
        coachMemory,
        muscleSummary,
        apiKey,
      });
      if (res.learnedFact && onSaveMemoryFact) {
        onSaveMemoryFact(res.learnedFact);
      }
      setMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: 'assistant',
          content: res.reply,
          modelUsed: res.modelUsed,
          suggestedPlan: res.suggestedPlan,
          suggestedExerciseIds: res.suggestedExerciseIds,
        },
      ]);
      playSound('success', lp.id);
    } catch (err) {
      setMessages((prev) => [
        ...prev,
        {
          id: `err-${Date.now()}`,
          role: 'assistant',
          content:
            err instanceof Error
              ? err.message
              : 'Chưa kết nối được trợ lý AI lúc này — bạn thử lại sau nhé.',
        },
      ]);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      visible={visible}
      animationType="slide"
      presentationStyle="pageSheet"
      onRequestClose={onClose}
    >
      <View
        style={
          Platform.OS === 'web'
            ? { flex: 1, backgroundColor: '#121318', alignItems: 'center' }
            : { flex: 1 }
        }
      >
        <SafeAreaView
          style={[
            styles.root,
            { backgroundColor: lp.modalBg },
            Platform.OS === 'web' && { width: '100%', maxWidth: 430 },
          ]}
          edges={keyboardOpen ? ['top'] : ['top', 'bottom']}
        >
          <KeyboardAvoidingView
            style={{ flex: 1 }}
            behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
            keyboardVerticalOffset={Platform.OS === 'ios' ? 62 : 0}
          >
            {/* Header */}
            <View style={[styles.header, { borderBottomColor: lp.border }]}>
              <View style={{ flex: 1 }}>
                <Text style={[styles.eyebrow, { fontFamily: lp.monoFont, color: lp.accent }]}>
                  AI ENGINE v2 · {getActiveAIProfile().toUpperCase()} · SELF-LEARNING
                </Text>
                <Text style={[styles.title, { fontFamily: lp.cardTitleFont, color: lp.ink }]}>
                  Trợ lý Huấn Luyện & Lịch Tập
                </Text>
              </View>
              <Pressable
                onPress={onClose}
                style={[styles.closeBtn, { backgroundColor: lp.surfaceAlt, borderColor: lp.border }]}
              >
                <Ionicons name="close" size={19} color={lp.ink} />
              </Pressable>
            </View>

            {/* Learned Memory Strip */}
            {coachMemory && coachMemory.learnedFacts.length > 0 && (
              <View
                style={[
                  styles.memStrip,
                  { backgroundColor: lp.surfaceAlt, borderBottomColor: lp.border },
                ]}
              >
                <Ionicons name="sparkles" size={13} color={lp.accent3} />
                <Text
                  style={{ fontFamily: lp.monoFont, fontSize: 9.5, color: lp.muted, flex: 1 }}
                  numberOfLines={2}
                >
                  ĐÃ TỰ HỌC: {coachMemory.learnedFacts.slice(-3).join(' · ')}
                </Text>
              </View>
            )}

            {/* Quick Prompt Chips */}
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              style={{ maxHeight: 46, flexGrow: 0 }}
              contentContainerStyle={{ paddingHorizontal: 14, paddingVertical: 8, gap: 7 }}
            >
              {STARTER_PROMPTS.map((p) => (
                <Pressable
                  key={p}
                  onPress={() => sendQuestion(p)}
                  style={[
                    styles.starterChip,
                    { backgroundColor: lp.surfaceAlt, borderColor: lp.border },
                  ]}
                >
                  <Text style={{ fontFamily: SANS, fontSize: 11.5, color: lp.ink }} numberOfLines={1}>
                    {p}
                  </Text>
                </Pressable>
              ))}
            </ScrollView>

            {/* Chat Feed */}
            <ScrollView
              ref={chatScrollRef}
              style={{ flex: 1 }}
              contentContainerStyle={{ padding: 14, gap: 11, paddingBottom: 24 }}
              keyboardShouldPersistTaps="handled"
              keyboardDismissMode={Platform.OS === 'ios' ? 'interactive' : 'on-drag'}
              onContentSizeChange={() => scrollToLatest(40)}
            >
              {messages.map((m) => {
                const isUser = m.role === 'user';
                return (
                  <View
                    key={m.id}
                    style={[
                      styles.bubble,
                      isUser
                        ? {
                            alignSelf: 'flex-end',
                            backgroundColor: lp.accent,
                            borderColor: 'transparent',
                          }
                        : {
                            alignSelf: 'flex-start',
                            backgroundColor: lp.surfaceAlt,
                            borderColor: lp.border,
                          },
                    ]}
                  >
                    <Text
                      style={{
                        fontFamily: SANS,
                        fontSize: 13.5,
                        lineHeight: 19,
                        color: isUser ? lp.onAccent : lp.ink,
                      }}
                    >
                      {m.content}
                    </Text>

                    {!isUser && m.modelUsed ? (
                      <Text
                        style={{
                          fontFamily: lp.monoFont,
                          fontSize: 9,
                          color: lp.tertiary,
                          marginTop: 6,
                        }}
                      >
                        ✦ {m.modelUsed}
                      </Text>
                    ) : null}

                    {/* Structured T2-CN Preview + 1-Tap Apply Suggested Weekly Plan */}
                    {m.suggestedPlan && (
                      <View style={{ marginTop: 10, gap: 7 }}>
                        <View
                          style={{
                            borderWidth: 1,
                            borderColor: lp.border,
                            backgroundColor: lp.cardBg,
                            borderRadius: 12,
                            padding: 9,
                            gap: 6,
                          }}
                        >
                          <Text style={{ fontFamily: lp.monoFont, fontSize: 9.5, color: lp.accent3 }}>
                            XEM TRƯỚC LỊCH TUẦN (T2–CN)
                          </Text>
                          {resolveWeeklyPlanPreview(m.suggestedPlan, catalog).map((row) => (
                            <View
                              key={row.weekday}
                              style={{
                                flexDirection: 'row',
                                gap: 7,
                                alignItems: 'flex-start',
                                paddingTop: 4,
                                borderTopWidth: row.weekday === '1' ? 0 : StyleSheet.hairlineWidth,
                                borderTopColor: lp.border,
                              }}
                            >
                              <Text
                                style={{
                                  fontFamily: lp.monoFont,
                                  fontSize: 10,
                                  color: row.plan.type === 'rest' ? lp.tertiary : lp.accent,
                                  width: 24,
                                }}
                              >
                                {row.shortLabel}
                              </Text>
                              <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                                <Text
                                  style={{
                                    fontFamily: SANS_BOLD,
                                    fontSize: 12,
                                    color: row.plan.type === 'rest' ? lp.muted : lp.ink,
                                  }}
                                >
                                  {row.plan.label}
                                </Text>
                                {row.plan.type !== 'rest' && (
                                  <Text
                                    style={{
                                      fontFamily: SANS,
                                      fontSize: 11,
                                      color: lp.muted,
                                      lineHeight: 15,
                                    }}
                                  >
                                    {row.exercises.length > 0
                                      ? row.exercises.map((e) => e.canonicalName).join(' · ')
                                      : row.targetBadges.length > 0
                                        ? `🎯 ${row.targetBadges.join(' · ')}`
                                        : row.plan.targetNote || 'Xem & tùy chỉnh thêm trong Lịch tuần'}
                                  </Text>
                                )}
                              </View>
                            </View>
                          ))}
                        </View>

                        <Pressable
                          onPress={() => {
                            Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
                            playSound('success', lp.id);
                            onApplyPlan(m.suggestedPlan!);
                            setMessages((prev) =>
                              prev.map((x) => (x.id === m.id ? { ...x, appliedPlan: true } : x))
                            );
                          }}
                          style={[
                            styles.applyBtn,
                            {
                              marginTop: 0,
                              backgroundColor: m.appliedPlan ? '#16A34A' : lp.accent2,
                              borderRadius: lp.chipRadius,
                            },
                          ]}
                        >
                          <Ionicons
                            name={m.appliedPlan ? 'checkmark-circle' : 'calendar'}
                            size={15}
                            color={m.appliedPlan ? '#FFFFFF' : lp.onAccent2}
                          />
                          <Text
                            style={{
                              fontFamily: lp.monoFont,
                              fontSize: 10.5,
                              color: m.appliedPlan ? '#FFFFFF' : lp.onAccent2,
                            }}
                          >
                            {m.appliedPlan ? 'ĐÃ ÁP DỤNG VÀO LỊCH TUẦN ✓' : 'ÁP DỤNG NGAY VÀO LỊCH TUẦN'}
                          </Text>
                        </Pressable>
                      </View>
                    )}

                    {/* 1-Tap Insert Suggested Exercises into Today */}
                    {m.suggestedExerciseIds && m.suggestedExerciseIds.length > 0 && onAddExerciseToToday && (
                      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 8 }}>
                        {m.suggestedExerciseIds.map((id) => {
                          const def = catMap.get(id);
                          if (!def) return null;
                          return (
                            <Pressable
                              key={id}
                              onPress={() => {
                                Haptics.selectionAsync();
                                playSound('tap', lp.id);
                                onAddExerciseToToday(id);
                              }}
                              style={{
                                flexDirection: 'row',
                                alignItems: 'center',
                                gap: 4,
                                paddingHorizontal: 9,
                                paddingVertical: 5,
                                borderRadius: 999,
                                borderWidth: 1,
                                borderColor: lp.accent3,
                                backgroundColor: lp.cardBg,
                              }}
                            >
                              <Ionicons name="add" size={13} color={lp.accent3} />
                              <Text style={{ fontFamily: SANS_BOLD, fontSize: 11, color: lp.ink }}>
                                {def.canonicalName}
                              </Text>
                            </Pressable>
                          );
                        })}
                      </View>
                    )}
                  </View>
                );
              })}
              {busy && (
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingLeft: 4 }}>
                  <ActivityIndicator size="small" color={lp.accent} />
                  <Text style={{ fontFamily: lp.monoFont, fontSize: 10, color: lp.muted }}>
                    AI Engine v2 đang thiết kế giáo án & phân tích lịch tập...
                  </Text>
                </View>
              )}
            </ScrollView>

            {/* Input Bar */}
            <View
              style={[
                styles.inputBar,
                {
                  borderTopColor: lp.border,
                  backgroundColor: lp.modalBg,
                  paddingBottom: keyboardOpen ? 8 : 10,
                },
              ]}
            >
              <TextInput
                value={input}
                onChangeText={setInput}
                onFocus={() => scrollToLatest(120)}
                placeholder="Hỏi lịch tập, đổi bài, nâng mức tạ hoặc bơi..."
                placeholderTextColor={lp.tertiary}
                multiline
                blurOnSubmit={false}
                style={[
                  styles.input,
                  {
                    backgroundColor: lp.surfaceAlt,
                    borderColor: lp.border,
                    color: lp.ink,
                    borderRadius: lp.inputRadius,
                  },
                ]}
                onSubmitEditing={() => sendQuestion(input)}
                returnKeyType="send"
              />
              <Pressable
                onPress={() => sendQuestion(input)}
                disabled={busy || !input.trim()}
                style={[
                  styles.sendBtn,
                  {
                    backgroundColor: lp.accent,
                    opacity: busy || !input.trim() ? 0.45 : 1,
                  },
                ]}
              >
                <Ionicons name="send" size={16} color={lp.onAccent} />
              </Pressable>
            </View>
          </KeyboardAvoidingView>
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
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
    gap: 10,
  },
  eyebrow: { fontFamily: MONO, fontSize: 9, letterSpacing: 0.8 },
  title: { fontFamily: DISPLAY, fontSize: 18 },
  closeBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  memStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderBottomWidth: 1,
  },
  starterChip: {
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: 1,
    justifyContent: 'center',
  },
  bubble: {
    maxWidth: '88%',
    paddingHorizontal: 13,
    paddingVertical: 10,
    borderRadius: 16,
    borderWidth: 1,
  },
  applyBtn: {
    marginTop: 9,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 9,
    paddingHorizontal: 12,
  },
  inputBar: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 8,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderTopWidth: 1,
  },
  input: {
    flex: 1,
    minWidth: 0,
    minHeight: 40,
    maxHeight: 104,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 9,
    fontFamily: SANS,
    fontSize: 13.5,
  },
  sendBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
