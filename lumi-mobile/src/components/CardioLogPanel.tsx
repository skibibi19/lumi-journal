import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import * as Haptics from 'expo-haptics';
import { Ionicons } from '@expo/vector-icons';
import {
  SPORT_META,
  type DaySplitPlan,
  type SportType,
  type StrengthSession,
} from '../types';
import { estimateWorkoutWithAI } from '../lib/aiService';
import { DEFAULT_EXERCISES, estimateCardioCalories } from '../lib/exerciseCatalog';
import { parseOmniTextLocally } from '../lib/omniParser';
import { persistPhotoToDocuments } from '../lib/photoHelpers';
import { extractPlanTargetMetrics } from '../lib/questEngine';
import { playSound } from '../lib/soundEngine';
import { buildUnifiedCardioSession, sportToCanonicalExerciseId } from '../lib/workoutSync';
import { useLayout } from '../lib/layoutContext';
import { MONO, SANS, SANS_BOLD } from '../theme';
import { EntryVisual } from './EntryVisual';
import { LayoutCard } from './LayoutPrimitives';

interface CardioLogPanelProps {
  selectedDate: string;
  todayPlan?: DaySplitPlan;
  existingSession?: StrengthSession;
  apiKey?: string;
  onSaveSession: (session: StrengthSession, photoBase64?: string) => void;
}

const CARDIO_SPORTS: SportType[] = ['run', 'swim', 'cycle', 'other'];

export const CardioLogPanel: React.FC<CardioLogPanelProps> = ({
  selectedDate,
  todayPlan,
  existingSession,
  apiKey,
  onSaveSession,
}) => {
  const lp = useLayout();
  const planSport: SportType =
    todayPlan?.type === 'swim'
      ? 'swim'
      : todayPlan?.type === 'cycle'
        ? 'cycle'
        : todayPlan?.type === 'run'
          ? 'run'
          : 'run';

  const existingCardioEx = existingSession?.exercises.find((ex) => Boolean(ex.cardio));

  const [sport, setSport] = useState<SportType>(
    existingCardioEx?.exerciseId === 'swimming'
      ? 'swim'
      : existingCardioEx?.exerciseId === 'cycling'
        ? 'cycle'
        : existingCardioEx?.exerciseId === 'treadmill_run'
          ? 'run'
          : planSport
  );
  const [unit, setUnit] = useState<'m' | 'km'>(
    (existingCardioEx?.exerciseId === 'swimming' || planSport === 'swim') ? 'm' : 'km'
  );
  const [title, setTitle] = useState(
    existingCardioEx?.name ||
      (todayPlan && todayPlan.type !== 'rest' && todayPlan.type !== 'strength'
        ? todayPlan.label
        : '')
  );
  const [durationMin, setDurationMin] = useState(
    existingCardioEx?.cardio?.durationMin ? String(existingCardioEx.cardio.durationMin) : '30'
  );
  const [distanceRaw, setDistanceRaw] = useState(() => {
    const km = existingCardioEx?.cardio?.distanceKm;
    if (!km) return '';
    return existingCardioEx?.exerciseId === 'swimming' ? String(Math.round(km * 1000)) : String(km);
  });
  const [pace, setPace] = useState(existingCardioEx?.cardio?.pace ?? '');
  const [avgHr, setAvgHr] = useState(
    existingCardioEx?.cardio?.avgHr ? String(existingCardioEx.cardio.avgHr) : ''
  );
  const [maxHr, setMaxHr] = useState(
    existingCardioEx?.cardio?.maxHr ? String(existingCardioEx.cardio.maxHr) : ''
  );
  const [caloriesBurned, setCaloriesBurned] = useState(
    existingCardioEx?.cardio?.caloriesBurned
      ? String(existingCardioEx.cardio.caloriesBurned)
      : ''
  );
  const [note, setNote] = useState(existingCardioEx?.note ?? '');
  const [quickText, setQuickText] = useState('');
  const [photoUri, setPhotoUri] = useState<string | undefined>(existingSession?.photoUri);
  const [photoBase64, setPhotoBase64] = useState<string | undefined>();
  const [busyAI, setBusyAI] = useState(false);
  const [notice, setNotice] = useState('');
  const [savedFlag, setSavedFlag] = useState(false);

  useEffect(() => {
    const ex = existingSession?.exercises.find((it) => Boolean(it.cardio));
    if (ex?.cardio) {
      const sp: SportType =
        ex.exerciseId === 'swimming'
          ? 'swim'
          : ex.exerciseId === 'cycling'
            ? 'cycle'
            : ex.exerciseId === 'treadmill_run'
              ? 'run'
              : 'other';
      setSport(sp);
      setUnit(sp === 'swim' ? 'm' : 'km');
      setTitle(ex.name);
      setDurationMin(ex.cardio.durationMin ? String(ex.cardio.durationMin) : '30');
      setDistanceRaw(
        ex.cardio.distanceKm
          ? sp === 'swim'
            ? String(Math.round(ex.cardio.distanceKm * 1000))
            : String(ex.cardio.distanceKm)
          : ''
      );
      setPace(ex.cardio.pace ?? '');
      setAvgHr(ex.cardio.avgHr ? String(ex.cardio.avgHr) : '');
      setMaxHr(ex.cardio.maxHr ? String(ex.cardio.maxHr) : '');
      setCaloriesBurned(ex.cardio.caloriesBurned ? String(ex.cardio.caloriesBurned) : '');
      setNote(ex.note ?? '');
      setPhotoUri(existingSession?.photoUri);
    } else {
      setPhotoUri(existingSession?.photoUri);
    }
    setSavedFlag(false);
  }, [selectedDate, existingSession?.id]);

  const parsedDistKm = (() => {
    const v = Number(distanceRaw.replace(',', '.'));
    if (!Number.isFinite(v) || v <= 0) return undefined;
    return unit === 'm' ? Number((v / 1000).toFixed(3)) : Number(v.toFixed(3));
  })();

  const autoEstKcal = estimateCardioCalories(sportToCanonicalExerciseId(sport), {
    durationMin: Number(durationMin) || 30,
    distanceKm: parsedDistKm,
  });

  const handleLoadTodayCardioGoal = () => {
    if (!todayPlan || todayPlan.type === 'rest' || todayPlan.type === 'strength') return;
    Haptics.selectionAsync();
    playSound('tap', lp.id);
    const sp: SportType =
      todayPlan.type === 'swim' ? 'swim' : todayPlan.type === 'cycle' ? 'cycle' : 'run';
    const m = extractPlanTargetMetrics(todayPlan);
    setSport(sp);
    setTitle(todayPlan.label);
    if (m.targetKm > 0) {
      if (sp === 'swim') {
        setUnit('m');
        setDistanceRaw(String(Math.round(m.targetKm * 1000)));
      } else {
        setUnit('km');
        setDistanceRaw(String(m.targetKm));
      }
    }
    if (m.targetMin > 0) setDurationMin(String(m.targetMin));
    setNotice(`Đã nạp mục tiêu "${todayPlan.label}" — bấm Lưu để tự động hoàn thành Daily Quest!`);
  };

  const pickPhoto = async (fromCamera: boolean) => {
    Haptics.selectionAsync();
    const perm = fromCamera
      ? await ImagePicker.requestCameraPermissionsAsync()
      : await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      Alert.alert('Cần quyền ảnh', 'Hãy cho phép Vault truy cập camera / thư viện ảnh.');
      return;
    }
    const res = fromCamera
      ? await ImagePicker.launchCameraAsync({ allowsEditing: true, aspect: [1, 1], quality: 0.72, base64: true })
      : await ImagePicker.launchImageLibraryAsync({ allowsEditing: false, quality: 0.76, base64: true });
    if (!res.canceled && res.assets[0]) {
      const persisted = persistPhotoToDocuments(
        res.assets[0].uri,
        `cardio-${selectedDate}-${Date.now()}`
      );
      setPhotoUri(persisted);
      setPhotoBase64(res.assets[0].base64 ?? undefined);
    }
  };

  const handleAnalyzeAI = async () => {
    if (!quickText.trim() && !photoBase64) {
      setNotice('Nhập nhanh vd "Bơi buổi tối 1000m 25p hr 142" hoặc chọn ảnh đồng hồ Garmin/Strava trước nhé.');
      return;
    }
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setBusyAI(true);
    setNotice('');
    try {
      // Try offline instant parser first if text-only and no API key
      if (!photoBase64 && !apiKey?.trim()) {
        const local = parseOmniTextLocally(quickText, DEFAULT_EXERCISES);
        const w = local.items.find((it) => it.kind === 'workout');
        if (w && w.kind === 'workout') {
          setSport(w.sport === 'gym' ? 'other' : w.sport);
          setTitle(w.title);
          if (w.durationMin) setDurationMin(String(w.durationMin));
          if (w.distanceKm) {
            const useM = w.sport === 'swim' && w.distanceKm < 5;
            setUnit(useM ? 'm' : 'km');
            setDistanceRaw(useM ? String(Math.round(w.distanceKm * 1000)) : String(w.distanceKm));
          }
          if (w.pace) setPace(w.pace);
          if (w.avgHr) setAvgHr(String(w.avgHr));
          if (w.caloriesBurned) setCaloriesBurned(String(w.caloriesBurned));
          setNotice('Đã tách thông số Cardio tức thì trên máy (offline)!');
          playSound('success', lp.id);
          return;
        }
      }

      const est = await estimateWorkoutWithAI({
        sport,
        title: title || quickText,
        description: [
          quickText,
          durationMin ? `${durationMin} phút` : '',
          parsedDistKm ? `${parsedDistKm} km` : '',
        ]
          .filter(Boolean)
          .join(', '),
        imageBase64: photoBase64,
        mimeType: 'image/jpeg',
        apiKey,
      });
      const nextSp = est.sport === 'gym' ? 'other' : est.sport;
      setSport(nextSp);
      if (est.title) setTitle(est.title);
      if (est.durationMin) setDurationMin(String(est.durationMin));
      if (est.distanceKm) {
        const useM = nextSp === 'swim' && est.distanceKm < 5;
        setUnit(useM ? 'm' : 'km');
        setDistanceRaw(useM ? String(Math.round(est.distanceKm * 1000)) : String(est.distanceKm));
      }
      if (est.pace) setPace(est.pace);
      if (est.avgHr) setAvgHr(String(est.avgHr));
      if (est.maxHr) setMaxHr(String(est.maxHr));
      if (est.caloriesBurned) setCaloriesBurned(String(est.caloriesBurned));
      setNotice(est.note);
      playSound('success', lp.id);
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'Không phân tích được buổi Cardio lúc này.');
    } finally {
      setBusyAI(false);
    }
  };

  const handleSaveCardio = () => {
    const durVal = Math.max(1, Math.round(Number(durationMin) || 30));
    const calVal = Number(caloriesBurned) > 0 ? Math.round(Number(caloriesBurned)) : autoEstKcal;
    const { session } = buildUnifiedCardioSession({
      date: selectedDate,
      sport,
      title: title.trim() || SPORT_META[sport].label,
      durationMin: durVal,
      distanceKm: parsedDistKm,
      pace,
      avgHr: Number(avgHr) > 0 ? Number(avgHr) : undefined,
      maxHr: Number(maxHr) > 0 ? Number(maxHr) : undefined,
      caloriesBurned: calVal,
      note,
      photoUri,
      existingSession,
    });
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    playSound('success', lp.id);
    onSaveSession(session, photoBase64);
    setPhotoBase64(undefined);
    setSavedFlag(true);
    setTimeout(() => setSavedFlag(false), 2200);
  };

  return (
    <View style={{ gap: 12, width: '100%', minWidth: 0 }}>
      {/* Quick Load Today's Scheduled Cardio Goal */}
      {todayPlan && todayPlan.type !== 'rest' && todayPlan.type !== 'strength' && (
        <Pressable
          onPress={handleLoadTodayCardioGoal}
          style={[
            styles.goalBanner,
            { backgroundColor: lp.accent2, borderRadius: lp.buttonRadius },
          ]}
        >
          <Ionicons name="flash" size={15} color={lp.onAccent2} />
          <Text style={{ fontFamily: lp.monoFont, fontSize: 10.5, color: lp.onAccent2, flex: 1 }}>
            NẠP MỤC TIÊU HÔM NAY: {todayPlan.label.toUpperCase()}
          </Text>
          <Ionicons name="arrow-forward" size={14} color={lp.onAccent2} />
        </Pressable>
      )}

      {/* Sport Selector */}
      <LayoutCard contentStyle={{ padding: 13, gap: 10 }} routeColor={lp.accent3}>
        <Text style={[styles.microLbl, { fontFamily: lp.monoFont, color: lp.muted }]}>
          CHỌN BỘ MÔN CARDIO
        </Text>
        <View style={{ flexDirection: 'row', gap: 6 }}>
          {CARDIO_SPORTS.map((sp) => {
            const active = sport === sp;
            return (
              <Pressable
                key={sp}
                onPress={() => {
                  Haptics.selectionAsync();
                  playSound('tap', lp.id);
                  setSport(sp);
                  setUnit(sp === 'swim' ? 'm' : 'km');
                }}
                style={[
                  styles.sportChip,
                  {
                    backgroundColor: active ? lp.accent : lp.surfaceAlt,
                    borderColor: active ? 'transparent' : lp.border,
                    borderRadius: lp.innerRadius,
                  },
                ]}
              >
                <Text style={{ fontSize: 16 }}>{SPORT_META[sp].icon}</Text>
                <Text
                  style={{
                    fontFamily: lp.monoFont,
                    fontSize: 9.5,
                    color: active ? lp.onAccent : lp.ink,
                  }}
                >
                  {SPORT_META[sp].short}
                </Text>
              </Pressable>
            );
          })}
        </View>

        {/* Photo + AI Watch/Garmin OCR & AI Text Input */}
        <View style={styles.photoRow}>
          <Pressable
            onPress={() => pickPhoto(true)}
            style={[
              styles.photoBox,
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
                  id: `cardio-prev-${selectedDate}`,
                  type: 'workout',
                  date: selectedDate,
                  createdAt: new Date().toISOString(),
                  title: title || 'Cardio',
                  photoUri,
                }}
                style={styles.photoFill}
                emojiSize={26}
              />
            ) : (
              <View style={{ alignItems: 'center', gap: 3 }}>
                <Ionicons name="camera-outline" size={21} color={lp.accent2} />
                <Text style={{ fontFamily: MONO, fontSize: 8, color: '#D8D6CC' }}>ẢNH TẬP</Text>
              </View>
            )}
          </Pressable>

          <View style={{ flex: 1, minWidth: 0, gap: 6 }}>
            <Text style={[styles.microLbl, { fontFamily: lp.monoFont, color: lp.muted }]}>
              CHỤP ẢNH BUỔI TẬP HOẶC ĐỌC ẢNH GARMIN / STRAVA
            </Text>
            <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap' }}>
              <Pressable
                onPress={() => pickPhoto(true)}
                style={[styles.miniBtn, { backgroundColor: lp.accent, borderRadius: lp.chipRadius }]}
              >
                <Ionicons name="camera" size={13} color={lp.onAccent} />
                <Text style={{ fontFamily: lp.monoFont, fontSize: 9.5, color: lp.onAccent }}>CHỤP</Text>
              </Pressable>
              <Pressable
                onPress={() => pickPhoto(false)}
                style={[
                  styles.miniBtn,
                  { backgroundColor: lp.surfaceAlt, borderWidth: 1, borderColor: lp.border, borderRadius: lp.chipRadius },
                ]}
              >
                <Ionicons name="images-outline" size={13} color={lp.ink} />
                <Text style={{ fontFamily: lp.monoFont, fontSize: 9.5, color: lp.ink }}>THƯ VIỆN</Text>
              </Pressable>
              {photoUri && (
                <Pressable
                  onPress={() => {
                    setPhotoUri(undefined);
                    setPhotoBase64(undefined);
                  }}
                  style={[
                    styles.miniBtn,
                    { backgroundColor: lp.surfaceAlt, borderWidth: 1, borderColor: lp.danger, borderRadius: lp.chipRadius },
                  ]}
                >
                  <Ionicons name="trash-outline" size={13} color={lp.danger} />
                </Pressable>
              )}
            </View>
          </View>
        </View>

        <TextInput
          value={quickText}
          onChangeText={setQuickText}
          placeholder='Gõ nhanh AI: "Bơi buổi tối 1000m 25 phút nhịp tim 142"'
          placeholderTextColor={lp.tertiary}
          style={[
            styles.input,
            { backgroundColor: lp.surfaceAlt, borderColor: lp.border, color: lp.ink, borderRadius: lp.inputRadius },
          ]}
        />

        <Pressable
          onPress={handleAnalyzeAI}
          disabled={busyAI}
          style={[
            styles.aiBtn,
            { backgroundColor: lp.accent2, borderRadius: lp.buttonRadius },
          ]}
        >
          {busyAI ? (
            <ActivityIndicator size="small" color={lp.onAccent2} />
          ) : (
            <>
              <Ionicons name="sparkles" size={15} color={lp.onAccent2} />
              <Text style={{ fontFamily: lp.monoFont, fontSize: 10.5, color: lp.onAccent2 }}>
                {photoBase64 ? 'AI ĐỌC ẢNH ĐỒNG HỒ / PHÂN TÍCH' : 'AI PHÂN TÍCH CARDIO TỪ CHỮ'}
              </Text>
            </>
          )}
        </Pressable>

        {notice ? (
          <Text style={[styles.notice, { color: lp.ink, backgroundColor: lp.surfaceAlt, borderColor: lp.accent3 }]}>
            {notice}
          </Text>
        ) : null}
      </LayoutCard>

      {/* Structured Cardio Telemetry Form */}
      <LayoutCard contentStyle={{ padding: 13, gap: 10 }} routeColor={lp.accent}>
        <View style={{ gap: 4 }}>
          <Text style={[styles.microLbl, { fontFamily: lp.monoFont, color: lp.muted }]}>TÊN BUỔI CARDIO</Text>
          <TextInput
            value={title}
            onChangeText={setTitle}
            placeholder={sport === 'swim' ? 'VD: Bơi buổi tối 1000m' : 'VD: Chạy bộ 5km'}
            placeholderTextColor={lp.tertiary}
            style={[
              styles.input,
              { backgroundColor: lp.surfaceAlt, borderColor: lp.border, color: lp.ink, borderRadius: lp.inputRadius },
            ]}
          />
        </View>

        <View style={{ flexDirection: 'row', gap: 8 }}>
          <View style={styles.fieldCol}>
            <Text style={[styles.microLbl, { fontFamily: lp.monoFont, color: lp.muted }]}>THỜI GIAN (PHÚT)</Text>
            <TextInput
              value={durationMin}
              onChangeText={setDurationMin}
              keyboardType="number-pad"
              placeholder="30"
              placeholderTextColor={lp.tertiary}
              style={[
                styles.numInput,
                { backgroundColor: lp.surfaceAlt, borderColor: lp.border, color: lp.ink, borderRadius: lp.inputRadius },
              ]}
            />
          </View>
          <View style={styles.fieldCol}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
              <Text style={[styles.microLbl, { fontFamily: lp.monoFont, color: lp.muted }]}>
                CỰ LY ({unit.toUpperCase()})
              </Text>
              <Pressable
                onPress={() => {
                  const nextUnit = unit === 'm' ? 'km' : 'm';
                  const v = Number(distanceRaw.replace(',', '.'));
                  if (Number.isFinite(v) && v > 0) {
                    setDistanceRaw(
                      nextUnit === 'm' ? String(Math.round(v * 1000)) : String(Number((v / 1000).toFixed(2)))
                    );
                  }
                  setUnit(nextUnit);
                }}
              >
                <Text style={{ fontFamily: lp.monoFont, fontSize: 9, color: lp.accent3 }}>
                  Đổi {unit === 'm' ? 'KM' : 'M'}
                </Text>
              </Pressable>
            </View>
            <TextInput
              value={distanceRaw}
              onChangeText={setDistanceRaw}
              keyboardType="decimal-pad"
              placeholder={unit === 'm' ? '1000' : '5.0'}
              placeholderTextColor={lp.tertiary}
              style={[
                styles.numInput,
                { backgroundColor: lp.surfaceAlt, borderColor: lp.border, color: lp.ink, borderRadius: lp.inputRadius },
              ]}
            />
          </View>
          <View style={styles.fieldCol}>
            <Text style={[styles.microLbl, { fontFamily: lp.monoFont, color: lp.muted }]}>PACE</Text>
            <TextInput
              value={pace}
              onChangeText={setPace}
              placeholder={sport === 'swim' ? '2:10/100m' : '5:30/km'}
              placeholderTextColor={lp.tertiary}
              style={[
                styles.numInput,
                { backgroundColor: lp.surfaceAlt, borderColor: lp.border, color: lp.ink, borderRadius: lp.inputRadius },
              ]}
            />
          </View>
        </View>

        <View style={{ flexDirection: 'row', gap: 8 }}>
          <View style={styles.fieldCol}>
            <Text style={[styles.microLbl, { fontFamily: lp.monoFont, color: lp.muted }]}>HR TB (BPM)</Text>
            <TextInput
              value={avgHr}
              onChangeText={setAvgHr}
              keyboardType="number-pad"
              placeholder="145"
              placeholderTextColor={lp.tertiary}
              style={[
                styles.numInput,
                { backgroundColor: lp.surfaceAlt, borderColor: lp.border, color: lp.ink, borderRadius: lp.inputRadius },
              ]}
            />
          </View>
          <View style={styles.fieldCol}>
            <Text style={[styles.microLbl, { fontFamily: lp.monoFont, color: lp.muted }]}>HR MAX</Text>
            <TextInput
              value={maxHr}
              onChangeText={setMaxHr}
              keyboardType="number-pad"
              placeholder="172"
              placeholderTextColor={lp.tertiary}
              style={[
                styles.numInput,
                { backgroundColor: lp.surfaceAlt, borderColor: lp.border, color: lp.ink, borderRadius: lp.inputRadius },
              ]}
            />
          </View>
          <View style={styles.fieldCol}>
            <Text style={[styles.microLbl, { fontFamily: lp.monoFont, color: lp.muted }]}>CALO ĐỐT</Text>
            <TextInput
              value={caloriesBurned}
              onChangeText={setCaloriesBurned}
              keyboardType="number-pad"
              placeholder={`~${autoEstKcal}`}
              placeholderTextColor={lp.tertiary}
              style={[
                styles.numInput,
                { backgroundColor: lp.surfaceAlt, borderColor: lp.border, color: lp.ink, borderRadius: lp.inputRadius },
              ]}
            />
          </View>
        </View>

        <TextInput
          value={note}
          onChangeText={setNote}
          placeholder="Ghi chú cảm giác buổi cardio (không bắt buộc)..."
          placeholderTextColor={lp.tertiary}
          style={[
            styles.input,
            { backgroundColor: lp.surfaceAlt, borderColor: lp.border, color: lp.ink, borderRadius: lp.inputRadius },
          ]}
        />
      </LayoutCard>

      <Pressable
        onPress={handleSaveCardio}
        style={[
          styles.saveBtn,
          { backgroundColor: lp.accent, borderRadius: lp.buttonRadius },
        ]}
      >
        <Ionicons name="checkmark-circle" size={18} color={lp.onAccent} />
        <Text style={{ fontFamily: lp.monoFont, fontSize: 12, color: lp.onAccent }}>
          {savedFlag
            ? 'ĐÃ LƯU & ĐỒNG BỘ DAILY QUEST ✓'
            : `LƯU BUỔI CARDIO (+${Number(caloriesBurned) > 0 ? Math.round(Number(caloriesBurned)) : autoEstKcal} KCAL)`}
        </Text>
      </Pressable>
    </View>
  );
};

const styles = StyleSheet.create({
  goalBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    paddingHorizontal: 13,
    paddingVertical: 10,
  },
  microLbl: { fontFamily: MONO, fontSize: 9, letterSpacing: 0.6 },
  sportChip: {
    flex: 1,
    minWidth: 0,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
    paddingVertical: 9,
    borderWidth: 1,
  },
  photoRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  photoBox: {
    width: 72,
    height: 72,
    overflow: 'hidden',
    borderWidth: 1.2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  photoFill: { width: 72, height: 72 },
  miniBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  input: {
    borderWidth: 1,
    paddingHorizontal: 11,
    paddingVertical: 9,
    fontFamily: SANS,
    fontSize: 13.5,
  },
  fieldCol: { flex: 1, minWidth: 0, gap: 4 },
  numInput: {
    width: '100%' as const,
    minWidth: 0,
    borderWidth: 1,
    paddingHorizontal: 7,
    paddingVertical: 8,
    textAlign: 'center',
    fontFamily: MONO,
    fontSize: 12.5,
  },
  aiBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 10,
  },
  notice: {
    fontFamily: SANS,
    fontSize: 12,
    borderWidth: 1,
    borderRadius: 11,
    paddingHorizontal: 10,
    paddingVertical: 7,
  },
  saveBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    paddingVertical: 14,
  },
});
