import React, { useEffect, useMemo, useRef, useState, type ComponentRef } from 'react';
import {
  ActivityIndicator,
  Alert,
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
import * as ImagePicker from 'expo-image-picker';
import * as Haptics from 'expo-haptics';
import { Ionicons } from '@expo/vector-icons';
import {
  MUSCLE_META,
  WEEKDAY_ORDER,
  type CoachMemory,
  type ExerciseDef,
  type WeekdayKey,
  type WeeklyWorkoutPlan,
} from '../types';
import {
  analyzeWorkoutVideoClipWithAI,
  askWorkoutCoachWithAI,
  getActiveAIProfile,
} from '../lib/aiService';
import {
  deleteGeminiFileSilently,
  uploadVideoToGeminiFiles,
} from '../lib/geminiFilesUpload';
import { resolveWeeklyPlanPreview } from '../lib/planPreview';
import {
  detectVideoMimeType,
  parseVideoClipUrl,
  type VideoClipAnalysisResult,
  type VideoClipDetailMode,
  type VideoClipMode,
} from '../lib/videoClipHelpers';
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
  videoAnalysis?: VideoClipAnalysisResult;
  clipAddedToCatalog?: boolean;
  clipAppliedDay?: WeekdayKey;
  clipSavedMemory?: boolean;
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
  onAddExercisesToCatalog?: (defs: ExerciseDef[]) => void;
  onApplyExercisesToDay?: (
    weekday: WeekdayKey,
    exerciseIds: string[],
    mode: 'append' | 'replace',
    noteAppend?: string
  ) => void;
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
  onAddExercisesToCatalog,
  onApplyExercisesToDay,
  onSaveMemoryFact,
}) => {
  const lp = useLayout();
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [busyStage, setBusyStage] = useState('');
  const [busyPct, setBusyPct] = useState<number | undefined>(undefined);
  const [keyboardOpen, setKeyboardOpen] = useState(false);

  // AI Video Clip Coach & Form Check tray state
  const [clipTrayOpen, setClipTrayOpen] = useState(false);
  const [clipMode, setClipMode] = useState<VideoClipMode>('learn_clip');
  const [clipDetail, setClipDetail] = useState<VideoClipDetailMode>('fast');
  const [clipUrl, setClipUrl] = useState('');
  const [clipHint, setClipHint] = useState('');
  const [clipTargetDayMap, setClipTargetDayMap] = useState<Record<string, WeekdayKey>>({});

  const chatScrollRef = useRef<ComponentRef<typeof ScrollView>>(null);
  const [messages, setMessages] = useState<CoachMsg[]>([
    {
      id: 'welcome-coach',
      role: 'assistant',
      content:
        'Chào bạn! Mình là Trợ lý Huấn Luyện AI (Engine v3). Ngoài lên lịch tuần 1 chạm & đổi bài theo độ mỏi cơ, giờ bạn có thể bấm nút 🎬 CLIP để nạp video TikTok/Reels/Shorts (hoặc clip tự quay chấm form) cho mình học, phản biện và ghép thẳng vào kho bài + lịch tuần!',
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
    setBusyStage('AI Engine v3 đang thiết kế giáo án & phân tích lịch tập...');
    setBusyPct(undefined);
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
      setBusyStage('');
      setBusyPct(undefined);
    }
  };

  const handleAnalyzeYouTubeUrl = async () => {
    if (busy) return;
    const parsed = parseVideoClipUrl(clipUrl);
    if (parsed.kind !== 'youtube') {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
      setClipHint(parsed.message);
      return;
    }

    Haptics.selectionAsync();
    playSound('tap', lp.id);
    setClipHint('');
    const userNote = input.trim();
    const userMsg: CoachMsg = {
      id: `u-yt-${Date.now()}`,
      role: 'user',
      content: `${clipMode === 'form_check' ? '🎯 Chấm Form YouTube' : '🎬 Phân tích YouTube Clip'}: ${parsed.normalizedUrl}${userNote ? `\n"${userNote}"` : ''}`,
    };
    setMessages((prev) => [...prev, userMsg]);
    setClipUrl('');
    setInput('');
    setClipTrayOpen(false);
    setBusy(true);
    setBusyStage('2/3 AI Engine v3 đang xem video YouTube & nghe lời giảng...');
    setBusyPct(65);

    try {
      const analysis = await analyzeWorkoutVideoClipWithAI({
        source: { kind: 'youtube_url', url: parsed.normalizedUrl, label: `YouTube (${parsed.videoId})` },
        mode: clipMode,
        detailMode: clipDetail,
        userNote: userNote || undefined,
        catalog,
        workoutPlan,
        coachMemory,
        muscleSummary,
        apiKey,
      });
      const msgId = `a-vid-${Date.now()}`;
      setMessages((prev) => [
        ...prev,
        {
          id: msgId,
          role: 'assistant',
          content: analysis.summary,
          modelUsed: analysis.modelUsed,
          videoAnalysis: analysis,
        },
      ]);
      if (analysis.recommendedWeekday) {
        setClipTargetDayMap((prev) => ({ ...prev, [msgId]: analysis.recommendedWeekday! }));
      }
      playSound('success', lp.id);
    } catch (err) {
      setMessages((prev) => [
        ...prev,
        {
          id: `err-yt-${Date.now()}`,
          role: 'assistant',
          content:
            err instanceof Error
              ? err.message
              : 'Chưa đọc được link YouTube này — bạn thử tải clip về máy rồi chọn từ Ảnh iPhone nhé.',
        },
      ]);
    } finally {
      setBusy(false);
      setBusyStage('');
      setBusyPct(undefined);
    }
  };

  const handlePickLocalVideoClip = async () => {
    if (busy) return;
    Haptics.selectionAsync();
    setClipHint('');

    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      Alert.alert(
        'Cần quyền Thư viện Ảnh',
        'Hãy cho phép Vault truy cập Thư viện Ảnh để chọn video TikTok / Reels / clip tự quay.'
      );
      return;
    }

    const picked = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['videos'],
      allowsEditing: false,
      quality: 0.7,
      videoMaxDuration: 120,
      videoExportPreset: ImagePicker.VideoExportPreset.H264_960x540,
    });

    if (picked.canceled || !picked.assets?.[0]?.uri) return;

    const asset = picked.assets[0];
    const mimeType = detectVideoMimeType(asset.uri, asset.mimeType);
    const durLabel =
      typeof asset.duration === 'number' && asset.duration > 0
        ? ` (${Math.round(asset.duration / (asset.duration > 600 ? 1000 : 1))}s)`
        : '';
    const userNote = input.trim();

    playSound('tap', lp.id);
    setMessages((prev) => [
      ...prev,
      {
        id: `u-vid-${Date.now()}`,
        role: 'user',
        content: `${clipMode === 'form_check' ? '🎯 Chấm Form Clip Tự Quay' : '🎬 Phân tích Clip từ Photos'}${durLabel}${userNote ? `\n"${userNote}"` : ''}`,
      },
    ]);
    setInput('');
    setClipTrayOpen(false);
    setBusy(true);
    setBusyStage('1/3 Đang chuẩn bị tải video lên Gemini Files API...');
    setBusyPct(10);

    let uploadedFileName: string | undefined;
    try {
      let source:
        | { kind: 'uploaded_file'; fileUri: string; mimeType: string; label?: string }
        | { kind: 'youtube_url'; url: string; label?: string };

      if (apiKey?.trim()) {
        const uploaded = await uploadVideoToGeminiFiles({
          apiKey,
          fileUri: asset.uri,
          mimeType,
          displayName: `vault-${clipMode}-${Date.now()}`,
          onProgress: (stage, pct) => {
            setBusyStage(stage);
            setBusyPct(pct);
          },
        });
        uploadedFileName = uploaded.fileName;
        source = {
          kind: 'uploaded_file',
          fileUri: uploaded.fileUri,
          mimeType: uploaded.mimeType,
          label: asset.fileName || 'Video clip',
        };
      } else {
        source = {
          kind: 'uploaded_file',
          fileUri: asset.uri,
          mimeType,
          label: asset.fileName || 'Demo clip',
        };
      }

      setBusyStage('3/3 AI Coach đang kiểm định khoa học & đối chiếu lịch tập của bạn...');
      setBusyPct(92);

      const analysis = await analyzeWorkoutVideoClipWithAI({
        source,
        mode: clipMode,
        detailMode: clipDetail,
        userNote: userNote || undefined,
        catalog,
        workoutPlan,
        coachMemory,
        muscleSummary,
        apiKey,
      });

      const msgId = `a-vid-${Date.now()}`;
      setMessages((prev) => [
        ...prev,
        {
          id: msgId,
          role: 'assistant',
          content: analysis.summary,
          modelUsed: analysis.modelUsed,
          videoAnalysis: analysis,
        },
      ]);
      if (analysis.recommendedWeekday) {
        setClipTargetDayMap((prev) => ({ ...prev, [msgId]: analysis.recommendedWeekday! }));
      }
      playSound('success', lp.id);
    } catch (err) {
      setMessages((prev) => [
        ...prev,
        {
          id: `err-vid-${Date.now()}`,
          role: 'assistant',
          content:
            err instanceof Error
              ? err.message
              : 'Chưa phân tích được clip này — thử cắt clip ngắn dưới 60 giây rồi gửi lại nhé.',
        },
      ]);
    } finally {
      if (apiKey?.trim() && uploadedFileName) {
        deleteGeminiFileSilently(apiKey, uploadedFileName);
      }
      setBusy(false);
      setBusyStage('');
      setBusyPct(undefined);
    }
  };

  const handleImportClipToCatalog = (msg: CoachMsg) => {
    const analysis = msg.videoAnalysis;
    if (!analysis || !onAddExercisesToCatalog) return;
    const newDefs = analysis.extractedExercises
      .filter((e) => !e.alreadyInCatalog)
      .map((e) => e.newExerciseDef);
    if (newDefs.length > 0) {
      onAddExercisesToCatalog(newDefs);
    }
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    playSound('success', lp.id);
    setMessages((prev) =>
      prev.map((x) => (x.id === msg.id ? { ...x, clipAddedToCatalog: true } : x))
    );
  };

  const handleApplyClipToWeekday = (msg: CoachMsg, weekday: WeekdayKey) => {
    const analysis = msg.videoAnalysis;
    if (!analysis || !onApplyExercisesToDay) return;

    const newDefs = analysis.extractedExercises
      .filter((e) => !e.alreadyInCatalog)
      .map((e) => e.newExerciseDef);
    if (newDefs.length > 0 && onAddExercisesToCatalog) {
      onAddExercisesToCatalog(newDefs);
    }

    const ids = analysis.extractedExercises.map(
      (e) => e.matchedExerciseId ?? e.newExerciseDef.id
    );
    const cueSummary = analysis.extractedExercises
      .map((e) => [e.canonicalName, e.setsRepsHint].filter(Boolean).join(' '))
      .slice(0, 3)
      .join(' · ');

    onApplyExercisesToDay(
      weekday,
      ids,
      analysis.recommendedAction ?? 'append',
      cueSummary ? `Từ Clip: ${cueSummary}` : undefined
    );

    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    playSound('success', lp.id);
    setMessages((prev) =>
      prev.map((x) =>
        x.id === msg.id
          ? { ...x, clipAddedToCatalog: true, clipAppliedDay: weekday }
          : x
      )
    );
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
                  AI ENGINE v3 · {getActiveAIProfile().toUpperCase()} · VIDEO COACH
                </Text>
                <Text style={[styles.title, { fontFamily: lp.cardTitleFont, color: lp.ink }]}>
                  Trợ lý Huấn Luyện & Lịch Tập
                </Text>
              </View>
              <Pressable
                onPress={() => {
                  Haptics.selectionAsync();
                  playSound('switch', lp.id);
                  setClipTrayOpen((v) => !v);
                  setClipHint('');
                }}
                style={[
                  styles.clipHeaderBtn,
                  {
                    backgroundColor: clipTrayOpen ? lp.accent : lp.accent2,
                    borderRadius: lp.chipRadius,
                  },
                ]}
              >
                <Ionicons
                  name="videocam"
                  size={14}
                  color={clipTrayOpen ? lp.onAccent : lp.onAccent2}
                />
                <Text
                  style={{
                    fontFamily: lp.monoFont,
                    fontSize: 9.5,
                    color: clipTrayOpen ? lp.onAccent : lp.onAccent2,
                  }}
                >
                  {clipTrayOpen ? 'ĐÓNG CLIP' : 'IMPORT CLIP'}
                </Text>
              </Pressable>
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

            {/* Collapsible Video Clip Import & Form Check Studio Tray */}
            {clipTrayOpen && (
              <View
                style={[
                  styles.clipTray,
                  { backgroundColor: lp.surfaceAlt, borderBottomColor: lp.border },
                ]}
              >
                {/* Mode Toggle: Learn Clip vs Form Check */}
                <View style={{ flexDirection: 'row', gap: 6 }}>
                  <Pressable
                    onPress={() => {
                      Haptics.selectionAsync();
                      setClipMode('learn_clip');
                    }}
                    style={[
                      styles.modeChip,
                      {
                        flex: 1,
                        backgroundColor: clipMode === 'learn_clip' ? lp.accent : lp.cardBg,
                        borderColor: clipMode === 'learn_clip' ? 'transparent' : lp.border,
                      },
                    ]}
                  >
                    <Text
                      style={{
                        fontFamily: lp.monoFont,
                        fontSize: 9.5,
                        color: clipMode === 'learn_clip' ? lp.onAccent : lp.ink,
                      }}
                    >
                      📚 HỌC & PHẢN BIỆN CLIP
                    </Text>
                  </Pressable>
                  <Pressable
                    onPress={() => {
                      Haptics.selectionAsync();
                      setClipMode('form_check');
                    }}
                    style={[
                      styles.modeChip,
                      {
                        flex: 1,
                        backgroundColor: clipMode === 'form_check' ? lp.accent3 : lp.cardBg,
                        borderColor: clipMode === 'form_check' ? 'transparent' : lp.border,
                      },
                    ]}
                  >
                    <Text
                      style={{
                        fontFamily: lp.monoFont,
                        fontSize: 9.5,
                        color: clipMode === 'form_check' ? '#FFFFFF' : lp.ink,
                      }}
                    >
                      🎯 CHẤM FORM TỰ QUAY
                    </Text>
                  </Pressable>
                </View>

                {/* Primary Button: Pick Video from iPhone Photos (TikTok / Reels / Self-Recorded) */}
                <Pressable
                  onPress={handlePickLocalVideoClip}
                  disabled={busy}
                  style={[
                    styles.pickVideoBtn,
                    {
                      backgroundColor: lp.accent2,
                      borderRadius: lp.chipRadius,
                      opacity: busy ? 0.55 : 1,
                    },
                  ]}
                >
                  <Ionicons name="film-outline" size={16} color={lp.onAccent2} />
                  <Text style={{ fontFamily: lp.monoFont, fontSize: 10.5, color: lp.onAccent2 }}>
                    {clipMode === 'form_check'
                      ? 'CHỌN VIDEO TỰ QUAY TỪ PHOTOS (540P)'
                      : 'CHỌN CLIP TIKTOK / REELS TỪ PHOTOS'}
                  </Text>
                </Pressable>

                {/* Secondary Row: Direct YouTube / YouTube Shorts URL */}
                <View style={{ flexDirection: 'row', gap: 6, alignItems: 'center' }}>
                  <TextInput
                    value={clipUrl}
                    onChangeText={(t) => {
                      setClipUrl(t);
                      if (clipHint) setClipHint('');
                    }}
                    placeholder="Hoặc dán link YouTube Shorts (0 MB upload)..."
                    placeholderTextColor={lp.tertiary}
                    autoCapitalize="none"
                    autoCorrect={false}
                    style={[
                      styles.urlInput,
                      {
                        backgroundColor: lp.cardBg,
                        borderColor: lp.border,
                        color: lp.ink,
                      },
                    ]}
                  />
                  <Pressable
                    onPress={handleAnalyzeYouTubeUrl}
                    disabled={busy || !clipUrl.trim()}
                    style={[
                      styles.urlGoBtn,
                      {
                        backgroundColor: lp.accent3,
                        opacity: busy || !clipUrl.trim() ? 0.45 : 1,
                      },
                    ]}
                  >
                    <Text style={{ fontFamily: lp.monoFont, fontSize: 10, color: '#FFFFFF' }}>
                      SOI CLIP
                    </Text>
                  </Pressable>
                </View>

                {/* Resolution & Speed Toggle */}
                <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 6 }}>
                  <Text style={{ fontFamily: SANS, fontSize: 11, color: lp.muted, flex: 1 }}>
                    Độ nét phân tích:
                  </Text>
                  <View style={{ flexDirection: 'row', gap: 5 }}>
                    <Pressable
                      onPress={() => setClipDetail('fast')}
                      style={[
                        styles.resPill,
                        {
                          backgroundColor: clipDetail === 'fast' ? lp.oledBg : lp.cardBg,
                          borderColor: lp.border,
                        },
                      ]}
                    >
                      <Text
                        style={{
                          fontFamily: lp.monoFont,
                          fontSize: 9,
                          color: clipDetail === 'fast' ? '#FFFFFF' : lp.muted,
                        }}
                      >
                        ⚡ NHANH (LOW)
                      </Text>
                    </Pressable>
                    <Pressable
                      onPress={() => setClipDetail('detailed')}
                      style={[
                        styles.resPill,
                        {
                          backgroundColor: clipDetail === 'detailed' ? lp.oledBg : lp.cardBg,
                          borderColor: lp.border,
                        },
                      ]}
                    >
                      <Text
                        style={{
                          fontFamily: lp.monoFont,
                          fontSize: 9,
                          color: clipDetail === 'detailed' ? '#FFFFFF' : lp.muted,
                        }}
                      >
                        🔍 CHI TIẾT (MED)
                      </Text>
                    </Pressable>
                  </View>
                </View>

                {clipHint ? (
                  <Text
                    style={{
                      fontFamily: SANS,
                      fontSize: 11.5,
                      color: '#DC2626',
                      lineHeight: 16,
                    }}
                  >
                    {clipHint}
                  </Text>
                ) : null}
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
                const va = m.videoAnalysis;
                const chosenDay: WeekdayKey =
                  clipTargetDayMap[m.id] ?? va?.recommendedWeekday ?? '1';
                const chosenDayShort =
                  WEEKDAY_ORDER.find((w) => w.key === chosenDay)?.short ?? 'T2';
                const newCount = va
                  ? va.extractedExercises.filter((e) => !e.alreadyInCatalog).length
                  : 0;

                return (
                  <View
                    key={m.id}
                    style={[
                      styles.bubble,
                      va ? { maxWidth: '96%' } : undefined,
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
                    {/* Rich Video Clip Analysis Report Card */}
                    {va ? (
                      <View style={{ gap: 9 }}>
                        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                          <View
                            style={{
                              paddingHorizontal: 8,
                              paddingVertical: 3,
                              borderRadius: 999,
                              backgroundColor:
                                va.verdictScore >= 8
                                  ? '#16A34A'
                                  : va.verdictScore >= 6
                                    ? '#D97706'
                                    : '#DC2626',
                            }}
                          >
                            <Text style={{ fontFamily: lp.monoFont, fontSize: 9.5, color: '#FFFFFF' }}>
                              {va.verdictScore}/10 · {va.verdictBadge}
                            </Text>
                          </View>
                          <Text style={{ fontFamily: lp.monoFont, fontSize: 9, color: lp.accent3 }}>
                            {va.mode === 'form_check' ? '🎯 FORM CHECK' : '🎬 CLIP REVIEW'}
                          </Text>
                        </View>

                        <Text style={{ fontFamily: SANS_BOLD, fontSize: 14.5, color: lp.ink }}>
                          {va.clipTitle}
                        </Text>
                        <Text style={{ fontFamily: SANS, fontSize: 13, lineHeight: 18.5, color: lp.ink }}>
                          {va.summary}
                        </Text>

                        {va.pros.length > 0 && (
                          <View style={{ gap: 3 }}>
                            <Text style={{ fontFamily: lp.monoFont, fontSize: 9.5, color: '#16A34A' }}>
                              ✓ ĐIỂM HAY ĐÁNG HỌC
                            </Text>
                            {va.pros.map((p, idx) => (
                              <Text key={idx} style={{ fontFamily: SANS, fontSize: 12.5, color: lp.ink, lineHeight: 17 }}>
                                • {p}
                              </Text>
                            ))}
                          </View>
                        )}

                        {va.risksOrMyths.length > 0 && (
                          <View style={{ gap: 3 }}>
                            <Text style={{ fontFamily: lp.monoFont, fontSize: 9.5, color: '#DC2626' }}>
                              ! CẢNH BÁO / RỦI RO / BRO-SCIENCE
                            </Text>
                            {va.risksOrMyths.map((r, idx) => (
                              <Text key={idx} style={{ fontFamily: SANS, fontSize: 12.5, color: lp.ink, lineHeight: 17 }}>
                                • {r}
                              </Text>
                            ))}
                          </View>
                        )}

                        <View
                          style={{
                            borderWidth: 1,
                            borderColor: lp.border,
                            backgroundColor: lp.cardBg,
                            borderRadius: 11,
                            padding: 9,
                            gap: 3,
                          }}
                        >
                          <Text style={{ fontFamily: lp.monoFont, fontSize: 9.5, color: lp.accent3 }}>
                            SO SÁNH VỚI LỊCH & CƠ CỦA BẠN
                          </Text>
                          <Text style={{ fontFamily: SANS, fontSize: 12.5, color: lp.ink, lineHeight: 17.5 }}>
                            {va.fitWithUserSchedule}
                          </Text>
                        </View>

                        {/* Form Check Fixes */}
                        {va.formFixes && va.formFixes.length > 0 && (
                          <View style={{ gap: 5 }}>
                            <Text style={{ fontFamily: lp.monoFont, fontSize: 9.5, color: lp.accent }}>
                              🎯 CHỈNH FORM CHI TIẾT
                            </Text>
                            {va.formFixes.map((ff, idx) => (
                              <View
                                key={idx}
                                style={{
                                  borderWidth: 1,
                                  borderColor: lp.border,
                                  backgroundColor: lp.cardBg,
                                  borderRadius: 10,
                                  padding: 8,
                                  gap: 2,
                                }}
                              >
                                <Text style={{ fontFamily: SANS_BOLD, fontSize: 12, color: lp.ink }}>
                                  {ff.area}: {ff.issue}
                                </Text>
                                <Text style={{ fontFamily: SANS, fontSize: 12, color: '#16A34A' }}>
                                  → Sửa: {ff.fix}
                                </Text>
                              </View>
                            ))}
                          </View>
                        )}

                        {/* Extracted Exercises + 1-Tap Import to Catalog & Weekly Plan */}
                        {va.extractedExercises.length > 0 && (
                          <View
                            style={{
                              borderWidth: 1,
                              borderColor: lp.border,
                              backgroundColor: lp.cardBg,
                              borderRadius: 12,
                              padding: 9,
                              gap: 7,
                            }}
                          >
                            <Text style={{ fontFamily: lp.monoFont, fontSize: 9.5, color: lp.ink }}>
                              BÀI TẬP RÚT RA TỪ CLIP ({va.extractedExercises.length})
                            </Text>
                            {va.extractedExercises.map((ex, idx) => {
                              const mMeta = MUSCLE_META[ex.muscleGroup] ?? MUSCLE_META.other;
                              return (
                                <View
                                  key={`${ex.newExerciseDef.id}-${idx}`}
                                  style={{
                                    borderTopWidth: idx === 0 ? 0 : StyleSheet.hairlineWidth,
                                    borderTopColor: lp.border,
                                    paddingTop: idx === 0 ? 0 : 6,
                                    gap: 2,
                                  }}
                                >
                                  <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 6 }}>
                                    <Text style={{ fontFamily: SANS_BOLD, fontSize: 12.5, color: lp.ink, flex: 1 }}>
                                      {idx + 1}. {ex.canonicalName}
                                    </Text>
                                    <Text
                                      style={{
                                        fontFamily: lp.monoFont,
                                        fontSize: 8.5,
                                        color: ex.alreadyInCatalog ? lp.muted : '#16A34A',
                                      }}
                                    >
                                      {ex.alreadyInCatalog ? 'ĐÃ CÓ TRONG KHO' : 'BÀI MỚI'}
                                    </Text>
                                  </View>
                                  <Text style={{ fontFamily: lp.monoFont, fontSize: 9.5, color: mMeta.color }}>
                                    {mMeta.label.toUpperCase()}
                                    {ex.setsRepsHint ? ` · ${ex.setsRepsHint}` : ''}
                                  </Text>
                                  {ex.techniqueCue ? (
                                    <Text style={{ fontFamily: SANS, fontSize: 11.5, color: lp.muted, lineHeight: 16 }}>
                                      💡 {ex.techniqueCue}
                                    </Text>
                                  ) : null}
                                </View>
                              );
                            })}

                            {/* Action 1: Add New Exercises to Catalog */}
                            {onAddExercisesToCatalog && newCount > 0 && (
                              <Pressable
                                onPress={() => handleImportClipToCatalog(m)}
                                disabled={Boolean(m.clipAddedToCatalog)}
                                style={[
                                  styles.applyBtn,
                                  {
                                    marginTop: 4,
                                    backgroundColor: m.clipAddedToCatalog ? '#16A34A' : lp.oledBg,
                                    borderRadius: lp.chipRadius,
                                  },
                                ]}
                              >
                                <Ionicons
                                  name={m.clipAddedToCatalog ? 'checkmark-circle' : 'library-outline'}
                                  size={14}
                                  color="#FFFFFF"
                                />
                                <Text style={{ fontFamily: lp.monoFont, fontSize: 10, color: '#FFFFFF' }}>
                                  {m.clipAddedToCatalog
                                    ? 'ĐÃ THÊM VÀO KHO BÀI TẬP ✓'
                                    : `+ THÊM ${newCount} BÀI MỚI VÀO KHO BÀI TẬP`}
                                </Text>
                              </Pressable>
                            )}

                            {/* Action 2: Pick Weekday (T2-CN) & Inject Straight into Weekly Plan */}
                            {onApplyExercisesToDay && (
                              <View style={{ gap: 6, marginTop: 2 }}>
                                <View style={{ flexDirection: 'row', gap: 4 }}>
                                  {WEEKDAY_ORDER.map(({ key, short }) => {
                                    const sel = chosenDay === key;
                                    return (
                                      <Pressable
                                        key={key}
                                        onPress={() => {
                                          Haptics.selectionAsync();
                                          setClipTargetDayMap((prev) => ({ ...prev, [m.id]: key }));
                                        }}
                                        style={{
                                          flex: 1,
                                          alignItems: 'center',
                                          paddingVertical: 5,
                                          borderRadius: 8,
                                          borderWidth: 1,
                                          borderColor: sel ? lp.accent3 : lp.border,
                                          backgroundColor: sel ? lp.accent3 : lp.surfaceAlt,
                                        }}
                                      >
                                        <Text
                                          style={{
                                            fontFamily: lp.monoFont,
                                            fontSize: 9.5,
                                            color: sel ? '#FFFFFF' : lp.ink,
                                          }}
                                        >
                                          {short}
                                        </Text>
                                      </Pressable>
                                    );
                                  })}
                                </View>
                                <Pressable
                                  onPress={() => handleApplyClipToWeekday(m, chosenDay)}
                                  style={[
                                    styles.applyBtn,
                                    {
                                      marginTop: 0,
                                      backgroundColor:
                                        m.clipAppliedDay === chosenDay ? '#16A34A' : lp.accent2,
                                      borderRadius: lp.chipRadius,
                                    },
                                  ]}
                                >
                                  <Ionicons
                                    name={m.clipAppliedDay === chosenDay ? 'checkmark-circle' : 'calendar'}
                                    size={14}
                                    color={m.clipAppliedDay === chosenDay ? '#FFFFFF' : lp.onAccent2}
                                  />
                                  <Text
                                    style={{
                                      fontFamily: lp.monoFont,
                                      fontSize: 10,
                                      color: m.clipAppliedDay === chosenDay ? '#FFFFFF' : lp.onAccent2,
                                    }}
                                  >
                                    {m.clipAppliedDay === chosenDay
                                      ? `ĐÃ NẠP VÀO LỊCH ${chosenDayShort} ✓`
                                      : `NẠP ${va.extractedExercises.length} BÀI VÀO LỊCH ${chosenDayShort}`}
                                  </Text>
                                </Pressable>
                              </View>
                            )}
                          </View>
                        )}

                        {/* Action 3: Save Learned Fact to Coach Memory */}
                        {va.learnedFact && onSaveMemoryFact && (
                          <Pressable
                            onPress={() => {
                              Haptics.selectionAsync();
                              onSaveMemoryFact(va.learnedFact!);
                              setMessages((prev) =>
                                prev.map((x) =>
                                  x.id === m.id ? { ...x, clipSavedMemory: true } : x
                                )
                              );
                            }}
                            disabled={Boolean(m.clipSavedMemory)}
                            style={{
                              flexDirection: 'row',
                              alignItems: 'center',
                              gap: 5,
                              alignSelf: 'flex-start',
                              paddingHorizontal: 9,
                              paddingVertical: 5,
                              borderRadius: 999,
                              borderWidth: 1,
                              borderColor: m.clipSavedMemory ? '#16A34A' : lp.border,
                              backgroundColor: lp.cardBg,
                            }}
                          >
                            <Ionicons
                              name={m.clipSavedMemory ? 'checkmark' : 'bookmark-outline'}
                              size={12}
                              color={m.clipSavedMemory ? '#16A34A' : lp.accent3}
                            />
                            <Text
                              style={{
                                fontFamily: lp.monoFont,
                                fontSize: 9.5,
                                color: m.clipSavedMemory ? '#16A34A' : lp.ink,
                              }}
                            >
                              {m.clipSavedMemory ? 'ĐÃ LƯU TRÍ NHỚ COACH ✓' : 'LƯU KIẾN THỨC VÀO TRÍ NHỚ COACH'}
                            </Text>
                          </Pressable>
                        )}
                      </View>
                    ) : (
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
                    )}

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
                <View style={{ gap: 6, paddingLeft: 4 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                    <ActivityIndicator size="small" color={lp.accent} />
                    <Text style={{ fontFamily: lp.monoFont, fontSize: 10, color: lp.muted, flex: 1 }}>
                      {busyStage || 'AI Engine v3 đang phân tích...'}
                    </Text>
                  </View>
                  {typeof busyPct === 'number' && (
                    <View
                      style={{
                        height: 5,
                        borderRadius: 3,
                        backgroundColor: lp.surfaceAlt,
                        overflow: 'hidden',
                        marginRight: 20,
                      }}
                    >
                      <View
                        style={{
                          height: '100%',
                          width: `${Math.max(8, Math.min(100, busyPct))}%`,
                          backgroundColor: lp.accent,
                          borderRadius: 3,
                        }}
                      />
                    </View>
                  )}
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
              <Pressable
                onPress={() => {
                  Haptics.selectionAsync();
                  setClipTrayOpen((v) => !v);
                  setClipHint('');
                }}
                style={[
                  styles.clipMiniBtn,
                  {
                    backgroundColor: clipTrayOpen ? lp.accent : lp.surfaceAlt,
                    borderColor: clipTrayOpen ? 'transparent' : lp.border,
                  },
                ]}
              >
                <Ionicons
                  name="videocam-outline"
                  size={18}
                  color={clipTrayOpen ? lp.onAccent : lp.ink}
                />
              </Pressable>
              <TextInput
                value={input}
                onChangeText={setInput}
                onFocus={() => scrollToLatest(120)}
                placeholder="Hỏi lịch tập, hoặc kèm câu hỏi cho clip..."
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
    gap: 8,
  },
  eyebrow: { fontFamily: MONO, fontSize: 9, letterSpacing: 0.8 },
  title: { fontFamily: DISPLAY, fontSize: 17.5 },
  clipHeaderBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 7,
  },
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
  clipTray: {
    paddingHorizontal: 14,
    paddingVertical: 11,
    borderBottomWidth: 1,
    gap: 8,
  },
  modeChip: {
    paddingVertical: 7,
    paddingHorizontal: 8,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pickVideoBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    paddingVertical: 10,
    paddingHorizontal: 12,
  },
  urlInput: {
    flex: 1,
    minWidth: 0,
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 7,
    fontFamily: SANS,
    fontSize: 12,
  },
  urlGoBtn: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  resPill: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 999,
    borderWidth: 1,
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
  clipMiniBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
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
