import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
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
import { Directory, File, Paths } from 'expo-file-system';
import * as Haptics from 'expo-haptics';
import { Ionicons } from '@expo/vector-icons';
import {
  MEAL_META,
  MOOD_META,
  SPORT_META,
  type EntryType,
  type LogEntry,
  type MealCategory,
  type MoodType,
  type SportType,
} from '../types';
import { estimateMealWithAI, estimateWorkoutWithAI } from '../lib/aiService';
import { COLORS, useTheme } from '../theme';
import { animateLayout } from './AppleMotion';
import { useLayout } from '../lib/layoutContext';

interface CaptureModalProps {
  visible: boolean;
  initialType: EntryType;
  editingEntry?: LogEntry | null;
  dateKey: string;
  apiKey: string;
  onClose: () => void;
  onSave: (entry: LogEntry, photoBase64?: string) => void;
}

/** Copy an ephemeral ImagePicker cache file into permanent Documents storage on native devices. */
function persistPhotoToDocuments(tempUri: string, entryId: string): string {
  if (Platform.OS === 'web' || !tempUri || /^https?:\/\//i.test(tempUri) || /^data:/i.test(tempUri)) {
    return tempUri;
  }
  try {
    const dir = new Directory(Paths.document, 'lumi-photos');
    if (!dir.exists) {
      dir.create({ intermediates: true });
    }
    const src = new File(tempUri);
    const dst = new File(dir, `${entryId}.jpg`);
    if (dst.exists) dst.delete();
    src.copy(dst);
    return dst.uri;
  } catch {
    return tempUri;
  }
}

export const CaptureModal: React.FC<CaptureModalProps> = ({
  visible,
  initialType,
  editingEntry,
  dateKey,
  apiKey,
  onClose,
  onSave,
}) => {
  const { theme } = useTheme();
  const lp = useLayout();
  const tc = theme.colors;
  const [type, setType] = useState<EntryType>(initialType);
  const [title, setTitle] = useState('');
  const [portionDescription, setPortionDescription] = useState('');
  const [note, setNote] = useState('');
  const [location, setLocation] = useState('');
  const [mood, setMood] = useState<MoodType>('happy');
  const [mealCategory, setMealCategory] = useState<MealCategory>('lunch');
  const [calories, setCalories] = useState('450');
  const [protein, setProtein] = useState('25');
  const [carbs, setCarbs] = useState('50');
  const [fat, setFat] = useState('14');
  // Workout fields
  const [sport, setSport] = useState<SportType>('run');
  const [durationMin, setDurationMin] = useState('40');
  const [distanceKm, setDistanceKm] = useState('');
  const [pace, setPace] = useState('');
  const [avgHr, setAvgHr] = useState('');
  const [maxHr, setMaxHr] = useState('');
  const [caloriesBurned, setCaloriesBurned] = useState('320');
  const [workoutSource, setWorkoutSource] = useState<'manual' | 'ai'>('manual');
  const [photoUri, setPhotoUri] = useState<string | undefined>();
  const [photoBase64, setPhotoBase64] = useState<string | undefined>();
  const [aiEstimated, setAiEstimated] = useState(false);
  const [titleFromAI, setTitleFromAI] = useState(false);
  const [estimating, setEstimating] = useState(false);
  const [notice, setNotice] = useState('');

  useEffect(() => {
    if (!visible) return;
    if (editingEntry) {
      setType(editingEntry.type);
      setTitle(editingEntry.title);
      setPortionDescription(editingEntry.portionDescription ?? '');
      setNote(editingEntry.note ?? '');
      setLocation(editingEntry.location ?? '');
      setMood(editingEntry.mood ?? 'happy');
      setMealCategory(editingEntry.mealCategory ?? 'lunch');
      setCalories(String(editingEntry.calories ?? 0));
      setProtein(String(editingEntry.macros?.protein ?? 0));
      setCarbs(String(editingEntry.macros?.carbs ?? 0));
      setFat(String(editingEntry.macros?.fat ?? 0));
      setSport(editingEntry.workout?.sport ?? 'run');
      setDurationMin(String(editingEntry.workout?.durationMin ?? 40));
      setDistanceKm(
        editingEntry.workout?.distanceKm ? String(editingEntry.workout.distanceKm) : ''
      );
      setPace(editingEntry.workout?.pace ?? '');
      setAvgHr(editingEntry.workout?.avgHr ? String(editingEntry.workout.avgHr) : '');
      setMaxHr(editingEntry.workout?.maxHr ? String(editingEntry.workout.maxHr) : '');
      setCaloriesBurned(
        String(editingEntry.workout?.caloriesBurned ?? editingEntry.calories ?? 300)
      );
      setWorkoutSource(editingEntry.workout?.source === 'ai' ? 'ai' : 'manual');
      setPhotoUri(editingEntry.photoUri);
      setPhotoBase64(undefined);
      setAiEstimated(Boolean(editingEntry.aiEstimated));
      setTitleFromAI(false);
      setNotice('Đang ở chế độ chỉnh sửa — lưu sẽ giữ nguyên ngày & giờ gốc.');
      return;
    }
    setType(initialType);
    setTitle('');
    setPortionDescription('');
    setNote('');
    setLocation('');
    setMood('happy');
    const h = new Date().getHours();
    setMealCategory(h < 10 ? 'breakfast' : h < 14 ? 'lunch' : h < 17 ? 'snack' : 'dinner');
    setCalories('450');
    setProtein('25');
    setCarbs('50');
    setFat('14');
    setSport('run');
    setDurationMin('40');
    setDistanceKm('');
    setPace('');
    setAvgHr('');
    setMaxHr('');
    setCaloriesBurned('320');
    setWorkoutSource('manual');
    setPhotoUri(undefined);
    setPhotoBase64(undefined);
    setAiEstimated(false);
    setTitleFromAI(false);
    setNotice('');
  }, [visible, initialType, editingEntry]);

  const pickPhoto = async (fromCamera: boolean) => {
    Haptics.selectionAsync();
    if (fromCamera) {
      const perm = await ImagePicker.requestCameraPermissionsAsync();
      if (!perm.granted) {
        Alert.alert(
          'Cần quyền camera',
          'Hãy cho phép Lumi dùng camera trong Cài đặt iPhone để chụp ảnh.'
        );
        return;
      }
      const res = await ImagePicker.launchCameraAsync({
        allowsEditing: true,
        aspect: [1, 1],
        quality: 0.72,
        base64: true,
      });
      if (!res.canceled && res.assets[0]) {
        setPhotoUri(res.assets[0].uri);
        setPhotoBase64(res.assets[0].base64 ?? undefined);
        // Reset previous AI-estimated dish name & notice so retaking a photo starts fresh
        if (titleFromAI || aiEstimated) {
          setTitle('');
          setTitleFromAI(false);
        }
        setAiEstimated(false);
        setNotice('');
      }
    } else {
      const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!perm.granted) {
        Alert.alert(
          'Cần quyền thư viện ảnh',
          'Hãy cho phép Lumi truy cập ảnh trong Cài đặt iPhone.'
        );
        return;
      }
      const res = await ImagePicker.launchImageLibraryAsync({
        allowsEditing: true,
        aspect: [1, 1],
        quality: 0.72,
        base64: true,
      });
      if (!res.canceled && res.assets[0]) {
        setPhotoUri(res.assets[0].uri);
        setPhotoBase64(res.assets[0].base64 ?? undefined);
        if (titleFromAI || aiEstimated) {
          setTitle('');
          setTitleFromAI(false);
        }
        setAiEstimated(false);
        setNotice('');
      }
    }
  };

  const handleAIEstimate = async () => {
    if (!title.trim() && !portionDescription.trim() && !photoBase64) {
      setNotice('Hãy nhập tên món, mô tả định lượng hoặc chụp ảnh trước nhé.');
      return;
    }
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setEstimating(true);
    setNotice('');
    try {
      const res = await estimateMealWithAI({
        title,
        description: portionDescription,
        imageBase64: photoBase64,
        mimeType: 'image/jpeg',
        apiKey,
      });
      // In image-estimation mode (no explicit portion description) or when title came from AI,
      // always update the dish name to match the newly analyzed photo.
      const shouldReplaceTitle =
        !title.trim() || titleFromAI || (!portionDescription.trim() && Boolean(photoBase64));
      if (shouldReplaceTitle) {
        setTitle(res.title);
        setTitleFromAI(true);
      }
      setCalories(String(res.calories));
      setProtein(String(res.protein));
      setCarbs(String(res.carbs));
      setFat(String(res.fat));
      setAiEstimated(res.usedLiveAI);
      setNotice(res.note);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'Không ước lượng được lúc này.');
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
    } finally {
      setEstimating(false);
    }
  };

  const handleAIWorkout = async () => {
    if (!title.trim() && !note.trim() && !photoBase64) {
      setNotice('Hãy nhập ghi chú hoặc chụp ảnh màn hình Garmin / Strava trước nhé.');
      return;
    }
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setEstimating(true);
    setNotice('');
    try {
      const res = await estimateWorkoutWithAI({
        sport,
        title,
        description: note,
        imageBase64: photoBase64,
        mimeType: 'image/jpeg',
        apiKey,
      });
      setSport(res.sport);
      if (!title.trim() || titleFromAI) {
        setTitle(res.title);
        setTitleFromAI(true);
      }
      setDurationMin(String(res.durationMin));
      setDistanceKm(res.distanceKm ? String(res.distanceKm) : '');
      setPace(res.pace ?? '');
      setAvgHr(res.avgHr ? String(res.avgHr) : '');
      setMaxHr(res.maxHr ? String(res.maxHr) : '');
      setCaloriesBurned(String(res.caloriesBurned));
      setWorkoutSource(res.usedLiveAI ? 'ai' : 'manual');
      setAiEstimated(res.usedLiveAI);
      setNotice(res.note);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'Không đọc được buổi tập lúc này.');
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
    } finally {
      setEstimating(false);
    }
  };

  const handleSave = () => {
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    const cleanTitle =
      title.trim() ||
      (type === 'meal'
        ? MEAL_META[mealCategory].label
        : type === 'workout'
          ? SPORT_META[sport].label
          : 'Khoảnh khắc hôm nay');

    const entryId =
      editingEntry?.id ??
      `entry-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    const permanentLocalUri =
      photoUri && photoUri !== editingEntry?.photoUri
        ? persistPhotoToDocuments(photoUri, entryId)
        : photoUri;

    onSave(
      {
        ...(editingEntry ?? {}),
        id: entryId,
        type,
        date: editingEntry?.date ?? dateKey,
        createdAt: editingEntry?.createdAt ?? new Date().toISOString(),
        title: cleanTitle,
        portionDescription:
          type === 'meal' ? portionDescription.trim() || undefined : undefined,
        note: note.trim() || undefined,
        photoUri: permanentLocalUri,
        mood,
        location: location.trim() || undefined,
        isFavorite: editingEntry?.isFavorite,
        ...(type === 'workout'
          ? {
              accentEmoji: SPORT_META[sport].icon,
              accentBg1: '#EBF3FF',
              accentBg2: '#D9E8FF',
              calories: Math.max(0, Math.round(Number(caloriesBurned) || 0)),
              aiEstimated,
              workout: {
                sport,
                durationMin: Math.max(0, Math.round(Number(durationMin) || 0)) || undefined,
                distanceKm:
                  Number(distanceKm) > 0 ? Number(Number(distanceKm).toFixed(2)) : undefined,
                pace: pace.trim() || undefined,
                avgHr: Number(avgHr) > 0 ? Math.round(Number(avgHr)) : undefined,
                maxHr: Number(maxHr) > 0 ? Math.round(Number(maxHr)) : undefined,
                caloriesBurned: Math.max(0, Math.round(Number(caloriesBurned) || 0)),
                source: workoutSource,
              },
            }
          : type === 'meal'
            ? {
                calories: Math.max(0, Math.round(Number(calories) || 0)),
                mealCategory,
                macros: {
                  protein: Math.max(0, Math.round(Number(protein) || 0)),
                  carbs: Math.max(0, Math.round(Number(carbs) || 0)),
                  fat: Math.max(0, Math.round(Number(fat) || 0)),
                },
                aiEstimated,
              }
            : {}),
      },
      photoBase64
    );
    onClose();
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
            ? { flex: 1, backgroundColor: '#191918', alignItems: 'center' }
            : { flex: 1 }
        }
      >
      <SafeAreaView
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
        edges={['top', 'bottom']}
      >
        <KeyboardAvoidingView
          style={{ flex: 1 }}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
          {/* Sheet Header */}
          <View style={[styles.header, { backgroundColor: lp.isDark ? 'rgba(20,22,28,0.92)' : lp.modalBg, borderBottomColor: lp.border }]}>
            <View style={[styles.segment, { backgroundColor: lp.surfaceAlt, borderColor: lp.border, borderRadius: lp.chipRadius }]}>
              <Pressable
                onPress={() => {
                  Haptics.selectionAsync();
                  animateLayout();
                  setType('meal');
                }}
                style={[styles.segBtn, { borderRadius: lp.chipRadius }, type === 'meal' && { backgroundColor: lp.accent2 }]}
              >
                <Text style={[styles.segText, { fontFamily: lp.boldFont, color: type === 'meal' ? lp.onAccent2 : lp.muted }]}>
                  Món ăn
                </Text>
              </Pressable>
              <Pressable
                onPress={() => {
                  Haptics.selectionAsync();
                  animateLayout();
                  setType('workout');
                }}
                style={[styles.segBtn, { borderRadius: lp.chipRadius }, type === 'workout' && { backgroundColor: lp.accent2 }]}
              >
                <Text style={[styles.segText, { fontFamily: lp.boldFont, color: type === 'workout' ? lp.onAccent2 : lp.muted }]}>
                  Tập luyện
                </Text>
              </Pressable>
              <Pressable
                onPress={() => {
                  Haptics.selectionAsync();
                  animateLayout();
                  setType('moment');
                }}
                style={[styles.segBtn, { borderRadius: lp.chipRadius }, type === 'moment' && { backgroundColor: lp.accent2 }]}
              >
                <Text style={[styles.segText, { fontFamily: lp.boldFont, color: type === 'moment' ? lp.onAccent2 : lp.muted }]}>
                  Khoảnh khắc
                </Text>
              </Pressable>
            </View>
            <Pressable
              onPress={onClose}
              style={[styles.closeBtn, { backgroundColor: lp.surfaceAlt, borderColor: lp.border, borderRadius: 999 }]}
              hitSlop={8}
            >
              <Ionicons name="close" size={20} color={lp.ink} />
            </Pressable>
          </View>

          <ScrollView
            style={{ flex: 1 }}
            contentContainerStyle={styles.scrollContent}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
          >
            {/* Locket Square Camera Frame */}
            <View style={styles.photoArea}>
              <Pressable
                onPress={() => pickPhoto(true)}
                style={[styles.squareFrame, { backgroundColor: lp.oledBg, borderColor: lp.border, borderRadius: lp.cardRadius }]}
              >
                {photoUri ? (
                  <>
                    <Image source={{ uri: photoUri }} style={styles.previewImg} />
                    <Pressable
                      onPress={() => {
                        setPhotoUri(undefined);
                        setPhotoBase64(undefined);
                        if (titleFromAI) {
                          setTitle('');
                          setTitleFromAI(false);
                        }
                        setAiEstimated(false);
                        setNotice('');
                      }}
                      style={styles.removePhoto}
                    >
                      <Ionicons name="close" size={16} color="#FFF" />
                    </Pressable>
                  </>
                ) : (
                  <View style={styles.emptyFrame}>
                    <View style={[styles.camIconBox, { backgroundColor: lp.accent2, borderColor: 'transparent', borderRadius: lp.innerRadius }]}>
                      <Ionicons name="camera" size={26} color={lp.onAccent2} />
                    </View>
                    <Text style={styles.frameHint}>
                      {type === 'meal'
                        ? 'Chạm để chụp món ăn\n(tự động cắt vuông kiểu Locket)'
                        : type === 'workout'
                          ? 'Chụp ảnh buổi tập hoặc\nmàn hình Garmin / Strava'
                          : 'Chạm để chụp nhanh khoảnh khắc'}
                    </Text>
                  </View>
                )}
              </Pressable>

              <View style={styles.photoActions}>
                <Pressable
                  onPress={() => pickPhoto(true)}
                  style={[styles.camBtnPrimary, { backgroundColor: tc.signal, borderColor: tc.line }]}
                >
                  <Ionicons name="camera" size={16} color={tc.onSignal} />
                  <Text style={[styles.camBtnPrimaryText, { color: tc.onSignal }]}>Mở camera</Text>
                </Pressable>
                <Pressable
                  onPress={() => pickPhoto(false)}
                  style={[styles.camBtnSecondary, { backgroundColor: tc.surface, borderColor: tc.line }]}
                >
                  <Ionicons name="images-outline" size={16} color={tc.ink} />
                  <Text style={[styles.camBtnSecondaryText, { color: tc.ink }]}>Chọn ảnh</Text>
                </Pressable>
              </View>
            </View>

            {/* (1) Title + (2) Meal description / portion + AI button */}
            <View style={styles.fieldGroup}>
              <Text style={[styles.label, { color: tc.ink }]}>
                {type === 'meal'
                  ? '1. Tên món ăn'
                  : type === 'workout'
                    ? 'Tên buổi tập'
                    : 'Tiêu đề khoảnh khắc'}
              </Text>
              <TextInput
                value={title}
                onChangeText={(v) => {
                  setTitle(v);
                  setTitleFromAI(false);
                }}
                placeholder={
                  type === 'meal'
                    ? 'VD: Cơm thịt bò kho, Phở bò tái...'
                    : type === 'workout'
                      ? 'VD: Chạy sáng 5km, Bơi tự do 1000m...'
                      : 'VD: Ly cà phê buổi chiều...'
                }
                placeholderTextColor={tc.inkTertiary}
                style={[styles.input, { backgroundColor: tc.surface, borderColor: tc.line, color: tc.ink }]}
              />
            </View>

            {type === 'workout' && (
              <View style={{ gap: 10 }}>
                <View style={styles.mealRow}>
                  {(Object.keys(SPORT_META) as SportType[]).map((sp) => {
                    const active = sport === sp;
                    return (
                      <Pressable
                        key={sp}
                        onPress={() => {
                          Haptics.selectionAsync();
                          setSport(sp);
                        }}
                        style={[
                          styles.mealPill,
                          {
                            backgroundColor: active ? tc.darkPlate : tc.surface,
                            borderColor: tc.line,
                          },
                        ]}
                      >
                        <Text style={{ fontSize: 15 }}>{SPORT_META[sp].icon}</Text>
                        <Text
                          style={[
                            styles.mealPillText,
                            { fontSize: 10, color: active ? tc.volt : tc.ink },
                          ]}
                        >
                          {SPORT_META[sp].short}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>

                <Pressable
                  onPress={handleAIWorkout}
                  disabled={estimating}
                  style={[
                    styles.aiFullBtn,
                    { backgroundColor: tc.volt, borderColor: tc.line },
                    estimating && { opacity: 0.65 },
                  ]}
                >
                  {estimating ? (
                    <ActivityIndicator size="small" color={tc.onVolt} />
                  ) : (
                    <>
                      <Ionicons name="scan-outline" size={16} color={tc.onVolt} />
                      <Text style={[styles.aiBtnText, { color: tc.onVolt }]}>
                        AI đọc thông số từ ảnh Garmin / Strava
                      </Text>
                    </>
                  )}
                </Pressable>
                {notice ? (
                  <Text style={[styles.notice, { backgroundColor: tc.surface, color: tc.ink, borderColor: tc.cobalt }]}>
                    {notice}
                  </Text>
                ) : null}

                <View style={styles.macroGrid}>
                  <View style={[styles.macroBox, { backgroundColor: tc.surface, borderColor: tc.line }]}>
                    <Text style={[styles.macroLabel, { color: tc.inkSecondary }]}>Thời gian (phút)</Text>
                    <TextInput
                      keyboardType="number-pad"
                      value={durationMin}
                      onChangeText={setDurationMin}
                      style={[styles.macroInput, { color: tc.ink }]}
                    />
                  </View>
                  <View style={[styles.macroBox, { backgroundColor: tc.surface, borderColor: tc.line }]}>
                    <Text style={[styles.macroLabel, { color: tc.inkSecondary }]}>Cự ly (km)</Text>
                    <TextInput
                      keyboardType="decimal-pad"
                      value={distanceKm}
                      onChangeText={setDistanceKm}
                      placeholder="VD: 5.0"
                      placeholderTextColor={tc.inkTertiary}
                      style={[styles.macroInput, { color: tc.ink }]}
                    />
                  </View>
                  <View style={[styles.macroBox, { backgroundColor: tc.surfaceAlt, borderColor: tc.line }]}>
                    <Text style={[styles.macroLabel, { color: tc.signal }]}>
                      Calo đốt
                    </Text>
                    <TextInput
                      keyboardType="number-pad"
                      value={caloriesBurned}
                      onChangeText={setCaloriesBurned}
                      style={[styles.macroInput, { color: tc.ink }]}
                    />
                  </View>
                </View>

                <View style={styles.macroGrid}>
                  <View style={[styles.macroBox, { backgroundColor: tc.surface, borderColor: tc.line }]}>
                    <Text style={[styles.macroLabel, { color: tc.inkSecondary }]}>Pace</Text>
                    <TextInput
                      value={pace}
                      onChangeText={setPace}
                      placeholder={SPORT_META[sport].paceHint}
                      placeholderTextColor={tc.inkTertiary}
                      style={[styles.macroInput, { fontSize: 14, color: tc.ink }]}
                    />
                  </View>
                  <View style={[styles.macroBox, { backgroundColor: tc.surface, borderColor: tc.line }]}>
                    <Text style={[styles.macroLabel, { color: tc.inkSecondary }]}>HR TB (bpm)</Text>
                    <TextInput
                      keyboardType="number-pad"
                      value={avgHr}
                      onChangeText={setAvgHr}
                      placeholder="148"
                      placeholderTextColor={tc.inkTertiary}
                      style={[styles.macroInput, { color: tc.ink }]}
                    />
                  </View>
                  <View style={[styles.macroBox, { backgroundColor: tc.surface, borderColor: tc.line }]}>
                    <Text style={[styles.macroLabel, { color: tc.inkSecondary }]}>HR Max</Text>
                    <TextInput
                      keyboardType="number-pad"
                      value={maxHr}
                      onChangeText={setMaxHr}
                      placeholder="172"
                      placeholderTextColor={tc.inkTertiary}
                      style={[styles.macroInput, { color: tc.ink }]}
                    />
                  </View>
                </View>
                <Text style={[styles.optionalTag, { textAlign: 'center' }]}>
                  * Calo đốt sẽ được cộng thẳng vào mục tiêu ngày & tự tính lại P/C/F theo %.
                </Text>
              </View>
            )}

            {type === 'meal' && (
              <View style={styles.fieldGroup}>
                <View style={styles.descLabelRow}>
                  <Text style={[styles.label, { color: tc.ink }]}>
                    2. Mô tả / định lượng (AI ưu tiên tính theo)
                  </Text>
                  <Text style={[styles.optionalTag, { color: tc.inkTertiary }]}>Tùy chọn</Text>
                </View>
                <TextInput
                  value={portionDescription}
                  onChangeText={setPortionDescription}
                  multiline
                  placeholder="VD: 300g cơm trắng và 350g thịt bò kho (bỏ trống nếu muốn AI tự đoán theo ảnh)"
                  placeholderTextColor={tc.inkTertiary}
                  style={[styles.input, styles.descArea, { backgroundColor: tc.surface, borderColor: tc.line, color: tc.ink }]}
                />
                <Pressable
                  onPress={handleAIEstimate}
                  disabled={estimating}
                  style={[
                    styles.aiFullBtn,
                    { backgroundColor: tc.volt, borderColor: tc.line },
                    estimating && { opacity: 0.65 },
                  ]}
                >
                  {estimating ? (
                    <ActivityIndicator size="small" color={tc.onVolt} />
                  ) : (
                    <>
                      <Ionicons name="sparkles" size={16} color={tc.onVolt} />
                      <Text style={[styles.aiBtnText, { color: tc.onVolt }]}>
                        {portionDescription.trim()
                          ? 'AI tính theo mô tả định lượng'
                          : 'AI ước lượng theo tên / hình ảnh'}
                      </Text>
                    </>
                  )}
                </Pressable>
                {notice ? (
                  <Text style={[styles.notice, { backgroundColor: tc.surface, color: tc.ink, borderColor: tc.cobalt }]}>
                    {notice}
                  </Text>
                ) : null}
              </View>
            )}

            {/* Meal Controls */}
            {type === 'meal' && (
              <>
                <View style={styles.mealRow}>
                  {(Object.keys(MEAL_META) as MealCategory[]).map((cat) => {
                    const active = mealCategory === cat;
                    return (
                      <Pressable
                        key={cat}
                        onPress={() => {
                          Haptics.selectionAsync();
                          setMealCategory(cat);
                        }}
                        style={[
                          styles.mealPill,
                          {
                            backgroundColor: active ? tc.darkPlate : tc.surface,
                            borderColor: active ? tc.volt : tc.line,
                          },
                        ]}
                      >
                        <Text style={{ fontSize: 16 }}>{MEAL_META[cat].icon}</Text>
                        <Text
                          style={[
                            styles.mealPillText,
                            { color: active ? tc.volt : tc.ink },
                          ]}
                        >
                          {MEAL_META[cat].short}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>

                <View style={styles.macroGrid}>
                  <View style={[styles.macroBox, { backgroundColor: tc.surfaceAlt, borderColor: tc.line }]}>
                    <Text style={[styles.macroLabel, { color: tc.signal }]}>
                      Calo
                    </Text>
                    <TextInput
                      keyboardType="number-pad"
                      value={calories}
                      onChangeText={setCalories}
                      style={[styles.macroInput, { color: tc.ink }]}
                    />
                  </View>
                  <View style={[styles.macroBox, { backgroundColor: tc.surface, borderColor: tc.line }]}>
                    <Text style={[styles.macroLabel, { color: tc.ink }]}>
                      Đạm (g)
                    </Text>
                    <TextInput
                      keyboardType="number-pad"
                      value={protein}
                      onChangeText={setProtein}
                      style={[styles.macroInput, { color: tc.ink }]}
                    />
                  </View>
                  <View style={[styles.macroBox, { backgroundColor: tc.surface, borderColor: tc.line }]}>
                    <Text style={[styles.macroLabel, { color: tc.cobalt }]}>
                      Carb (g)
                    </Text>
                    <TextInput
                      keyboardType="number-pad"
                      value={carbs}
                      onChangeText={setCarbs}
                      style={[styles.macroInput, { color: tc.ink }]}
                    />
                  </View>
                  <View style={[styles.macroBox, { backgroundColor: tc.surface, borderColor: tc.line }]}>
                    <Text style={[styles.macroLabel, { color: tc.signal }]}>
                      Béo (g)
                    </Text>
                    <TextInput
                      keyboardType="number-pad"
                      value={fat}
                      onChangeText={setFat}
                      style={[styles.macroInput, { color: tc.ink }]}
                    />
                  </View>
                </View>
              </>
            )}

            {/* Note */}
            <View style={styles.fieldGroup}>
              <Text style={[styles.label, { color: tc.ink }]}>Ghi chú ngắn</Text>
              <TextInput
                value={note}
                onChangeText={setNote}
                multiline
                placeholder={
                  type === 'meal'
                    ? 'Cảm nhận món ăn, quán quen...'
                    : 'Bạn đang nghĩ gì ngay lúc này?'
                }
                placeholderTextColor={tc.inkTertiary}
                style={[styles.input, styles.textArea, { backgroundColor: tc.surface, borderColor: tc.line, color: tc.ink }]}
              />
            </View>

            {/* Mood & Location */}
            <View style={styles.moodRow}>
              <View style={styles.moodList}>
                {(Object.keys(MOOD_META) as MoodType[]).map((m) => (
                  <Pressable
                    key={m}
                    onPress={() => {
                      Haptics.selectionAsync();
                      setMood(m);
                    }}
                    style={[
                      styles.moodBtn,
                      { backgroundColor: tc.surfaceAlt, borderWidth: 1, borderColor: tc.line },
                      mood === m && {
                        opacity: 1,
                        backgroundColor: tc.volt,
                        borderWidth: 2,
                        borderColor: tc.line,
                      },
                    ]}
                  >
                    <Text style={{ fontSize: 18 }}>{MOOD_META[m].emoji}</Text>
                  </Pressable>
                ))}
              </View>
              {type === 'moment' && (
                <View style={[styles.locationBox, { backgroundColor: tc.surface, borderWidth: 1, borderColor: tc.line }]}>
                  <Ionicons name="location-outline" size={14} color={tc.inkSecondary} />
                  <TextInput
                    value={location}
                    onChangeText={setLocation}
                    placeholder="Địa điểm"
                    placeholderTextColor={tc.inkTertiary}
                    style={[styles.locationInput, { color: tc.ink }]}
                  />
                </View>
              )}
            </View>

            <Pressable
              onPress={handleSave}
              style={[styles.saveBtn, { backgroundColor: lp.accent, borderColor: 'transparent', borderRadius: lp.buttonRadius }]}
            >
              <Ionicons name="checkmark" size={19} color={lp.onAccent} />
              <Text style={[styles.saveBtnText, { fontFamily: lp.monoFont, color: lp.onAccent }]}>
                {editingEntry
                  ? 'Cập nhật thay đổi'
                  : type === 'meal'
                    ? 'Lưu bữa ăn'
                    : type === 'workout'
                      ? 'Lưu buổi tập (+Calo ngày)'
                      : 'Lưu khoảnh khắc'}
              </Text>
            </Pressable>
          </ScrollView>
        </KeyboardAvoidingView>
      </SafeAreaView>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: COLORS.bg },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 11,
    borderBottomWidth: 1.5,
    borderBottomColor: COLORS.ink,
    backgroundColor: COLORS.surface,
  },
  segment: {
    flexDirection: 'row',
    backgroundColor: COLORS.bg,
    borderRadius: 2,
    borderWidth: 1.5,
    borderColor: COLORS.ink,
    padding: 2,
    gap: 2,
  },
  segBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 1,
  },
  segBtnActive: {
    backgroundColor: COLORS.volt,
  },
  segText: { fontSize: 12.5, fontWeight: '700', color: COLORS.inkSecondary },
  segTextActive: { color: COLORS.ink },
  closeBtn: {
    width: 34,
    height: 34,
    borderRadius: 2,
    borderWidth: 1.5,
    borderColor: COLORS.ink,
    backgroundColor: COLORS.bg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scrollContent: { padding: 16, gap: 16, paddingBottom: 34 },
  photoArea: { alignItems: 'center', gap: 12 },
  squareFrame: {
    width: 230,
    height: 230,
    borderRadius: 22,
    backgroundColor: COLORS.darkPlate,
    borderWidth: 2,
    borderColor: COLORS.ink,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  previewImg: { width: '100%', height: '100%' },
  removePhoto: {
    position: 'absolute',
    top: 10,
    right: 10,
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: 'rgba(0,0,0,0.55)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyFrame: { alignItems: 'center', gap: 10, paddingHorizontal: 16 },
  camIconBox: {
    width: 52,
    height: 52,
    borderRadius: 4,
    backgroundColor: COLORS.volt,
    borderWidth: 1.5,
    borderColor: COLORS.ink,
    alignItems: 'center',
    justifyContent: 'center',
  },
  frameHint: {
    fontSize: 12,
    color: '#D8D6CC',
    textAlign: 'center',
    lineHeight: 17,
  },
  photoActions: { flexDirection: 'row', gap: 10 },
  camBtnPrimary: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 3,
    borderWidth: 1.5,
    borderColor: COLORS.ink,
    backgroundColor: COLORS.signal,
  },
  camBtnPrimaryText: { color: COLORS.ink, fontSize: 13, fontWeight: '800' },
  camBtnSecondary: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 3,
    borderWidth: 1.5,
    borderColor: COLORS.ink,
    backgroundColor: COLORS.surface,
  },
  camBtnSecondaryText: { color: COLORS.ink, fontSize: 13, fontWeight: '700' },
  fieldGroup: { gap: 6 },
  label: { fontSize: 12, fontWeight: '800', color: COLORS.ink, textTransform: 'uppercase', letterSpacing: 0.4 },
  rowGap: { flexDirection: 'row', gap: 8 },
  input: {
    backgroundColor: COLORS.surface,
    borderRadius: 2,
    paddingHorizontal: 12,
    paddingVertical: 11,
    fontSize: 15,
    color: COLORS.ink,
    borderWidth: 1.5,
    borderColor: COLORS.ink,
  },
  textArea: { minHeight: 72, textAlignVertical: 'top' },
  descArea: { minHeight: 76, textAlignVertical: 'top' },
  descLabelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  optionalTag: { fontSize: 11.5, fontWeight: '500', color: COLORS.inkTertiary },
  aiFullBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    paddingVertical: 12,
    borderRadius: 3,
    borderWidth: 1.5,
    borderColor: COLORS.ink,
    backgroundColor: COLORS.volt,
    marginTop: 2,
  },
  aiBtnText: { fontSize: 13, fontWeight: '800', color: COLORS.ink },
  notice: {
    fontSize: 12.5,
    color: COLORS.ink,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.cobalt,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 2,
    overflow: 'hidden',
    lineHeight: 18,
  },
  mealRow: { flexDirection: 'row', gap: 6 },
  mealPill: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 9,
    borderRadius: 2,
    borderWidth: 1.5,
    borderColor: COLORS.ink,
    backgroundColor: COLORS.surface,
    gap: 2,
  },
  mealPillActive: { backgroundColor: COLORS.ink },
  mealPillText: { fontSize: 12, fontWeight: '700', color: COLORS.ink },
  macroGrid: { flexDirection: 'row', gap: 6 },
  macroBox: {
    flex: 1,
    backgroundColor: COLORS.surface,
    borderWidth: 1.5,
    borderColor: COLORS.ink,
    borderRadius: 2,
    padding: 9,
  },
  macroLabel: { fontSize: 11, fontWeight: '600' },
  macroInput: {
    fontSize: 17,
    fontWeight: '700',
    color: COLORS.ink,
    marginTop: 2,
    fontVariant: ['tabular-nums'],
    padding: 0,
  },
  moodRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 10,
  },
  moodList: { flexDirection: 'row', gap: 8 },
  moodBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: COLORS.bg,
    alignItems: 'center',
    justifyContent: 'center',
    opacity: 0.7,
  },
  moodBtnActive: {
    opacity: 1,
    backgroundColor: '#FFF',
    borderWidth: 2,
    borderColor: COLORS.ink,
  },
  locationBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: COLORS.bg,
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 8,
    minWidth: 125,
  },
  locationInput: { fontSize: 13.5, color: COLORS.ink, flex: 1, padding: 0 },
  saveBtn: {
    marginTop: 4,
    backgroundColor: COLORS.signal,
    borderWidth: 1.5,
    borderColor: COLORS.ink,
    borderRadius: 3,
    paddingVertical: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  saveBtnText: { color: COLORS.ink, fontSize: 15.5, fontWeight: '800', letterSpacing: 0.5 },
});
