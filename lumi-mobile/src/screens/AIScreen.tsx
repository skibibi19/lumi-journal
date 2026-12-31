import React, { useEffect, useRef, useState, type ComponentRef } from 'react';
import {
  ActivityIndicator,
  Alert,
  Keyboard,
  KeyboardAvoidingView,
  Linking,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import * as Haptics from 'expo-haptics';
import { Ionicons } from '@expo/vector-icons';
import type { ChatMessage, DiaryEntry, LogEntry, UserSettings } from '../types';
import { askLumiAI } from '../lib/aiService';
import { COLORS, DISPLAY, MONO, useTheme } from '../theme';
import { RichText } from '../components/RichText';
import { FadeSlideIn, animateLayout } from '../components/AppleMotion';
import { SlidingSegmented } from '../components/SlidingSegmented';
import { BreathingOrb } from '../components/ArtElements';
import { useLayout } from '../lib/layoutContext';
import { LayoutCard, LayoutScreenHeader } from '../components/LayoutPrimitives';

interface AIScreenProps {
  chats: ChatMessage[];
  entries: LogEntry[];
  diaries: DiaryEntry[];
  settings: UserSettings;
  todayKey: string;
  onAddMessage: (msg: ChatMessage) => void;
  onClearChats: () => void;
  onGoToSettings: () => void;
}

const SUGGESTIONS = [
  'Hôm nay còn bao nhiêu calo, tối nên ăn gì?',
  'Tóm tắt nhanh nhật ký hôm nay',
  'Gợi ý 3 bữa sáng giàu đạm dễ làm',
  'Nguyên tắc ăn uống giữ tỉnh táo cả ngày',
];

export const AIScreen: React.FC<AIScreenProps> = ({
  chats,
  entries,
  diaries,
  settings,
  todayKey,
  onAddMessage,
  onClearChats,
  onGoToSettings,
}) => {
  const { theme } = useTheme();
  const lp = useLayout();
  const tc = theme.colors;
  const [input, setInput] = useState('');
  const [mode, setMode] = useState<'standard' | 'thinking' | 'research'>('thinking');
  const [includeContext, setIncludeContext] = useState(true);
  const [loading, setLoading] = useState(false);
  const [keyboardOpen, setKeyboardOpen] = useState(false);
  const scrollRef = useRef<ComponentRef<typeof ScrollView>>(null);

  useEffect(() => {
    const showEv = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const hideEv = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';
    const s1 = Keyboard.addListener(showEv, () => {
      setKeyboardOpen(true);
      setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 100);
    });
    const s2 = Keyboard.addListener(hideEv, () => setKeyboardOpen(false));
    return () => {
      s1.remove();
      s2.remove();
    };
  }, []);

  const hasLiveKey = Boolean(settings.geminiApiKey?.trim());

  const sendPrompt = async (text: string) => {
    const clean = text.trim();
    if (!clean || loading) return;

    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    onAddMessage({
      id: `u-${Date.now()}`,
      role: 'user',
      content: clean,
      mode,
      createdAt: new Date().toISOString(),
    });
    setInput('');
    setLoading(true);
    setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 80);

    try {
      const res = await askLumiAI({
        prompt: clean,
        mode,
        includeContext,
        entries,
        diaries,
        settings,
        todayKey,
      });
      onAddMessage({
        id: `a-${Date.now()}`,
        role: 'assistant',
        content: res.text,
        mode,
        modelUsed: res.modelUsed,
        sources: res.sources,
        createdAt: new Date().toISOString(),
      });
    } catch (err) {
      onAddMessage({
        id: `err-${Date.now()}`,
        role: 'assistant',
        content:
          err instanceof Error
            ? `Có chút trục trặc: ${err.message}`
            : 'Không kết nối được AI lúc này.',
        createdAt: new Date().toISOString(),
      });
    } finally {
      setLoading(false);
      setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 120);
    }
  };

  return (
    <KeyboardAvoidingView
      style={styles.root}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      keyboardVerticalOffset={Platform.OS === 'ios' ? 76 : 0}
    >
      <View style={[styles.inner, keyboardOpen && { paddingBottom: 10 }]}>
        {/* Architecture-aware Header */}
        <LayoutScreenHeader
          eyebrow={lp.id === 'kinfolk' ? 'Trợ lý cá nhân' : 'ORACLE // TERMINAL v2'}
          title={lp.id === 'kinfolk' ? 'Trò chuyện' : 'VAULT AI'}
          accentColor={lp.accent3}
          onOuterCanvas
          right={
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 7 }}>
              <Pressable
                onPress={onGoToSettings}
                style={[
                  styles.statusBadge,
                  {
                    backgroundColor: hasLiveKey ? lp.accent2 : lp.id === 'metro' ? 'rgba(0,0,0,0.28)' : lp.surfaceAlt,
                    borderColor: lp.border,
                    borderRadius: lp.chipRadius,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.statusText,
                    { fontFamily: lp.monoFont, color: hasLiveKey ? lp.onAccent2 : lp.id === 'metro' ? '#FFFFFF' : lp.ink },
                  ]}
                >
                  {hasLiveKey ? '● LINKED' : '○ KEY'}
                </Text>
              </Pressable>
              <Pressable
                onPress={() => {
                  Alert.alert('Làm mới trò chuyện?', 'Lịch sử chat hiện tại sẽ được xóa.', [
                    { text: 'Hủy', style: 'cancel' },
                    { text: 'Xóa', style: 'destructive', onPress: onClearChats },
                  ]);
                }}
                style={[styles.clearBtn, { backgroundColor: lp.id === 'metro' ? 'rgba(0,0,0,0.28)' : lp.cardBg, borderColor: lp.border, borderRadius: 999 }]}
              >
                <Ionicons name="trash-outline" size={16} color={lp.id === 'metro' ? '#FFFFFF' : lp.muted} />
              </Pressable>
            </View>
          }
        />

        {/* Mode selector + context switch */}
        <View style={styles.controlsRow}>
          <SlidingSegmented
            options={[
              { key: 'standard', label: 'Nhanh', icon: 'sparkles-outline' },
              { key: 'thinking', label: 'Tư duy', icon: 'bulb-outline' },
              { key: 'research', label: 'Web', icon: 'globe-outline' },
            ]}
            value={mode}
            onChange={(next) => {
              animateLayout();
              setMode(next);
            }}
            trackBg={lp.cardBg}
            trackBorder={lp.border}
            pillBg={lp.accent2}
            activeColor={lp.onAccent2}
            inactiveColor={lp.muted}
            fontFamily={lp.monoFont}
            fontSize={10.5}
            height={36}
            radius={lp.chipRadius}
            style={{ flex: 1 }}
          />

          <View style={styles.ctxSwitch}>
            <Text style={[styles.ctxLabel, { fontFamily: lp.monoFont, color: lp.canvasMuted }]}>Dữ liệu</Text>
            <Switch
              value={includeContext}
              onValueChange={setIncludeContext}
              trackColor={{ false: lp.surfaceAlt, true: lp.accent }}
              style={{ transform: [{ scale: 0.78 }] }}
            />
          </View>
        </View>

        {/* Chat Stream */}
        <ScrollView
          ref={scrollRef}
          style={[
            styles.chatBox,
            {
              backgroundColor: lp.isPaperRoll ? '#FAFBF8' : lp.cardBg,
              borderColor: lp.border,
              borderRadius: lp.cardRadius,
              borderWidth: 1,
            },
          ]}
          contentContainerStyle={styles.chatContent}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >
          {chats.map((msg) => {
            const isUser = msg.role === 'user';
            return (
              <FadeSlideIn
                key={msg.id}
                offsetY={8}
                style={[styles.bubbleRow, { justifyContent: isUser ? 'flex-end' : 'flex-start' }]}
              >
                <View
                  style={[
                    styles.bubble,
                    {
                      borderColor: isUser ? 'transparent' : lp.border,
                      borderRadius: lp.innerRadius + 2,
                      borderWidth: 1,
                    },
                    isUser
                      ? { backgroundColor: lp.accent }
                      : { backgroundColor: lp.surfaceAlt },
                  ]}
                >
                  {isUser ? (
                    <Text style={[styles.userText, { fontFamily: lp.bodyFont, color: lp.onAccent }]}>{msg.content}</Text>
                  ) : (
                    <>
                      <RichText text={msg.content} color={lp.ink} />
                      {msg.modelUsed ? (
                        <Text style={{ fontFamily: lp.monoFont, fontSize: 9, color: lp.tertiary, marginTop: 6 }}>
                          ✦ {msg.modelUsed}
                        </Text>
                      ) : null}
                    </>
                  )}

                  {msg.sources && msg.sources.length > 0 && (
                    <View style={[styles.sourcesWrap, { borderTopColor: lp.border }]}>
                      <Text style={[styles.sourcesLabel, { fontFamily: lp.monoFont, color: lp.muted }]}>NGUỒN THAM KHẢO</Text>
                      <View style={styles.sourcesList}>
                        {msg.sources.slice(0, 4).map((s, idx) => (
                          <Pressable
                            key={idx}
                            onPress={() => Linking.openURL(s.uri)}
                            style={[styles.sourceChip, { backgroundColor: lp.cardBg, borderColor: lp.border, borderRadius: lp.chipRadius }]}
                          >
                            <Text style={[styles.sourceText, { fontFamily: lp.monoFont, color: lp.accent3 }]} numberOfLines={1}>
                              {s.title}
                            </Text>
                            <Ionicons name="open-outline" size={11} color={lp.accent3} />
                          </Pressable>
                        ))}
                      </View>
                    </View>
                  )}
                </View>
              </FadeSlideIn>
            );
          })}

          {loading && (
            <View style={[styles.bubbleRow, { justifyContent: 'flex-start' }]}>
              <View style={[styles.bubble, { backgroundColor: lp.accent2, borderColor: 'transparent', borderRadius: lp.innerRadius + 2, flexDirection: 'row', alignItems: 'center', gap: 8 }]}>
                <ActivityIndicator size="small" color={lp.onAccent2} />
                <Text style={[styles.loadingText, { fontFamily: lp.monoFont, color: lp.onAccent2 }]}>
                  {mode === 'research'
                    ? 'Đang tìm kiếm thông tin...'
                    : mode === 'thinking'
                      ? 'Đang suy nghĩ...'
                      : 'Đang trả lời...'}
                </Text>
              </View>
            </View>
          )}
        </ScrollView>

        {/* Suggestions */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.sugContent}
          style={{ flexGrow: 0 }}
        >
          {SUGGESTIONS.map((s) => (
            <Pressable
              key={s}
              onPress={() => sendPrompt(s)}
              style={[styles.sugPill, { backgroundColor: lp.isPaperRoll ? '#FAFBF8' : lp.cardBg, borderColor: lp.border, borderRadius: lp.chipRadius }]}
            >
              <Text style={[styles.sugText, { fontFamily: lp.boldFont, color: lp.ink }]}>{s}</Text>
            </Pressable>
          ))}
        </ScrollView>

        {/* Composer */}
        <View style={[styles.composer, { backgroundColor: lp.oledBg, borderColor: lp.border, borderRadius: lp.chipRadius }]}>
          <TextInput
            value={input}
            onChangeText={setInput}
            onFocus={() => setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 120)}
            placeholder="> Hỏi Vault bất cứ điều gì..."
            placeholderTextColor="#8E8C84"
            style={[styles.composerInput, { fontFamily: lp.bodyFont, minWidth: 0 }]}
            returnKeyType="send"
            onSubmitEditing={() => sendPrompt(input)}
          />
          <Pressable
            onPress={() => sendPrompt(input)}
            disabled={!input.trim() || loading}
            style={[
              styles.sendBtn,
              { backgroundColor: lp.accent2, borderRadius: 999 },
              (!input.trim() || loading) && { opacity: 0.4 },
            ]}
          >
            <Ionicons name="arrow-up" size={20} color={lp.onAccent2} />
          </Pressable>
        </View>
      </View>
    </KeyboardAvoidingView>
  );
};

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: 'transparent' },
  inner: {
    flex: 1,
    paddingHorizontal: 14,
    paddingTop: 12,
    paddingBottom: 104,
    gap: 10,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingBottom: 6,
    borderBottomWidth: 1.5,
    borderBottomColor: COLORS.ink,
  },
  sub: { fontFamily: MONO, fontSize: 9.5, fontWeight: '700', letterSpacing: 1, color: COLORS.inkSecondary },
  title: { fontFamily: DISPLAY, fontSize: 26, letterSpacing: -0.5, color: COLORS.ink, lineHeight: 30 },
  statusBadge: {
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: 2,
    borderWidth: 1.5,
    borderColor: COLORS.ink,
  },
  statusText: { fontFamily: MONO, fontSize: 10, fontWeight: '700', letterSpacing: 0.6 },
  clearBtn: {
    width: 32,
    height: 32,
    borderRadius: 2,
    backgroundColor: COLORS.surface,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
    borderColor: COLORS.ink,
  },
  controlsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  modeBar: {
    flexDirection: 'row',
    backgroundColor: COLORS.surface,
    borderRadius: 2,
    padding: 2,
    gap: 2,
    borderWidth: 1.5,
    borderColor: COLORS.ink,
  },
  modePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 1,
  },
  modePillActive: { backgroundColor: COLORS.volt },
  modeText: { fontFamily: MONO, fontSize: 10.5, fontWeight: '700', color: COLORS.inkSecondary },
  modeTextActive: { color: COLORS.ink },
  ctxSwitch: { flexDirection: 'row', alignItems: 'center', gap: 2 },
  ctxLabel: { fontFamily: MONO, fontSize: 10, fontWeight: '700', color: COLORS.inkSecondary },
  chatBox: {
    flex: 1,
    backgroundColor: COLORS.surface,
    borderRadius: 3,
    borderWidth: 1.5,
    borderColor: COLORS.ink,
  },
  chatContent: { padding: 12, gap: 10 },
  bubbleRow: { flexDirection: 'row' },
  bubble: { maxWidth: '88%', borderRadius: 3, paddingHorizontal: 12, paddingVertical: 10, borderWidth: 1.5, borderColor: COLORS.ink },
  userBubble: { backgroundColor: COLORS.cobalt },
  aiBubble: { backgroundColor: COLORS.bg },
  userText: { color: '#FFFFFF', fontSize: 14.5, lineHeight: 20, fontWeight: '500' },
  loadingRow: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: COLORS.volt },
  loadingText: { fontFamily: MONO, fontSize: 11.5, fontWeight: '700', color: COLORS.ink },
  sourcesWrap: {
    marginTop: 8,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: COLORS.lineSoft,
    gap: 5,
  },
  sourcesLabel: { fontFamily: MONO, fontSize: 9.5, fontWeight: '700', color: COLORS.inkSecondary, letterSpacing: 0.6 },
  sourcesList: { flexDirection: 'row', flexWrap: 'wrap', gap: 5 },
  sourceChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.ink,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 2,
    maxWidth: 185,
  },
  sourceText: { fontFamily: MONO, fontSize: 10, fontWeight: '700', color: COLORS.cobalt },
  sugContent: { gap: 7, paddingVertical: 2 },
  sugPill: {
    backgroundColor: COLORS.surface,
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: 2,
    borderWidth: 1,
    borderColor: COLORS.ink,
  },
  sugText: { fontFamily: MONO, fontSize: 10.5, fontWeight: '700', color: COLORS.ink },
  composer: {
    backgroundColor: COLORS.darkPlate,
    borderRadius: 3,
    paddingLeft: 13,
    paddingRight: 5,
    paddingVertical: 5,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderWidth: 1.5,
    borderColor: COLORS.ink,
  },
  composerInput: { flex: 1, fontFamily: MONO, fontSize: 13.5, color: '#ECEBE4', paddingVertical: 7 },
  sendBtn: {
    width: 38,
    height: 36,
    borderRadius: 2,
    backgroundColor: COLORS.volt,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
