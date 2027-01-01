import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { File } from 'expo-file-system';
import * as ImagePicker from 'expo-image-picker';
import {
  RecordingPresets,
  requestRecordingPermissionsAsync,
  setAudioModeAsync,
  useAudioRecorder,
} from 'expo-audio';
import * as Haptics from 'expo-haptics';
import { Ionicons } from '@expo/vector-icons';
import { persistPhotoToDocuments } from '../lib/photoHelpers';
import { EntryVisual } from './EntryVisual';
import {
  MUSCLE_META,
  WEEKDAY_ORDER,
  type CardioMetrics,
  type CoachMemory,
  type ExerciseDef,
  type StrengthExercise,
  type StrengthSession,
  type StrengthSet,
  type WeekdayKey,
  type WeeklyWorkoutPlan,
} from '../types';
import {
  computeExerciseVolume,
  defaultCardioMetrics,
  estimate1RM,
  estimateCardioCalories,
  estimateSessionCalories,
  formatCardioSummary,
  getCardioPaceHint,
  getExerciseHistory,
  isCardioExercise,
} from '../lib/exerciseCatalog';
import { parseStrengthWithAI, type ParsedStrengthExerciseItem } from '../lib/aiService';
import { playSound, setSoundRecordingSuspended } from '../lib/soundEngine';
import {
  computeSmartRestSeconds,
  suggestProgressiveOverload,
  type WarmupSetSpec,
} from '../lib/gymHelpers';
import { startGlobalRestTimer } from './RestTimerIsland';
import { PlateWarmupModal } from './PlateWarmupModal';
import { CardioLogPanel } from './CardioLogPanel';
import { WorkoutCoachModal } from './WorkoutCoachModal';
import { SlidingSegmented } from './SlidingSegmented';
import { DirectionalSlideView } from './AppleMotion';
import { computeMuscleRecovery } from '../lib/muscleRecovery';
import { DISPLAY, MONO, SANS, SANS_BOLD, useTheme } from '../theme';
import { GlassCard } from './LiquidGlass';
import { ExercisePickerModal } from './ExercisePickerModal';
import { WeeklySplitModal } from './WeeklySplitModal';
import { formatDayPlanTargets, resolveDayPlanExercises } from '../lib/planPreview';
import { mergeClipExercisesIntoDay } from '../lib/videoClipHelpers';
import { useLayout } from '../lib/layoutContext';
import { LayoutCard } from './LayoutPrimitives';

interface StrengthJournalTabProps {
  selectedDate: string;
  catalog: ExerciseDef[];
  sessions: StrengthSession[];
  workoutPlan: WeeklyWorkoutPlan;
  coachMemory?: CoachMemory;
  apiKey: string;
  autoLoadTodaySplit?: boolean;
  initialSubTab?: 'strength' | 'cardio';
  onSaveSession: (session: StrengthSession, photoBase64?: string) => void;
  onUpdateCatalog: (next: ExerciseDef[]) => void;
  onSavePlan: (plan: WeeklyWorkoutPlan) => void;
  onSaveCoachMemoryFact?: (fact: string) => void;
}

interface DraftExercise extends StrengthExercise {
  draftId: string;
  needsConfirmation?: boolean;
  candidates?: Array<{ id: string; name: string; confidence: number }>;
}

const makeDraftId = () =>
  `dr-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

const makeSet = (weightKg = 0, reps = 10): StrengthSet => ({
  id: `set-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
  weightKg,
  reps,
  completed: false,
  isPR: false,
});

/** Small numeric input keeping raw decimal string while focused so typing "5.2" never drops the dot. */
const DecimalDraftInput: React.FC<{
  value?: number;
  placeholder?: string;
  placeholderTextColor: string;
  integer?: boolean;
  onChangeNumber: (next: number | undefined) => void;
  style: object | object[];
}> = ({ value, placeholder = '-', placeholderTextColor, integer, onChangeNumber, style }) => {
  const [text, setText] = useState(value && value > 0 ? String(value) : '');
  const focusedRef = useRef(false);

  useEffect(() => {
    if (!focusedRef.current) {
      setText(value && value > 0 ? String(value) : '');
    }
  }, [value]);

  return (
    <TextInput
      value={text}
      placeholder={placeholder}
      placeholderTextColor={placeholderTextColor}
      keyboardType={integer ? 'number-pad' : 'decimal-pad'}
      onFocus={() => {
        focusedRef.current = true;
      }}
      onBlur={() => {
        focusedRef.current = false;
        const parsed = Number(text.replace(',', '.'));
        if (!text.trim() || !Number.isFinite(parsed) || parsed <= 0) {
          setText('');
          onChangeNumber(undefined);
        } else {
          const finalVal = integer ? Math.round(parsed) : Number(parsed.toFixed(2));
          setText(String(finalVal));
          onChangeNumber(finalVal);
        }
      }}
      onChangeText={(raw) => {
        setText(raw);
        if (!raw.trim()) {
          onChangeNumber(undefined);
          return;
        }
        const parsed = Number(raw.replace(',', '.'));
        if (Number.isFinite(parsed) && parsed > 0) {
          onChangeNumber(integer ? Math.round(parsed) : parsed);
        }
      }}
      style={style}
    />
  );
};

export const StrengthJournalTab: React.FC<StrengthJournalTabProps> = ({
  selectedDate,
  catalog,
  sessions,
  workoutPlan,
  coachMemory,
  apiKey,
  autoLoadTodaySplit,
  initialSubTab,
  onSaveSession,
  onUpdateCatalog,
  onSavePlan,
  onSaveCoachMemoryFact,
}) => {
  const { theme } = useTheme();
  const lp = useLayout();
  const tc = theme.colors;

  const existing = useMemo(
    () => sessions.find((s) => s.date === selectedDate),
    [sessions, selectedDate]
  );

  const dayKey = String(new Date(`${selectedDate}T12:00:00`).getDay()) as WeekdayKey;
  const todayPlan = workoutPlan.schedule[dayKey];

  const defaultSubTab: 'strength' | 'cardio' =
    initialSubTab ??
    (todayPlan && todayPlan.type !== 'rest' && todayPlan.type !== 'strength'
      ? 'cardio'
      : 'strength');
  const [subTab, setSubTab] = useState<'strength' | 'cardio'>(defaultSubTab);
  const [coachOpen, setCoachOpen] = useState(false);

  useEffect(() => {
    if (initialSubTab) setSubTab(initialSubTab);
  }, [initialSubTab]);

  const muscleSummary = useMemo(() => {
    const rep = computeMuscleRecovery({
      strengthSessions: sessions,
      catalog,
      todayKey: selectedDate,
    });
    return rep.recommendation;
  }, [sessions, catalog, selectedDate]);

  const [sessionTitle, setSessionTitle] = useState(
    existing?.title ?? (todayPlan?.type === 'strength' ? todayPlan.label : 'Buổi tập tạ')
  );
  const [durationMin, setDurationMin] = useState(String(existing?.durationMin ?? 50));
  const [exercises, setExercises] = useState<DraftExercise[]>(
    () => (existing?.exercises ?? []).map((ex) => ({ ...ex, draftId: makeDraftId() }))
  );
  const [photoUri, setPhotoUri] = useState<string | undefined>(existing?.photoUri);
  const [photoBase64, setPhotoBase64] = useState<string | undefined>();
  const [aiInput, setAiInput] = useState('');
  const [parsing, setParsing] = useState(false);
  const [notice, setNotice] = useState('');
  const [savedFlag, setSavedFlag] = useState(false);

  // Voice recording via expo-audio
  const recorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY);
  const [recording, setRecording] = useState(false);
  const [recSeconds, setRecSeconds] = useState(0);
  const recTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const voiceBusyRef = useRef(false);

  // Modals (Plate Calculator & Warm-up tray + Exercise Picker + Weekly Split)
  const [plateModalOpen, setPlateModalOpen] = useState(false);
  const [plateTargetIdx, setPlateTargetIdx] = useState<number>(0);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [pickerTargetIdx, setPickerTargetIdx] = useState<number | null>(null);
  const [pickerRawQuery, setPickerRawQuery] = useState('');
  const [pickerCandidates, setPickerCandidates] = useState<
    Array<{ id: string; name: string; confidence: number }>
  >([]);
  const [splitOpen, setSplitOpen] = useState(false);
  const [peekWeekday, setPeekWeekday] = useState<WeekdayKey>(dayKey);

  useEffect(() => {
    setPeekWeekday(dayKey);
  }, [dayKey]);

  const peekPlan = workoutPlan.schedule[peekWeekday];
  const peekMeta = WEEKDAY_ORDER.find((w) => w.key === peekWeekday);
  const peekExercises = useMemo(
    () => resolveDayPlanExercises(peekPlan, catalog),
    [peekPlan, catalog]
  );
  const peekTargets = useMemo(() => formatDayPlanTargets(peekPlan), [peekPlan]);

  useEffect(() => {
    const found = sessions.find((s) => s.date === selectedDate);
    if (found) {
      setSessionTitle(found.title);
      setDurationMin(String(found.durationMin));
      setExercises(found.exercises.map((ex) => ({ ...ex, draftId: makeDraftId() })));
      setPhotoUri(found.photoUri);
      setPhotoBase64(undefined);
    } else if (autoLoadTodaySplit && todayPlan?.type === 'strength' && todayPlan.exerciseIds.length > 0) {
      setSessionTitle(todayPlan.label);
      setPhotoUri(undefined);
      setPhotoBase64(undefined);
      setExercises(
        todayPlan.exerciseIds
          .map((id) => catalog.find((c) => c.id === id))
          .filter((x): x is ExerciseDef => Boolean(x))
          .map((def) => {
            const hist = getExerciseHistory(def.id, sessions);
            if (def.muscleGroup === 'cardio') {
              return {
                draftId: makeDraftId(),
                exerciseId: def.id,
                name: def.canonicalName,
                sets: [],
                cardio: defaultCardioMetrics(hist.lastCardio),
              };
            }
            const seedSets =
              hist.lastSets.length > 0
                ? hist.lastSets.slice(0, 3).map((s) => makeSet(s.weightKg, s.reps))
                : [makeSet(0, 10), makeSet(0, 10), makeSet(0, 10)];
            return {
              draftId: makeDraftId(),
              exerciseId: def.id,
              name: def.canonicalName,
              sets: seedSets,
            };
          })
      );
    } else {
      setSessionTitle(todayPlan?.type === 'strength' ? todayPlan.label : 'Buổi tập tạ');
      setExercises([]);
      setPhotoUri(undefined);
      setPhotoBase64(undefined);
    }
    setSavedFlag(false);
  }, [selectedDate, autoLoadTodaySplit]);

  useEffect(() => {
    return () => {
      if (recTimerRef.current) clearInterval(recTimerRef.current);
    };
  }, []);

  const strengthCount = useMemo(
    () => exercises.filter((ex) => !isCardioExercise(ex, catalog)).length,
    [exercises, catalog]
  );

  const cardioStats = useMemo(() => {
    let count = 0;
    let totalKm = 0;
    let totalMin = 0;
    let totalKcal = 0;
    for (const ex of exercises) {
      if (!isCardioExercise(ex, catalog)) continue;
      count++;
      totalKm += ex.cardio?.distanceKm ?? 0;
      totalMin += ex.cardio?.durationMin ?? 0;
      totalKcal += estimateCardioCalories(ex.exerciseId, ex.cardio);
    }
    return {
      count,
      totalKm: Number(totalKm.toFixed(2)),
      totalMin: Math.round(totalMin),
      totalKcal,
    };
  }, [exercises, catalog]);

  const isPureCardio = strengthCount === 0 && cardioStats.count > 0;

  const totalVolume = useMemo(
    () =>
      exercises.reduce(
        (sum, ex) => (isCardioExercise(ex, catalog) ? sum : sum + computeExerciseVolume(ex.sets)),
        0
      ),
    [exercises, catalog]
  );

  const estimatedCals = useMemo(
    () => estimateSessionCalories(exercises, catalog, Number(durationMin) || 50, totalVolume),
    [exercises, catalog, durationMin, totalVolume]
  );

  const prCount = useMemo(() => {
    let count = 0;
    for (const ex of exercises) {
      if (isCardioExercise(ex, catalog)) continue;
      const hist = getExerciseHistory(ex.exerciseId, sessions, existing?.id);
      for (const st of ex.sets) {
        const rm = estimate1RM(st.weightKg, st.reps);
        if (rm > 0 && hist.best1RM > 0 && rm > hist.best1RM) count++;
      }
    }
    return count;
  }, [exercises, catalog, sessions, existing?.id]);

  const loadSplitForDay = (targetDayKey: WeekdayKey) => {
    const planForDay = workoutPlan.schedule[targetDayKey];
    if (!planForDay || planForDay.exerciseIds.length === 0) {
      setPeekWeekday(targetDayKey);
      setSplitOpen(true);
      return;
    }
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    playSound('success', lp.id);
    setSessionTitle(planForDay.label);
    const loaded: DraftExercise[] = planForDay.exerciseIds
      .map((id) => catalog.find((c) => c.id === id))
      .filter((x): x is ExerciseDef => Boolean(x))
      .map((def) => {
        const hist = getExerciseHistory(def.id, sessions);
        if (def.muscleGroup === 'cardio') {
          return {
            draftId: makeDraftId(),
            exerciseId: def.id,
            name: def.canonicalName,
            sets: [],
            cardio: defaultCardioMetrics(hist.lastCardio),
          };
        }
        return {
          draftId: makeDraftId(),
          exerciseId: def.id,
          name: def.canonicalName,
          sets:
            hist.lastSets.length > 0
              ? hist.lastSets.slice(0, 3).map((s) => makeSet(s.weightKg, s.reps))
              : [makeSet(0, 10), makeSet(0, 10), makeSet(0, 10)],
        };
      });
    setExercises(loaded);
    setSubTab('strength');
    setNotice(`Đã nạp ${loaded.length} bài từ lịch "${planForDay.label}".`);
  };

  const appendParsedItems = (items: ParsedStrengthExerciseItem[]) => {
    const mapped: DraftExercise[] = items.map((item) => {
      const matched = item.exerciseId
        ? catalog.find((c) => c.id === item.exerciseId)
        : undefined;
      const asCardio = matched?.muscleGroup === 'cardio' || Boolean(item.isCardio) || Boolean(item.cardio);
      return {
        draftId: makeDraftId(),
        exerciseId: matched?.id ?? `unmatched_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
        name: matched?.canonicalName ?? item.canonicalName ?? item.rawName,
        rawInput: item.rawName,
        sets: asCardio ? [] : item.sets.map((s) => ({ ...makeSet(s.weightKg, s.reps), rpe: s.rpe })),
        cardio: asCardio ? defaultCardioMetrics(item.cardio) : undefined,
        note: item.note,
        needsConfirmation: item.needsConfirmation,
        candidates: item.candidates,
      };
    });
    setExercises((prev) => [...prev, ...mapped]);
  };

  const pickWorkoutPhoto = async (fromCamera: boolean) => {
    Haptics.selectionAsync();
    if (fromCamera) {
      const perm = await ImagePicker.requestCameraPermissionsAsync();
      if (!perm.granted) {
        Alert.alert('Cần quyền camera', 'Hãy cho phép Vault dùng camera để chụp ảnh buổi tập.');
        return;
      }
      const res = await ImagePicker.launchCameraAsync({
        allowsEditing: true,
        aspect: [1, 1],
        quality: 0.72,
        base64: true,
      });
      if (!res.canceled && res.assets[0]) {
        const persisted = persistPhotoToDocuments(
          res.assets[0].uri,
          `strength-${selectedDate}-${Date.now()}`
        );
        setPhotoUri(persisted);
        setPhotoBase64(res.assets[0].base64 ?? undefined);
      }
    } else {
      const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!perm.granted) {
        Alert.alert('Cần quyền thư viện ảnh', 'Hãy cho phép Vault truy cập ảnh trong Cài đặt.');
        return;
      }
      const res = await ImagePicker.launchImageLibraryAsync({
        allowsEditing: true,
        aspect: [1, 1],
        quality: 0.72,
        base64: true,
      });
      if (!res.canceled && res.assets[0]) {
        const persisted = persistPhotoToDocuments(
          res.assets[0].uri,
          `strength-${selectedDate}-${Date.now()}`
        );
        setPhotoUri(persisted);
        setPhotoBase64(res.assets[0].base64 ?? undefined);
      }
    }
  };

  const handleParseText = async () => {
    if (!aiInput.trim()) {
      setNotice('Nhập nhanh vd: "Bench press 60kg 8x3, bay vai 10kg 12x3"');
      return;
    }
    setParsing(true);
    setNotice('');
    try {
      const res = await parseStrengthWithAI({
        text: aiInput.trim(),
        catalog,
        apiKey,
      });
      if (res.exercises.length > 0) {
        appendParsedItems(res.exercises);
        setAiInput('');
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      }
      setNotice(res.note);
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'Lỗi phân tích AI.');
    } finally {
      setParsing(false);
    }
  };

  const handleToggleVoice = async () => {
    if (Platform.OS === 'web') {
      Alert.alert(
        'Ghi âm AI trên iPhone / Android',
        'Trình duyệt web chưa bật ghi âm gốc `.m4a`. Bạn hãy gõ nhanh hoặc dùng nút Micro trên bàn phím (Dictation) rồi bấm Phân tích!'
      );
      return;
    }

    if (voiceBusyRef.current) return;

    if (recording) {
      // Stop recording -> send fresh base64 .m4a to Gemini & release AVAudioSession
      voiceBusyRef.current = true;
      let uriToClean: string | null = null;
      try {
        if (recTimerRef.current) {
          clearInterval(recTimerRef.current);
          recTimerRef.current = null;
        }
        setRecording(false);
        await recorder.stop();
        const uri = recorder.uri;
        uriToClean = uri;
        if (!uri) {
          setNotice('Không tìm thấy file ghi âm. Bạn thử thu lại nhé.');
          return;
        }
        const file = new File(uri);
        if (!file.exists) {
          setNotice('File ghi âm chưa sẵn sàng. Bạn giữ nói 1–2 giây rồi dừng nhé.');
          return;
        }
        const base64 = await file.base64();
        if (!base64 || base64.length < 200) {
          setNotice('Đoạn ghi âm quá ngắn hoặc trống. Bạn nói lại rõ hơn nhé.');
          return;
        }
        setParsing(true);
        setNotice('Đang giải mã giọng nói bằng Gemini...');
        const res = await parseStrengthWithAI({
          audioBase64: base64,
          audioMimeType: 'audio/mp4',
          catalog,
          apiKey,
        });
        if (res.transcript) setAiInput(res.transcript);
        if (res.exercises.length > 0) {
          appendParsedItems(res.exercises);
          Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
        }
        setNotice(res.note);
      } catch (err) {
        setNotice(err instanceof Error ? err.message : 'Không xử lý được file ghi âm.');
      } finally {
        if (uriToClean) {
          try {
            const old = new File(uriToClean);
            if (old.exists) old.delete();
          } catch {
            // ignore cleanup errors
          }
        }
        // Release iOS AVAudioSession so subsequent recordings & keyboard Dictation never hang!
        await setAudioModeAsync({
          allowsRecording: false,
          playsInSilentMode: true,
        }).catch(() => {});
        setSoundRecordingSuspended(false);
        setParsing(false);
        setRecSeconds(0);
        voiceBusyRef.current = false;
      }
      return;
    }

    // Start fresh recording
    voiceBusyRef.current = true;
    try {
      const perm = await requestRecordingPermissionsAsync();
      if (!perm.granted) {
        Alert.alert('Cần quyền Micro', 'Cho phép Vault truy cập micro để ghi âm bài tập tạ.');
        return;
      }
      setSoundRecordingSuspended(true);
      // Guarantee previous session stopped cleanly before recording #2+
      if (recorder.isRecording) {
        await recorder.stop().catch(() => {});
      }
      await setAudioModeAsync({
        allowsRecording: true,
        playsInSilentMode: true,
      });
      await recorder.prepareToRecordAsync(RecordingPresets.HIGH_QUALITY);
      recorder.record();
      setNotice('');
      setRecording(true);
      setRecSeconds(0);
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy);
      if (recTimerRef.current) clearInterval(recTimerRef.current);
      recTimerRef.current = setInterval(() => {
        setRecSeconds((s) => s + 1);
      }, 1000);
    } catch (err) {
      setRecording(false);
      await setAudioModeAsync({
        allowsRecording: false,
        playsInSilentMode: true,
      }).catch(() => {});
      setSoundRecordingSuspended(false);
      Alert.alert('Không mở được micro', err instanceof Error ? err.message : 'Thử lại nhé.');
    } finally {
      voiceBusyRef.current = false;
    }
  };

  const updateSet = (exIdx: number, setIdx: number, patch: Partial<StrengthSet>) => {
    setExercises((prev) =>
      prev.map((ex, i) => {
        if (i !== exIdx) return ex;
        return {
          ...ex,
          sets: ex.sets.map((st, si) => (si === setIdx ? { ...st, ...patch } : st)),
        };
      })
    );
  };

  const toggleCheckSet = (exIdx: number, setIdx: number) => {
    const exItem = exercises[exIdx];
    const target = exItem?.sets[setIdx];
    const nextCompleted = !target?.completed;
    updateSet(exIdx, setIdx, { completed: nextCompleted });
    if (nextCompleted && exItem && target) {
      const def = catalog.find((c) => c.id === exItem.exerciseId);
      const hist = getExerciseHistory(exItem.exerciseId, sessions, existing?.id);
      const rm = estimate1RM(target.weightKg, target.reps);
      const isPR = rm > 0 && hist.best1RM > 0 && rm > hist.best1RM;
      if (isPR) {
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
        playSound('success');
      } else {
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
        playSound('tap');
      }
      const restSec = computeSmartRestSeconds(def, target.rpe);
      startGlobalRestTimer({
        seconds: restSec,
        label: exItem.name,
        isPR,
      });
    } else {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      playSound('switch');
    }
  };

  const openPlateCalcFor = (exIdx: number) => {
    Haptics.selectionAsync();
    playSound('tap');
    setPlateTargetIdx(exIdx);
    setPlateModalOpen(true);
  };

  const handleApplyPlateWeight = (weightKg: number) => {
    setExercises((prev) =>
      prev.map((ex, idx) =>
        idx === plateTargetIdx
          ? {
              ...ex,
              sets: ex.sets.map((st) => (st.completed ? st : { ...st, weightKg })),
            }
          : ex
      )
    );
  };

  const handleInsertWarmups = (warmups: WarmupSetSpec[]) => {
    if (warmups.length === 0) return;
    setExercises((prev) =>
      prev.map((ex, idx) =>
        idx === plateTargetIdx
          ? {
              ...ex,
              sets: [
                ...warmups.map((w) => ({ ...makeSet(w.weightKg, w.reps), rpe: 6 })),
                ...ex.sets,
              ],
            }
          : ex
      )
    );
    setNotice(`Đã chèn ${warmups.length} hiệp khởi động lên đầu bài!`);
  };

  const updateCardio = (exIdx: number, patch: Partial<CardioMetrics>) => {
    setExercises((prev) =>
      prev.map((ex, i) => {
        if (i !== exIdx) return ex;
        return {
          ...ex,
          cardio: { ...(ex.cardio ?? defaultCardioMetrics()), ...patch },
        };
      })
    );
  };

  const toggleCheckCardio = (exIdx: number) => {
    const cur = exercises[exIdx]?.cardio?.completed;
    updateCardio(exIdx, { completed: !cur });
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
  };

  const handleConfirmExercise = (def: ExerciseDef, learnedAlias?: string) => {
    // Save learned alias permanently to catalog
    if (learnedAlias && learnedAlias.trim()) {
      const cleanAlias = learnedAlias.trim().toLowerCase();
      if (!def.aliases.some((a) => a.toLowerCase() === cleanAlias) && def.canonicalName.toLowerCase() !== cleanAlias) {
        const updatedDef: ExerciseDef = {
          ...def,
          aliases: [...def.aliases, cleanAlias],
        };
        onUpdateCatalog(catalog.map((c) => (c.id === def.id ? updatedDef : c)));
      }
    }

    const hist = getExerciseHistory(def.id, sessions);
    const nextIsCardio = def.muscleGroup === 'cardio';

    if (pickerTargetIdx !== null) {
      setExercises((prev) =>
        prev.map((ex, i) => {
          if (i !== pickerTargetIdx) return ex;
          if (nextIsCardio) {
            return {
              ...ex,
              exerciseId: def.id,
              name: def.canonicalName,
              sets: [],
              cardio: ex.cardio ?? defaultCardioMetrics(hist.lastCardio),
              needsConfirmation: false,
              candidates: undefined,
            };
          }
          const seedSets =
            ex.sets.length > 0
              ? ex.sets
              : hist.lastSets.length > 0
              ? hist.lastSets.slice(0, 3).map((s) => makeSet(s.weightKg, s.reps))
              : [makeSet(0, 10), makeSet(0, 10), makeSet(0, 10)];
          return {
            ...ex,
            exerciseId: def.id,
            name: def.canonicalName,
            cardio: undefined,
            sets: seedSets,
            needsConfirmation: false,
            candidates: undefined,
          };
        })
      );
      setNotice(`Đã chuẩn hóa & học alias → "${def.canonicalName}".`);
    } else if (nextIsCardio) {
      setExercises((prev) => [
        ...prev,
        {
          draftId: makeDraftId(),
          exerciseId: def.id,
          name: def.canonicalName,
          sets: [],
          cardio: defaultCardioMetrics(hist.lastCardio),
        },
      ]);
    } else {
      setExercises((prev) => [
        ...prev,
        {
          draftId: makeDraftId(),
          exerciseId: def.id,
          name: def.canonicalName,
          sets:
            hist.lastSets.length > 0
              ? hist.lastSets.slice(0, 3).map((s) => makeSet(s.weightKg, s.reps))
              : [makeSet(0, 10), makeSet(0, 10), makeSet(0, 10)],
        },
      ]);
    }
    setPickerTargetIdx(null);
  };

  const handleCreateCustom = (created: ExerciseDef) => {
    onUpdateCatalog([...catalog, created]);
    handleConfirmExercise(created);
  };

  const handleSaveSession = () => {
    if (exercises.length === 0) {
      Alert.alert('Chưa có bài tập', 'Hãy thêm hoặc nhập nhanh ít nhất 1 bài tập nhé.');
      return;
    }

    const sessionId = existing?.id ?? `str-${selectedDate}`;
    const cleanedExercises: StrengthExercise[] = exercises.map((ex) => {
      if (isCardioExercise(ex, catalog)) {
        const c = ex.cardio ?? defaultCardioMetrics();
        return {
          exerciseId: ex.exerciseId,
          name: ex.name,
          rawInput: ex.rawInput,
          note: ex.note,
          sets: [],
          cardio: {
            durationMin: c.durationMin && c.durationMin > 0 ? Math.round(c.durationMin) : undefined,
            distanceKm: c.distanceKm && c.distanceKm > 0 ? Number(c.distanceKm.toFixed(2)) : undefined,
            pace: c.pace?.trim() || undefined,
            avgHr: c.avgHr && c.avgHr > 0 ? Math.round(c.avgHr) : undefined,
            maxHr: c.maxHr && c.maxHr > 0 ? Math.round(c.maxHr) : undefined,
            caloriesBurned:
              c.caloriesBurned && c.caloriesBurned > 0 ? Math.round(c.caloriesBurned) : undefined,
            completed: Boolean(c.completed),
          },
        };
      }
      const hist = getExerciseHistory(ex.exerciseId, sessions, sessionId);
      const sets: StrengthSet[] = ex.sets.map((st) => {
        const rm = estimate1RM(st.weightKg, st.reps);
        return {
          ...st,
          isPR: rm > 0 && hist.best1RM > 0 && rm > hist.best1RM,
        };
      });
      return {
        exerciseId: ex.exerciseId,
        name: ex.name,
        rawInput: ex.rawInput,
        note: ex.note,
        sets,
      };
    });

    const finalDuration = isPureCardio && cardioStats.totalMin > 0
      ? cardioStats.totalMin
      : Math.max(10, Math.round(Number(durationMin) || 50));

    const session: StrengthSession = {
      id: sessionId,
      date: selectedDate,
      title: sessionTitle.trim() || (isPureCardio ? 'Buổi tập cardio' : 'Buổi tập tạ'),
      splitDay: todayPlan?.label,
      exercises: cleanedExercises,
      totalVolume,
      estimatedCalories: estimatedCals,
      durationMin: finalDuration,
      linkedEntryId: existing?.linkedEntryId ?? `entry-gym-${selectedDate}`,
      photoUri,
      updatedAt: new Date().toISOString(),
    };

    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    playSound('success');
    onSaveSession(session, photoBase64);
    setSavedFlag(true);
    setTimeout(() => setSavedFlag(false), 2000);
  };

  const formatTimer = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  return (
    <View style={{ gap: 12, width: '100%', minWidth: 0 }}>
      {/* Unified Training Sub-Tab Switcher: 🏋️ TẬP TẠ | 🏃 CARDIO */}
      <SlidingSegmented
        options={[
          { key: 'strength', label: '🏋️ TẬP TẠ' },
          { key: 'cardio', label: '🏃 CARDIO' },
        ]}
        value={subTab}
        onChange={(v) => setSubTab(v as 'strength' | 'cardio')}
        trackBg={lp.surfaceAlt}
        trackBorder={lp.border}
        pillBg={lp.accent}
        activeColor={lp.onAccent}
        inactiveColor={lp.ink}
        fontFamily={lp.monoFont}
        fontSize={10.5}
        height={38}
        radius={lp.chipRadius}
      />

      {/* Weekly Schedule Quick-Peek (T2-CN) + Exercise Preview + AI Coach */}
      <LayoutCard contentStyle={{ padding: 13, gap: 9 }} routeColor={lp.accent3}>
        <View style={styles.rowBetween}>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={[styles.microLbl, { fontFamily: lp.monoFont, color: lp.accent3 }]}>
              {peekWeekday === dayKey
                ? `LỊCH HÔM NAY (${peekMeta?.short ?? ''})`
                : `XEM LỊCH ${peekMeta?.full.toUpperCase() ?? ''}`}{' '}
              · {peekPlan?.type === 'rest' ? 'NGHỈ PHỤC HỒI' : peekPlan?.type.toUpperCase()}
            </Text>
            <Text style={[styles.planTitle, { fontFamily: lp.cardTitleFont, color: lp.ink }]} numberOfLines={2}>
              {peekPlan?.label || 'Chưa đặt lịch tập'}
            </Text>
          </View>
          <View style={{ flexDirection: 'row', gap: 6, flexShrink: 0 }}>
            <Pressable
              onPress={() => {
                Haptics.selectionAsync();
                playSound('switch');
                setCoachOpen(true);
              }}
              style={[styles.planEditBtn, { backgroundColor: lp.accent2, borderColor: 'transparent' }]}
            >
              <Ionicons name="sparkles" size={13} color={lp.onAccent2} />
              <Text style={{ fontFamily: lp.monoFont, fontSize: 9.5, color: lp.onAccent2 }}>AI COACH</Text>
            </Pressable>
            <Pressable
              onPress={() => {
                Haptics.selectionAsync();
                setSplitOpen(true);
              }}
              style={[styles.planEditBtn, { backgroundColor: lp.surfaceAlt, borderColor: lp.border }]}
            >
              <Ionicons name="calendar-outline" size={13} color={lp.ink} />
              <Text style={{ fontFamily: lp.monoFont, fontSize: 9.5, color: lp.ink }}>SỬA LỊCH</Text>
            </Pressable>
          </View>
        </View>

        {/* T2 -> CN Quick-Peek Strip */}
        <View style={{ flexDirection: 'row', gap: 5 }}>
          {WEEKDAY_ORDER.map(({ key, short }) => {
            const d = workoutPlan.schedule[key];
            const active = peekWeekday === key;
            const isToday = dayKey === key;
            const isRest = !d || d.type === 'rest';
            return (
              <Pressable
                key={key}
                onPress={() => {
                  Haptics.selectionAsync();
                  playSound('tap', lp.id);
                  setPeekWeekday(key);
                }}
                style={{
                  flex: 1,
                  alignItems: 'center',
                  justifyContent: 'center',
                  paddingVertical: 6,
                  borderRadius: lp.chipRadius,
                  borderWidth: 1,
                  borderColor: active ? lp.accent3 : lp.border,
                  backgroundColor: active ? lp.accent3 : lp.surfaceAlt,
                  opacity: isRest && !active ? 0.62 : 1,
                }}
              >
                <Text
                  style={{
                    fontFamily: lp.monoFont,
                    fontSize: 10,
                    color: active ? '#FFFFFF' : lp.ink,
                  }}
                >
                  {short}
                </Text>
                <View
                  style={{
                    width: 4,
                    height: 4,
                    borderRadius: 2,
                    marginTop: 2,
                    backgroundColor: isToday
                      ? active
                        ? '#FFFFFF'
                        : lp.accent
                      : 'transparent',
                  }}
                />
              </Pressable>
            );
          })}
        </View>

        {/* Scheduled Targets + Note + Exercise Chips for the peeked day */}
        {(peekTargets.length > 0 || peekPlan?.targetNote || peekExercises.length > 0) && (
          <View
            style={{
              backgroundColor: lp.surfaceAlt,
              borderColor: lp.border,
              borderWidth: 1,
              borderRadius: lp.innerRadius,
              padding: 9,
              gap: 6,
            }}
          >
            {peekTargets.length > 0 && (
              <Text style={{ fontFamily: lp.monoFont, fontSize: 10, color: lp.accent3 }}>
                🎯 MỤC TIÊU: {peekTargets.join(' · ')}
              </Text>
            )}
            {peekPlan?.targetNote ? (
              <Text style={{ fontFamily: SANS, fontSize: 12, color: lp.muted, lineHeight: 17 }}>
                {peekPlan.targetNote}
              </Text>
            ) : null}
            {peekExercises.length > 0 ? (
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 5 }}>
                {peekExercises.map((exDef, i) => (
                  <View
                    key={`${peekWeekday}-${exDef.id}`}
                    style={{
                      flexDirection: 'row',
                      alignItems: 'center',
                      gap: 4,
                      paddingHorizontal: 8,
                      paddingVertical: 4,
                      borderRadius: 999,
                      backgroundColor: lp.cardBg,
                      borderWidth: 1,
                      borderColor: lp.border,
                    }}
                  >
                    <Text style={{ fontFamily: lp.monoFont, fontSize: 9, color: lp.tertiary }}>
                      {i + 1}.
                    </Text>
                    <Text style={{ fontFamily: SANS_BOLD, fontSize: 11, color: lp.ink }}>
                      {exDef.canonicalName}
                    </Text>
                  </View>
                ))}
              </View>
            ) : peekPlan?.type !== 'rest' ? (
              <Pressable onPress={() => setSplitOpen(true)}>
                <Text style={{ fontFamily: SANS, fontSize: 11.5, color: lp.accent3 }}>
                  Chưa gắn bài mẫu cho {peekMeta?.full} — chạm "SỬA LỊCH" để thêm bài →
                </Text>
              </Pressable>
            ) : null}
          </View>
        )}

        {peekExercises.length > 0 && (
          <Pressable
            onPress={() => loadSplitForDay(peekWeekday)}
            style={[
              styles.loadSplitBtn,
              {
                backgroundColor: lp.accent2,
                borderColor: 'transparent',
                borderRadius: lp.buttonRadius,
              },
            ]}
          >
            <Ionicons name="flash-outline" size={15} color={lp.onAccent2} />
            <Text style={{ fontFamily: lp.monoFont, fontSize: 11, color: lp.onAccent2 }}>
              {peekWeekday === dayKey
                ? `NẠP ${peekExercises.length} BÀI TỪ LỊCH HÔM NAY`
                : `NẠP ${peekExercises.length} BÀI CỦA ${peekMeta?.short} VÀO HÔM NAY`}
            </Text>
          </Pressable>
        )}
      </LayoutCard>

      <DirectionalSlideView activeIndex={subTab === 'strength' ? 0 : 1} style={{ gap: 12 }}>
      {subTab === 'cardio' ? (
        <CardioLogPanel
          selectedDate={selectedDate}
          todayPlan={todayPlan}
          existingSession={existing}
          apiKey={apiKey}
          onSaveSession={onSaveSession}
        />
      ) : (
        <>

      {/* AI Text + Native Voice Input */}
      <LayoutCard contentStyle={{ padding: 13, gap: 9 }} routeColor={lp.accent}>
        <View style={styles.rowBetween}>
          <Text style={[styles.microLbl, { fontFamily: lp.monoFont, color: lp.muted }]}>
            NHẬP NHANH AI (CHỮ HOẶC GIỌNG NÓI)
          </Text>
          {recording && (
            <View style={styles.recPill}>
              <Text style={{ fontFamily: MONO, fontSize: 9.5, color: '#FFFFFF' }}>
                ● REC {formatTimer(recSeconds)}
              </Text>
            </View>
          )}
        </View>

        <View style={{ position: 'relative' }}>
          <TextInput
            value={aiInput}
            onChangeText={setAiInput}
            multiline
            placeholder={'VD: "Đẩy ngực ngang 60kg 8x3, chạy bộ 30 phút 5km pace 5:30"'}
            placeholderTextColor={lp.tertiary}
            style={[
              styles.aiTextBox,
              {
                fontFamily: lp.bodyFont,
                backgroundColor: lp.surfaceAlt,
                borderColor: lp.border,
                borderRadius: lp.inputRadius,
                color: lp.ink,
                paddingRight: aiInput ? 34 : 12,
              },
            ]}
          />
          {aiInput.length > 0 ? (
            <Pressable
              onPress={() => {
                setAiInput('');
                setNotice('');
              }}
              hitSlop={8}
              style={styles.clearInputBtn}
            >
              <Ionicons name="close-circle" size={18} color={lp.tertiary} />
            </Pressable>
          ) : null}
        </View>

        <View style={{ flexDirection: 'row', gap: 8 }}>
          <Pressable
            onPress={handleToggleVoice}
            disabled={parsing}
            style={[
              styles.voiceBtn,
              {
                backgroundColor: recording ? '#E63946' : lp.oledBg,
                borderColor: 'transparent',
                borderRadius: lp.buttonRadius,
              },
            ]}
          >
            <Ionicons name={recording ? 'stop' : 'mic'} size={16} color={recording ? '#FFF' : lp.accent2} />
            <Text style={{ fontFamily: lp.monoFont, fontSize: 10.5, color: recording ? '#FFF' : lp.accent2 }}>
              {recording ? 'DỪNG & DỊCH' : 'REC VOICE'}
            </Text>
          </Pressable>
          <Pressable
            onPress={handleParseText}
            disabled={parsing}
            style={[styles.parseBtn, { backgroundColor: lp.accent, borderRadius: lp.buttonRadius }]}
          >
            {parsing ? (
              <ActivityIndicator size="small" color={lp.onAccent} />
            ) : (
              <>
                <Ionicons name="sparkles" size={15} color={lp.onAccent} />
                <Text style={{ fontFamily: lp.monoFont, fontSize: 11, color: lp.onAccent }}>PHÂN TÍCH AI</Text>
              </>
            )}
          </Pressable>
        </View>

        {notice ? (
          <Text style={[styles.noticeTxt, { fontFamily: lp.bodyFont, color: lp.ink, backgroundColor: lp.surfaceAlt, borderColor: lp.accent3 }]}>
            {notice}
          </Text>
        ) : null}
      </LayoutCard>

      {/* Session Title + Live KPIs */}
      <GlassCard variant="dark" radius={22} contentStyle={{ padding: 13, gap: 10 }}>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <TextInput
            value={sessionTitle}
            onChangeText={setSessionTitle}
            placeholder="Tên buổi tập..."
            placeholderTextColor="#7D7B73"
            style={[styles.sessionTitleInput, { flex: 1, minWidth: 0 }]}
          />
          <View style={styles.durBox}>
            <TextInput
              value={durationMin}
              onChangeText={setDurationMin}
              keyboardType="number-pad"
              style={styles.durInput}
            />
            <Text style={{ fontFamily: MONO, fontSize: 9, color: '#8E8C84' }}>phút</Text>
          </View>
        </View>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
          {isPureCardio ? (
            <>
              <View>
                <Text style={styles.kpiLbl}>THỜI GIAN CARDIO</Text>
                <Text style={styles.kpiVal}>{cardioStats.totalMin} phút</Text>
              </View>
              <View>
                <Text style={styles.kpiLbl}>CỰ LY</Text>
                <Text style={styles.kpiVal}>{cardioStats.totalKm} km</Text>
              </View>
              <View style={{ alignItems: 'flex-end' }}>
                <Text style={styles.kpiLbl}>ĐỐT DỰ KIẾN</Text>
                <Text style={[styles.kpiVal, { color: '#D4FF00' }]}>+{estimatedCals} kcal</Text>
              </View>
            </>
          ) : (
            <>
              <View>
                <Text style={styles.kpiLbl}>VOLUME</Text>
                <Text style={styles.kpiVal}>
                  {totalVolume.toLocaleString('vi-VN')} kg
                  {cardioStats.count > 0 && cardioStats.totalKm > 0
                    ? ` · ${cardioStats.totalKm}km`
                    : ''}
                </Text>
              </View>
              <View>
                <Text style={styles.kpiLbl}>ĐỐT DỰ KIẾN</Text>
                <Text style={[styles.kpiVal, { color: '#D4FF00' }]}>+{estimatedCals} kcal</Text>
              </View>
              <View style={{ alignItems: 'flex-end' }}>
                <Text style={styles.kpiLbl}>KỶ LỤC MỚI</Text>
                <Text style={[styles.kpiVal, { color: prCount > 0 ? '#FF6B5B' : '#A2A29B' }]}>
                  {prCount} PR
                </Text>
              </View>
            </>
          )}
        </View>
      </GlassCard>

      {/* Workout Photo Picker (replaces default gym icon in FIELD LOG & Day Dossier) */}
      <LayoutCard contentStyle={{ padding: 12, gap: 10 }} routeColor={lp.accent2}>
        <View style={styles.photoPickerRow}>
          <Pressable
            onPress={() => pickWorkoutPhoto(true)}
            style={[
              styles.photoPreviewBox,
              {
                borderRadius: lp.innerRadius,
                backgroundColor: lp.oledBg,
                borderColor: lp.border,
              },
            ]}
          >
            {photoUri ? (
              <EntryVisual
                entry={{
                  id: `str-preview-${selectedDate}`,
                  type: 'workout',
                  date: selectedDate,
                  createdAt: new Date().toISOString(),
                  title: sessionTitle || 'Buổi tập',
                  photoUri,
                }}
                style={styles.photoFill}
                emojiSize={26}
              />
            ) : (
              <View style={{ alignItems: 'center', gap: 3 }}>
                <Ionicons name="camera-outline" size={22} color={lp.accent2} />
                <Text style={{ fontFamily: MONO, fontSize: 8, color: '#D8D6CC' }}>
                  ẢNH TẬP
                </Text>
              </View>
            )}
          </Pressable>

          <View style={{ flex: 1, gap: 7 }}>
            <Text style={[styles.microLbl, { fontFamily: lp.monoFont, color: lp.muted }]}>
              ẢNH BUỔI TẬP (HIỂN THỊ TRÊN NHẬT KÝ & FIELD LOG)
            </Text>
            <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap' }}>
              <Pressable
                onPress={() => pickWorkoutPhoto(true)}
                style={[
                  styles.photoActBtn,
                  { backgroundColor: lp.accent, borderRadius: lp.chipRadius },
                ]}
              >
                <Ionicons name="camera" size={13} color={lp.onAccent} />
                <Text style={{ fontFamily: lp.monoFont, fontSize: 9.5, color: lp.onAccent }}>
                  CHỤP
                </Text>
              </Pressable>
              <Pressable
                onPress={() => pickWorkoutPhoto(false)}
                style={[
                  styles.photoActBtn,
                  {
                    backgroundColor: lp.surfaceAlt,
                    borderWidth: 1,
                    borderColor: lp.border,
                    borderRadius: lp.chipRadius,
                  },
                ]}
              >
                <Ionicons name="images-outline" size={13} color={lp.ink} />
                <Text style={{ fontFamily: lp.monoFont, fontSize: 9.5, color: lp.ink }}>
                  CHỌN ẢNH
                </Text>
              </Pressable>
              {photoUri ? (
                <Pressable
                  onPress={() => {
                    Haptics.selectionAsync();
                    setPhotoUri(undefined);
                    setPhotoBase64(undefined);
                  }}
                  style={[
                    styles.photoActBtn,
                    {
                      backgroundColor: lp.surfaceAlt,
                      borderWidth: 1,
                      borderColor: lp.danger,
                      borderRadius: lp.chipRadius,
                    },
                  ]}
                >
                  <Ionicons name="trash-outline" size={13} color={lp.danger} />
                  <Text style={{ fontFamily: lp.monoFont, fontSize: 9.5, color: lp.danger }}>
                    XÓA
                  </Text>
                </Pressable>
              ) : null}
            </View>
            <Text style={{ fontFamily: lp.bodyFont, fontSize: 10.5, color: lp.tertiary }}>
              {photoUri
                ? 'Đã gắn ảnh — lưu buổi tập để đồng bộ lên FIELD LOG & Nhật ký.'
                : 'Không bắt buộc; khi gắn ảnh sẽ thay cho icon gym mặc định.'}
            </Text>
          </View>
        </View>
      </LayoutCard>

      {/* Exercise Cards */}
      {exercises.map((ex, exIdx) => {
        const def = catalog.find((c) => c.id === ex.exerciseId);
        const cardioMode = isCardioExercise(ex, catalog);
        const muscle = def
          ? MUSCLE_META[def.muscleGroup]
          : cardioMode
          ? MUSCLE_META.cardio
          : MUSCLE_META.other;
        const hist = getExerciseHistory(ex.exerciseId, sessions, existing?.id);
        const exVol = cardioMode ? 0 : computeExerciseVolume(ex.sets);
        const maxRm = cardioMode
          ? 0
          : Math.max(0, ...ex.sets.map((s) => estimate1RM(s.weightKg, s.reps)));
        const hasPR = !cardioMode && maxRm > 0 && hist.best1RM > 0 && maxRm > hist.best1RM;
        const cardio = ex.cardio ?? defaultCardioMetrics();
        const autoCardioKcal = estimateCardioCalories(ex.exerciseId, {
          ...cardio,
          caloriesBurned: undefined,
        });
        const paceHint = getCardioPaceHint(ex.exerciseId);

        return (
          <LayoutCard
            key={ex.draftId}
            contentStyle={{ padding: 13, gap: 9 }}
            routeColor={muscle.color}
          >
            <View style={styles.rowBetween}>
              <Pressable
                style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8 }}
                onPress={() => {
                  setPickerTargetIdx(exIdx);
                  setPickerRawQuery(ex.rawInput || ex.name);
                  setPickerCandidates(ex.candidates ?? []);
                  setPickerOpen(true);
                }}
              >
                <View style={[styles.muscleBar, { backgroundColor: muscle.color }]} />
                <View style={{ flex: 1 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                    <Text style={[styles.exTitle, { fontFamily: lp.cardTitleFont, color: lp.ink }]} numberOfLines={1}>
                      {ex.name}
                    </Text>
                    {cardioMode && (
                      <View style={[styles.cardioPill, { backgroundColor: lp.surfaceAlt, borderColor: muscle.color }]}>
                        <Text style={{ fontFamily: lp.monoFont, fontSize: 8.5, color: lp.ink }}>CARDIO</Text>
                      </View>
                    )}
                    {hasPR && (
                      <View style={styles.prBadge}>
                        <Text style={{ fontFamily: MONO, fontSize: 8.5, color: '#111111' }}>NEW PR!</Text>
                      </View>
                    )}
                  </View>
                  <Text style={[styles.exSub, { fontFamily: lp.monoFont, color: lp.muted }]}>
                    {cardioMode
                      ? formatCardioSummary(ex.exerciseId, cardio)
                      : `${muscle.label} · Vol ${exVol.toLocaleString('vi-VN')}kg · 1RM ~${maxRm}kg`}
                  </Text>
                </View>
              </Pressable>
              <Pressable
                onPress={() => setExercises((prev) => prev.filter((_, i) => i !== exIdx))}
                hitSlop={8}
              >
                <Ionicons name="trash-outline" size={17} color={lp.tertiary} />
              </Pressable>
            </View>

            {/* Confirm canonicalization warning */}
            {ex.needsConfirmation && (
              <Pressable
                onPress={() => {
                  setPickerTargetIdx(exIdx);
                  setPickerRawQuery(ex.rawInput || ex.name);
                  setPickerCandidates(ex.candidates ?? []);
                  setPickerOpen(true);
                }}
                style={[styles.confirmBanner, { borderColor: '#D97706' }]}
              >
                <Ionicons name="help-circle-outline" size={15} color="#D97706" />
                <Text style={{ fontFamily: lp.monoFont, fontSize: 9.5, color: lp.ink, flex: 1 }}>
                  "{ex.rawInput}" — chạm để xác nhận bài chuẩn & nhớ alias
                </Text>
              </Pressable>
            )}

            {/* Progressive overload / previous cardio hint */}
            {cardioMode && hist.lastCardio && (
              <Text style={{ fontFamily: lp.monoFont, fontSize: 9.5, color: lp.accent3 }}>
                ↗ Lần trước ({hist.lastDate?.slice(5)}): {hist.lastCardio.durationMin ?? 0}p
                {hist.lastCardio.distanceKm ? ` · ${hist.lastCardio.distanceKm} km` : ''}
                {hist.lastCardio.pace ? ` · ${hist.lastCardio.pace}` : ''}
                {hist.lastCardio.avgHr ? ` · ${hist.lastCardio.avgHr} bpm` : ''}
              </Text>
            )}
            {!cardioMode && hist.lastSets.length > 0 && (() => {
              const overload = suggestProgressiveOverload(hist.lastSets, def?.equipment);
              return (
                <Pressable
                  onPress={() => {
                    if (!overload) return;
                    Haptics.selectionAsync();
                    playSound('tap');
                    setExercises((prev) =>
                      prev.map((it, idx) =>
                        idx === exIdx
                          ? {
                              ...it,
                              sets: it.sets.map((st) =>
                                st.completed
                                  ? st
                                  : { ...st, weightKg: overload.weightKg, reps: overload.reps }
                              ),
                            }
                          : it
                      )
                    );
                  }}
                >
                  <Text style={{ fontFamily: lp.monoFont, fontSize: 9.5, color: lp.accent3 }}>
                    ↗ Lần trước ({hist.lastDate?.slice(5)}): {hist.lastSets[0].weightKg}kg×{hist.lastSets[0].reps}
                    {overload ? ` · ${overload.headline}` : ` · 1RM ${hist.best1RM}kg`}
                  </Text>
                </Pressable>
              );
            })()}

            {cardioMode ? (
              <View style={{ gap: 8 }}>
                {/* Row 1: Duration | Distance | Pace */}
                <View style={styles.cardioRow}>
                  <View style={styles.cardioField}>
                    <Text style={[styles.cardioLbl, { fontFamily: lp.monoFont, color: lp.muted }]}>
                      THỜI GIAN (P)
                    </Text>
                    <DecimalDraftInput
                      integer
                      value={cardio.durationMin}
                      placeholder="30"
                      placeholderTextColor={lp.tertiary}
                      onChangeNumber={(v) => updateCardio(exIdx, { durationMin: v })}
                      style={[
                        styles.setInputBase,
                        styles.cardioInput,
                        { backgroundColor: lp.surfaceAlt, borderColor: lp.border, color: lp.ink, fontFamily: lp.monoFont },
                      ]}
                    />
                  </View>
                  <View style={styles.cardioField}>
                    <Text style={[styles.cardioLbl, { fontFamily: lp.monoFont, color: lp.muted }]}>
                      CỰ LY (KM)
                    </Text>
                    <DecimalDraftInput
                      value={cardio.distanceKm}
                      placeholder="5.0"
                      placeholderTextColor={lp.tertiary}
                      onChangeNumber={(v) => updateCardio(exIdx, { distanceKm: v })}
                      style={[
                        styles.setInputBase,
                        styles.cardioInput,
                        { backgroundColor: lp.surfaceAlt, borderColor: lp.border, color: lp.ink, fontFamily: lp.monoFont },
                      ]}
                    />
                  </View>
                  <View style={[styles.cardioField, { flex: 1.2 }]}>
                    <Text style={[styles.cardioLbl, { fontFamily: lp.monoFont, color: lp.muted }]}>
                      PACE
                    </Text>
                    <TextInput
                      value={cardio.pace ?? ''}
                      placeholder={paceHint}
                      placeholderTextColor={lp.tertiary}
                      onChangeText={(v) => updateCardio(exIdx, { pace: v })}
                      style={[
                        styles.setInputBase,
                        styles.cardioInput,
                        { backgroundColor: lp.surfaceAlt, borderColor: lp.border, color: lp.ink, fontFamily: lp.monoFont },
                      ]}
                    />
                  </View>
                </View>

                {/* Row 2: Avg HR | Calories | Done Toggle */}
                <View style={[styles.cardioRow, { alignItems: 'flex-end' }]}>
                  <View style={styles.cardioField}>
                    <Text style={[styles.cardioLbl, { fontFamily: lp.monoFont, color: lp.muted }]}>
                      HR TB (BPM)
                    </Text>
                    <DecimalDraftInput
                      integer
                      value={cardio.avgHr}
                      placeholder="148"
                      placeholderTextColor={lp.tertiary}
                      onChangeNumber={(v) =>
                        updateCardio(exIdx, { avgHr: v ? Math.min(230, v) : undefined })
                      }
                      style={[
                        styles.setInputBase,
                        styles.cardioInput,
                        { backgroundColor: lp.surfaceAlt, borderColor: lp.border, color: lp.ink, fontFamily: lp.monoFont },
                      ]}
                    />
                  </View>
                  <View style={styles.cardioField}>
                    <Text style={[styles.cardioLbl, { fontFamily: lp.monoFont, color: lp.muted }]}>
                      CALO (KCAL)
                    </Text>
                    <DecimalDraftInput
                      integer
                      value={cardio.caloriesBurned}
                      placeholder={autoCardioKcal > 0 ? `~${autoCardioKcal}` : '0'}
                      placeholderTextColor={lp.tertiary}
                      onChangeNumber={(v) => updateCardio(exIdx, { caloriesBurned: v })}
                      style={[
                        styles.setInputBase,
                        styles.cardioInput,
                        { backgroundColor: lp.surfaceAlt, borderColor: lp.border, color: lp.ink, fontFamily: lp.monoFont },
                      ]}
                    />
                  </View>
                  <Pressable
                    onPress={() => toggleCheckCardio(exIdx)}
                    style={[
                      styles.cardioDoneBtn,
                      {
                        backgroundColor: cardio.completed ? lp.accent2 : lp.surfaceAlt,
                        borderColor: cardio.completed ? 'transparent' : lp.border,
                        borderRadius: lp.inputRadius,
                      },
                    ]}
                  >
                    <Ionicons
                      name="checkmark"
                      size={16}
                      color={cardio.completed ? lp.onAccent2 : lp.ink}
                    />
                    <Text
                      style={{
                        fontFamily: lp.monoFont,
                        fontSize: 10,
                        color: cardio.completed ? lp.onAccent2 : lp.ink,
                      }}
                    >
                      {cardio.completed ? 'XONG' : 'ĐÁNH DẤU'}
                    </Text>
                  </Pressable>
                </View>

                <Text style={{ fontFamily: lp.bodyFont, fontSize: 11, color: lp.muted }}>
                  Bỏ trống ô Calo để Vault tự ước tính (~{autoCardioKcal} kcal) theo môn & thời gian/cự ly.
                </Text>
              </View>
            ) : (
              <>
                {/* Sets Header — tap KG to open Plate Calculator & Auto Warm-up Ramp! */}
                <View style={styles.setHeaderRow}>
                  <Text style={[styles.setColLbl, { width: 28, color: lp.tertiary, fontFamily: lp.monoFont }]}>SET</Text>
                  <Pressable
                    onPress={() => openPlateCalcFor(exIdx)}
                    style={{ flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 3 }}
                    hitSlop={6}
                  >
                    <Text style={[styles.setColLbl, { color: lp.accent3, fontFamily: lp.monoFont }]}>
                      KG · ĐĨA
                    </Text>
                    <Ionicons name="calculator-outline" size={11} color={lp.accent3} />
                  </Pressable>
                  <Text style={[styles.setColLbl, { flex: 1, minWidth: 0, textAlign: 'center', color: lp.tertiary, fontFamily: lp.monoFont }]}>REPS</Text>
                  <Text style={[styles.setColLbl, { width: 48, flexShrink: 0, textAlign: 'center', color: lp.tertiary, fontFamily: lp.monoFont }]}>RPE</Text>
                  <Text style={[styles.setColLbl, { width: 34, flexShrink: 0, textAlign: 'center', color: lp.tertiary, fontFamily: lp.monoFont }]}>✓</Text>
                </View>

                {ex.sets.map((st, setIdx) => (
                  <View key={st.id} style={styles.setRow}>
                    <Text style={[styles.setIdxTxt, { color: lp.muted, fontFamily: lp.monoFont }]}>{setIdx + 1}</Text>
                    <DecimalDraftInput
                      value={st.weightKg > 0 ? st.weightKg : undefined}
                      placeholder="0"
                      placeholderTextColor={lp.tertiary}
                      onChangeNumber={(v) => updateSet(exIdx, setIdx, { weightKg: v ?? 0 })}
                      style={[
                        styles.setInputBase,
                        styles.setInputFlex,
                        { backgroundColor: lp.surfaceAlt, borderColor: lp.border, color: lp.ink, fontFamily: lp.monoFont },
                      ]}
                    />
                    <TextInput
                      value={String(st.reps)}
                      keyboardType="number-pad"
                      onChangeText={(v) =>
                        updateSet(exIdx, setIdx, { reps: Math.max(0, Number(v) || 0) })
                      }
                      style={[
                        styles.setInputBase,
                        styles.setInputFlex,
                        { backgroundColor: lp.surfaceAlt, borderColor: lp.border, color: lp.ink, fontFamily: lp.monoFont },
                      ]}
                    />
                    <DecimalDraftInput
                      value={st.rpe}
                      placeholder="-"
                      placeholderTextColor={lp.tertiary}
                      onChangeNumber={(v) =>
                        updateSet(exIdx, setIdx, {
                          rpe: v ? Math.min(10, v) : undefined,
                        })
                      }
                      style={[
                        styles.setInputBase,
                        styles.setInputRpe,
                        { backgroundColor: lp.surfaceAlt, borderColor: lp.border, color: lp.ink, fontFamily: lp.monoFont },
                      ]}
                    />
                    <Pressable
                      onPress={() => toggleCheckSet(exIdx, setIdx)}
                      style={[
                        styles.checkBtn,
                        {
                          backgroundColor: st.completed ? lp.accent2 : lp.surfaceAlt,
                          borderColor: st.completed ? 'transparent' : lp.border,
                        },
                      ]}
                    >
                      <Ionicons name="checkmark" size={16} color={st.completed ? lp.onAccent2 : lp.tertiary} />
                    </Pressable>
                  </View>
                ))}

                <View style={{ flexDirection: 'row', gap: 8 }}>
                  <Pressable
                    onPress={() => {
                      const last = ex.sets[ex.sets.length - 1];
                      setExercises((prev) =>
                        prev.map((it, i) =>
                          i === exIdx
                            ? { ...it, sets: [...it.sets, makeSet(last?.weightKg ?? 0, last?.reps ?? 10)] }
                            : it
                        )
                      );
                    }}
                    style={[styles.miniActBtn, { backgroundColor: lp.surfaceAlt, borderColor: lp.border }]}
                  >
                    <Text style={{ fontFamily: lp.monoFont, fontSize: 10, color: lp.ink }}>+ THÊM HIỆP</Text>
                  </Pressable>
                  {ex.sets.length > 1 && (
                    <Pressable
                      onPress={() =>
                        setExercises((prev) =>
                          prev.map((it, i) =>
                            i === exIdx ? { ...it, sets: it.sets.slice(0, -1) } : it
                          )
                        )
                      }
                      style={[styles.miniActBtn, { backgroundColor: lp.surfaceAlt, borderColor: lp.border }]}
                    >
                      <Text style={{ fontFamily: lp.monoFont, fontSize: 10, color: lp.muted }}>− BỚT</Text>
                    </Pressable>
                  )}
                </View>
              </>
            )}
          </LayoutCard>
        );
      })}

      {/* Add Exercise + Save Session */}
      <Pressable
        onPress={() => {
          setPickerTargetIdx(null);
          setPickerRawQuery('');
          setPickerCandidates([]);
          setPickerOpen(true);
        }}
        style={[styles.addExBtn, { backgroundColor: lp.surfaceAlt, borderColor: lp.border, borderRadius: lp.buttonRadius }]}
      >
        <Ionicons name="add" size={18} color={lp.ink} />
        <Text style={{ fontFamily: lp.monoFont, fontSize: 11.5, color: lp.ink }}>
          THÊM BÀI TẬP TỪ DANH MỤC ({catalog.length})
        </Text>
      </Pressable>

      <Pressable
        onPress={handleSaveSession}
        style={[styles.saveBtn, { backgroundColor: lp.accent, borderColor: 'transparent', borderRadius: lp.buttonRadius }]}
      >
        <Ionicons name="checkmark-circle" size={18} color={lp.onAccent} />
        <Text style={{ fontFamily: lp.monoFont, fontSize: 12.5, color: lp.onAccent }}>
          {savedFlag
            ? 'ĐÃ LƯU & ĐỒNG BỘ +CALO ✓'
            : `LƯU BUỔI TẬP (+${estimatedCals} KCAL VÀO NGÀY)`}
        </Text>
      </Pressable>
        </>
      )}
      </DirectionalSlideView>

      <WorkoutCoachModal
        visible={coachOpen}
        catalog={catalog}
        workoutPlan={workoutPlan}
        coachMemory={coachMemory}
        muscleSummary={muscleSummary}
        apiKey={apiKey}
        onClose={() => setCoachOpen(false)}
        onApplyPlan={(nextPlan) => {
          onSavePlan(nextPlan);
        }}
        onAddExercisesToCatalog={(defs) => {
          const existingIds = new Set(catalog.map((c) => c.id));
          const toAdd = defs.filter((d) => !existingIds.has(d.id));
          if (toAdd.length > 0) {
            onUpdateCatalog([...catalog, ...toAdd]);
          }
        }}
        onApplyExercisesToDay={(weekday, exerciseIds, mode, noteAppend) => {
          const nextPlan = mergeClipExercisesIntoDay(
            workoutPlan,
            weekday,
            exerciseIds,
            mode,
            noteAppend
          );
          onSavePlan(nextPlan);
          setPeekWeekday(weekday);
        }}
        onAddExerciseToToday={(exId) => {
          const def = catalog.find((c) => c.id === exId);
          if (!def) return;
          setSubTab(def.muscleGroup === 'cardio' ? 'cardio' : 'strength');
          const hist = getExerciseHistory(def.id, sessions, existing?.id);
          setExercises((prev) => [
            ...prev,
            def.muscleGroup === 'cardio'
              ? {
                  draftId: makeDraftId(),
                  exerciseId: def.id,
                  name: def.canonicalName,
                  sets: [],
                  cardio: defaultCardioMetrics(hist.lastCardio),
                }
              : {
                  draftId: makeDraftId(),
                  exerciseId: def.id,
                  name: def.canonicalName,
                  sets:
                    hist.lastSets.length > 0
                      ? hist.lastSets.slice(0, 3).map((s) => makeSet(s.weightKg, s.reps))
                      : [makeSet(0, 10), makeSet(0, 10), makeSet(0, 10)],
                },
          ]);
          setCoachOpen(false);
        }}
        onSaveMemoryFact={onSaveCoachMemoryFact}
      />

      <ExercisePickerModal
        visible={pickerOpen}
        rawQuery={pickerRawQuery}
        candidates={pickerCandidates}
        catalog={catalog}
        onClose={() => setPickerOpen(false)}
        onSelect={handleConfirmExercise}
        onCreateCustom={handleCreateCustom}
      />

      <WeeklySplitModal
        visible={splitOpen}
        plan={workoutPlan}
        catalog={catalog}
        apiKey={apiKey}
        initialFocusDay={peekWeekday}
        onClose={() => setSplitOpen(false)}
        onSave={onSavePlan}
        onUpdateCatalog={onUpdateCatalog}
      />

      <PlateWarmupModal
        visible={plateModalOpen}
        exerciseName={exercises[plateTargetIdx]?.name ?? 'Tính đĩa tạ'}
        initialWeightKg={
          exercises[plateTargetIdx]?.sets.find((s) => s.weightKg > 0)?.weightKg ?? 60
        }
        onClose={() => setPlateModalOpen(false)}
        onApplyWeight={handleApplyPlateWeight}
        onInsertWarmups={handleInsertWarmups}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  microLbl: { fontFamily: MONO, fontSize: 9.5, letterSpacing: 0.7 },
  planTitle: { fontFamily: DISPLAY, fontSize: 16, marginTop: 2 },
  planEditBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  loadSplitBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    borderWidth: 1.2,
    borderRadius: 14,
    paddingVertical: 9,
  },
  recPill: { backgroundColor: '#E63946', paddingHorizontal: 8, paddingVertical: 2, borderRadius: 999 },
  aiTextBox: {
    borderWidth: 1.2,
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 10,
    minHeight: 62,
    fontFamily: SANS,
    fontSize: 13.5,
    textAlignVertical: 'top',
  },
  voiceBtn: {
    flex: 0.9,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    borderWidth: 1.2,
    borderRadius: 14,
    paddingVertical: 11,
  },
  parseBtn: {
    flex: 1.1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    borderRadius: 14,
    paddingVertical: 11,
  },
  noticeTxt: { fontFamily: SANS, fontSize: 12, borderWidth: 1, borderRadius: 12, paddingHorizontal: 10, paddingVertical: 7 },
  clearInputBtn: { position: 'absolute', top: 8, right: 8 },
  photoPickerRow: { flexDirection: 'row', alignItems: 'center', gap: 11 },
  photoPreviewBox: {
    width: 78,
    height: 78,
    overflow: 'hidden',
    borderWidth: 1.2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  photoFill: { width: 78, height: 78 },
  photoActBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },

  sessionTitleInput: { fontFamily: DISPLAY, fontSize: 17, color: '#F7F6F0', padding: 0 },
  durBox: { flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: 'rgba(255,255,255,0.1)', paddingHorizontal: 10, paddingVertical: 5, borderRadius: 10 },
  durInput: { fontFamily: MONO, fontSize: 13, color: '#FFFFFF', minWidth: 28, textAlign: 'right', padding: 0 },
  kpiLbl: { fontFamily: MONO, fontSize: 8.5, color: '#8E8C84' },
  kpiVal: { fontFamily: MONO, fontSize: 14, color: '#FFFFFF', marginTop: 1, fontVariant: ['tabular-nums'] },

  restCard: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 14, paddingVertical: 10 },
  restDigits: { fontFamily: MONO, fontSize: 24, color: '#FFFFFF', fontVariant: ['tabular-nums'] },
  restChip: { backgroundColor: 'rgba(255,255,255,0.12)', paddingHorizontal: 10, paddingVertical: 6, borderRadius: 999 },

  muscleBar: { width: 5, height: 32, borderRadius: 3 },
  exTitle: { fontFamily: SANS_BOLD, fontSize: 14.5 },
  exSub: { fontFamily: MONO, fontSize: 9.5, marginTop: 1 },
  prBadge: { backgroundColor: '#D4FF00', paddingHorizontal: 6, paddingVertical: 2, borderRadius: 999 },
  cardioPill: { borderWidth: 1, paddingHorizontal: 6, paddingVertical: 1.5, borderRadius: 999 },
  confirmBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderWidth: 1,
    backgroundColor: 'rgba(245,158,11,0.14)',
    borderRadius: 12,
    paddingHorizontal: 10,
    paddingVertical: 7,
  },
  cardioRow: { flexDirection: 'row', gap: 7 },
  cardioField: { flex: 1, minWidth: 0, gap: 4 },
  cardioLbl: { fontFamily: MONO, fontSize: 8.5, letterSpacing: 0.4 },
  cardioInput: { width: '100%' as const, minWidth: 0, paddingHorizontal: 8, paddingVertical: 8 },
  cardioDoneBtn: {
    flex: 1.05,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    borderWidth: 1.2,
    paddingVertical: 9,
    minHeight: 37,
  },
  setHeaderRow: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 2 },
  setColLbl: { fontFamily: MONO, fontSize: 9 },
  setRow: { flexDirection: 'row', alignItems: 'center', gap: 6, width: '100%' },
  setIdxTxt: { fontFamily: MONO, fontSize: 11, width: 28, textAlign: 'center', flexShrink: 0 },
  setInputBase: {
    borderWidth: 1,
    borderRadius: 10,
    paddingVertical: 7,
    paddingHorizontal: 4,
    textAlign: 'center',
    fontFamily: MONO,
    fontSize: 13,
    fontVariant: ['tabular-nums'],
  },
  setInputFlex: {
    flex: 1,
    minWidth: 0,
  },
  setInputRpe: {
    width: 48,
    minWidth: 0,
    flexShrink: 0,
  },
  checkBtn: { width: 34, height: 34, flexShrink: 0, borderRadius: 10, borderWidth: 1.2, alignItems: 'center', justifyContent: 'center' },
  miniActBtn: { flex: 1, alignItems: 'center', paddingVertical: 7, borderWidth: 1, borderRadius: 10 },
  addExBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, borderWidth: 1.2, borderStyle: 'dashed', borderRadius: 18, paddingVertical: 12 },
  saveBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7, borderWidth: 1.5, borderRadius: 20, paddingVertical: 14 },
});
