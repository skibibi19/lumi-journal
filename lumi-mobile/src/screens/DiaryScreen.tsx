import React, { useEffect, useMemo, useState } from 'react';
import {
  Alert,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import * as LocalAuthentication from 'expo-local-authentication';
import * as Haptics from 'expo-haptics';
import { Ionicons } from '@expo/vector-icons';
import {
  DIARY_TAGS,
  MOOD_META,
  type DailyWeightMap,
  type DiaryEntry,
  type ExerciseDef,
  type LogEntry,
  type MoodType,
  type StrengthSession,
  type UserSettings,
  type WeeklyWorkoutPlan,
} from '../types';
import {
  formatReadableDate,
  getDayNumber,
  getShortWeekday,
  shiftDateKey,
} from '../lib/dateUtils';
import { persistPhotoToDocuments } from '../lib/photoHelpers';
import { COLORS, DISPLAY, MONO, SANS, SANS_BOLD, useTheme } from '../theme';
import { DirectionalSlideView, animateLayout } from '../components/AppleMotion';
import { TapeLabel } from '../components/ArtElements';
import { StrengthJournalTab } from '../components/StrengthJournalTab';
import { LegacyTabPanel } from '../components/LegacyTabPanel';
import { EntryVisual } from '../components/EntryVisual';
import { DayOverviewModal } from '../components/DayOverviewModal';
import { SlidingSegmented } from '../components/SlidingSegmented';
import { useLayout } from '../lib/layoutContext';
import { LayoutCard, LayoutPaperShell, LayoutScreenHeader } from '../components/LayoutPrimitives';

interface DiaryScreenProps {
  selectedDate: string;
  todayKey: string;
  onChangeDate: (date: string) => void;
  diaries: DiaryEntry[];
  entries: LogEntry[];
  catalog: ExerciseDef[];
  strengthSessions: StrengthSession[];
  workoutPlan: WeeklyWorkoutPlan;
  weightsMap?: DailyWeightMap;
  settings: UserSettings;
  apiKey: string;
  initialMode?: 'write' | 'strength' | 'legacy';
  initialTrainingSubTab?: 'strength' | 'cardio';
  autoLoadTodaySplit?: boolean;
  onSaveDiary: (diary: DiaryEntry, photoBase64?: string) => void;
  onDeleteDiary: (id: string) => void;
  onSaveStrengthSession: (session: StrengthSession, photoBase64?: string) => void;
  onUpdateCatalog: (next: ExerciseDef[]) => void;
  onSaveWorkoutPlan: (plan: WeeklyWorkoutPlan) => void;
  onSaveSettings?: (next: UserSettings) => void;
  onSaveCoachMemoryFact?: (fact: string) => void;
  onEditEntry: (entry: LogEntry) => void;
}

export const DiaryScreen: React.FC<DiaryScreenProps> = ({
  selectedDate,
  todayKey,
  onChangeDate,
  diaries,
  entries,
  catalog,
  strengthSessions,
  workoutPlan,
  weightsMap = {},
  settings,
  apiKey,
  initialMode = 'write',
  initialTrainingSubTab,
  autoLoadTodaySplit = false,
  onSaveDiary,
  onDeleteDiary,
  onSaveStrengthSession,
  onUpdateCatalog,
  onSaveWorkoutPlan,
  onSaveSettings,
  onSaveCoachMemoryFact,
  onEditEntry,
}) => {
  const { theme } = useTheme();
  const lp = useLayout();
  const tc = theme.colors;
  const [mode, setMode] = useState<'write' | 'strength' | 'legacy'>(initialMode);
  const existing = diaries.find((d) => d.date === selectedDate);

  useEffect(() => {
    setMode(initialMode);
  }, [initialMode]);

  const [title, setTitle] = useState(existing?.title ?? '');
  const [content, setContent] = useState(existing?.content ?? '');
  const [highlight, setHighlight] = useState(existing?.highlight ?? '');
  const [mood, setMood] = useState<MoodType>(existing?.mood ?? 'calm');
  const [tag, setTag] = useState(existing?.tag ?? DIARY_TAGS[0]);
  const [photoUri, setPhotoUri] = useState<string | undefined>(existing?.photoUri);
  const [photoBase64, setPhotoBase64] = useState<string | undefined>();
  const [savedFlag, setSavedFlag] = useState(false);
  const [overviewDate, setOverviewDate] = useState<string | null>(null);
  const [overviewOpen, setOverviewOpen] = useState(false);
  const [writeUnlocked, setWriteUnlocked] = useState(false);
  const [unlocking, setUnlocking] = useState(false);

  const lockActive = Boolean(settings.diaryLockEnabled) && Platform.OS !== 'web';

  const requestDiaryUnlock = async () => {
    if (!lockActive || writeUnlocked || unlocking) return;
    setUnlocking(true);
    try {
      const hasHw = await LocalAuthentication.hasHardwareAsync();
      const enrolled = hasHw ? await LocalAuthentication.isEnrolledAsync() : false;
      if (!hasHw || !enrolled) {
        setWriteUnlocked(true);
        return;
      }
      const res = await LocalAuthentication.authenticateAsync({
        promptMessage: 'Mở khóa Sổ Nhật Ký Vault',
        cancelLabel: 'Để sau',
        disableDeviceFallback: false,
      });
      if (res.success) {
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
        setWriteUnlocked(true);
      }
    } catch {
      // keep locked until user retries
    } finally {
      setUnlocking(false);
    }
  };

  useEffect(() => {
    if (lockActive && mode === 'write' && !writeUnlocked) {
      requestDiaryUnlock();
    }
  }, [lockActive, mode]);

  const openDayOverview = (dateKey: string) => {
    setOverviewDate(dateKey);
    setOverviewOpen(true);
  };

  const [query, setQuery] = useState('');
  const [filterTag, setFilterTag] = useState('Tất cả');

  useEffect(() => {
    const found = diaries.find((d) => d.date === selectedDate);
    setTitle(found?.title ?? '');
    setContent(found?.content ?? '');
    setHighlight(found?.highlight ?? '');
    setMood(found?.mood ?? 'calm');
    setTag(found?.tag ?? DIARY_TAGS[0]);
    setPhotoUri(found?.photoUri);
    setPhotoBase64(undefined);
    setSavedFlag(false);
  }, [selectedDate, existing?.id, existing?.updatedAt]);

  const pickDiaryPhoto = async (fromCamera: boolean) => {
    Haptics.selectionAsync();
    if (fromCamera) {
      const perm = await ImagePicker.requestCameraPermissionsAsync();
      if (!perm.granted) {
        Alert.alert('Cần quyền camera', 'Hãy cho phép Vault dùng camera để chụp ảnh nhật ký.');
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
          `diary-${selectedDate}-${Date.now()}`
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
          `diary-${selectedDate}-${Date.now()}`
        );
        setPhotoUri(persisted);
        setPhotoBase64(res.assets[0].base64 ?? undefined);
      }
    }
  };

  const weekDays = useMemo(() => {
    const endKey = selectedDate > todayKey ? selectedDate : todayKey;
    const baseKey =
      selectedDate < shiftDateKey(todayKey, -6) ? shiftDateKey(selectedDate, 3) : endKey;
    return Array.from({ length: 7 }, (_, i) => shiftDateKey(baseKey, i - 6));
  }, [todayKey, selectedDate]);

  const dayCalories = entries
    .filter((e) => e.date === selectedDate && e.type === 'meal')
    .reduce((sum, m) => sum + (m.calories ?? 0), 0);

  const handleSave = () => {
    if (!title.trim() && !content.trim() && !photoUri) return;
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    onSaveDiary(
      {
        id: existing?.id ?? `diary-${selectedDate}`,
        date: selectedDate,
        updatedAt: new Date().toISOString(),
        title: title.trim() || `Nhật ký ${formatReadableDate(selectedDate)}`,
        content: content.trim(),
        highlight: highlight.trim() || undefined,
        mood,
        tag,
        photoUri,
      },
      photoBase64
    );
    setPhotoBase64(undefined);
    setSavedFlag(true);
    setTimeout(() => setSavedFlag(false), 1800);
  };

  const filteredDiaries = [...diaries]
    .filter((d) => (filterTag === 'Tất cả' ? true : d.tag === filterTag))
    .filter((d) => {
      const q = query.toLowerCase().trim();
      if (!q) return true;
      return (
        d.title.toLowerCase().includes(q) ||
        d.content.toLowerCase().includes(q) ||
        (d.highlight ?? '').toLowerCase().includes(q)
      );
    })
    .sort((a, b) => b.date.localeCompare(a.date));

  return (
    <View style={{ flex: 1 }}>
    <ScrollView
      style={styles.root}
      contentContainerStyle={styles.content}
      keyboardShouldPersistTaps="handled"
      showsVerticalScrollIndicator={false}
    >
      <LayoutPaperShell>
      <LayoutScreenHeader
        eyebrow={
          mode === 'strength'
            ? lp.id === 'kinfolk' ? 'Nhật ký rèn luyện' : 'TRAINING // STRENGTH & CARDIO'
            : mode === 'legacy'
              ? 'VAULT LEGACY // CAPSULE & 9:16 POSTER'
              : lp.id === 'kinfolk' ? 'Lưu giữ tâm trạng' : 'DOSSIER // ARCHIVE TAPE'
        }
        title={mode === 'strength' ? 'Tập luyện' : mode === 'legacy' ? 'Kỷ vật' : 'Nhật ký'}
        accentColor={mode === 'strength' ? lp.accent3 : lp.accent}
      />

      {/* 3-Tab Unified SỔ Switcher: VIẾT | TẬP LUYỆN | KỶ VẬT */}
      <SlidingSegmented
        options={[
          { key: 'write', label: 'VIẾT' },
          { key: 'strength', label: 'TẬP LUYỆN' },
          { key: 'legacy', label: 'KỶ VẬT' },
        ]}
        value={mode}
        onChange={(next) => setMode(next as 'write' | 'strength' | 'legacy')}
        trackBg={lp.id === 'metro' ? 'rgba(0,0,0,0.28)' : lp.isPaperRoll ? '#ECEEE8' : lp.cardBg}
        trackBorder={lp.id === 'metro' ? 'rgba(255,255,255,0.25)' : lp.border}
        pillBg={mode === 'strength' ? lp.accent2 : lp.id === 'metro' ? '#FFFFFF' : lp.accent}
        activeColor={mode === 'strength' ? lp.onAccent2 : lp.id === 'metro' ? '#0030B4' : lp.onAccent}
        inactiveColor={lp.id === 'metro' ? 'rgba(255,255,255,0.85)' : lp.muted}
        fontFamily={lp.monoFont}
        fontSize={10}
        height={36}
        radius={lp.chipRadius}
      />

      {/* 7-day index strip styled per architecture */}
      <LayoutCard contentStyle={styles.weekCardInner} routeColor={lp.accent}>
        {weekDays.map((dk) => {
          const active = dk === selectedDate;
          const hasDiary = diaries.some((d) => d.date === dk);
          const hasEntry = entries.some((e) => e.date === dk);
          return (
            <Pressable
              key={dk}
              onPress={() => {
                Haptics.selectionAsync();
                animateLayout();
                onChangeDate(dk);
              }}
              style={[
                styles.dayCell,
                { borderRadius: lp.innerRadius },
                active && { backgroundColor: lp.accent },
              ]}
            >
              <Text style={[styles.dayLabel, { fontFamily: lp.monoFont, color: active ? lp.onAccent : lp.tertiary, opacity: active ? 0.85 : 1 }]}>
                {getShortWeekday(dk)}
              </Text>
              <Text style={[styles.dayNum, { fontFamily: lp.cardTitleFont, color: active ? lp.onAccent : lp.ink }]}>
                {getDayNumber(dk)}
              </Text>
              <View style={styles.dotRow}>
                {hasDiary && (
                  <View
                    style={[
                      styles.dot,
                      { borderRadius: 99, backgroundColor: active ? lp.onAccent : lp.ink },
                    ]}
                  />
                )}
                {hasEntry && (
                  <View
                    style={[
                      styles.dot,
                      { borderRadius: 99, backgroundColor: active ? lp.accent2 : lp.accent3 },
                    ]}
                  />
                )}
              </View>
            </Pressable>
          );
        })}
      </LayoutCard>

      <DirectionalSlideView activeIndex={mode === 'write' ? 0 : mode === 'strength' ? 1 : 2} style={{ gap: 13 }}>
      {mode === 'strength' ? (
        <StrengthJournalTab
          selectedDate={selectedDate}
          catalog={catalog}
          sessions={strengthSessions}
          workoutPlan={workoutPlan}
          coachMemory={settings.coachMemory}
          apiKey={apiKey}
          autoLoadTodaySplit={autoLoadTodaySplit}
          initialSubTab={initialTrainingSubTab}
          onSaveSession={onSaveStrengthSession}
          onUpdateCatalog={onUpdateCatalog}
          onSavePlan={onSaveWorkoutPlan}
          onSaveCoachMemoryFact={onSaveCoachMemoryFact}
        />
      ) : mode === 'legacy' ? (
        <LegacyTabPanel
          todayKey={todayKey}
          entries={entries}
          diaries={diaries}
          sessions={strengthSessions}
          weightsMap={weightsMap}
          settings={settings}
          streak={new Set(entries.map((e) => e.date)).size}
          onSaveSettings={(next) => onSaveSettings?.(next)}
          onOpenDayOverview={openDayOverview}
        />
      ) : lockActive && !writeUnlocked ? (
        <LayoutCard contentStyle={{ padding: 26, alignItems: 'center', gap: 11 }} routeColor={lp.accent}>
          <View
            style={{
              width: 54,
              height: 54,
              borderRadius: 27,
              backgroundColor: lp.surfaceAlt,
              borderWidth: 1,
              borderColor: lp.border,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Ionicons name="lock-closed-outline" size={24} color={lp.accent} />
          </View>
          <Text style={{ fontFamily: lp.cardTitleFont, fontSize: 17, color: lp.ink }}>
            Sổ Nhật Ký Đang Khóa Riêng Tư
          </Text>
          <Text
            style={{
              fontFamily: SANS,
              fontSize: 12.5,
              color: lp.muted,
              textAlign: 'center',
              lineHeight: 18,
            }}
          >
            Nhật ký viết được bảo vệ bằng Face ID / mật mã máy. Mục Tập tạ vẫn mở tự do để bạn ghi nhanh ở phòng gym.
          </Text>
          <Pressable
            onPress={requestDiaryUnlock}
            disabled={unlocking}
            style={{
              marginTop: 4,
              flexDirection: 'row',
              alignItems: 'center',
              gap: 7,
              paddingHorizontal: 18,
              paddingVertical: 11,
              borderRadius: lp.buttonRadius,
              backgroundColor: lp.accent,
            }}
          >
            <Ionicons name="scan-outline" size={16} color={lp.onAccent} />
            <Text style={{ fontFamily: SANS_BOLD, fontSize: 13, color: lp.onAccent }}>
              {unlocking ? 'Đang xác thực...' : 'Mở khóa bằng Face ID'}
            </Text>
          </Pressable>
        </LayoutCard>
      ) : (
        <>
      {/* Editor Card */}
      <LayoutCard contentStyle={styles.cardInner} routeColor={lp.accent}>
        <View style={styles.editorTop}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
            <TapeLabel
              text={formatReadableDate(selectedDate).toUpperCase()}
              bg={lp.oledBg}
              color={lp.accent2}
              style={{ borderRadius: lp.chipRadius }}
            />
            <Text style={[styles.editorKcal, { fontFamily: lp.monoFont, color: lp.muted }]}>
              {dayCalories.toLocaleString('vi-VN')} KCAL
            </Text>
            <Pressable
              onPress={() => {
                Haptics.selectionAsync();
                openDayOverview(selectedDate);
              }}
              style={[
                styles.viewDayBtn,
                {
                  backgroundColor: lp.surfaceAlt,
                  borderColor: lp.border,
                  borderRadius: lp.chipRadius,
                },
              ]}
            >
              <Ionicons name="albums-outline" size={12} color={lp.ink} />
              <Text style={{ fontFamily: lp.monoFont, fontSize: 9.5, color: lp.ink }}>
                XEM NGÀY
              </Text>
            </Pressable>
          </View>
          <View style={{ flexDirection: 'row', gap: 5 }}>
            {(Object.keys(MOOD_META) as MoodType[]).map((m) => (
              <Pressable
                key={m}
                onPress={() => {
                  Haptics.selectionAsync();
                  setMood(m);
                }}
                style={[
                  styles.moodBtn,
                  { backgroundColor: lp.surfaceAlt, borderColor: lp.border, borderRadius: lp.chipRadius },
                  mood === m && { opacity: 1, backgroundColor: lp.accent2, borderWidth: 1.5, borderColor: lp.accent },
                ]}
              >
                <Text style={{ fontSize: 15 }}>{MOOD_META[m].emoji}</Text>
              </Pressable>
            ))}
          </View>
        </View>

        <TextInput
          value={title}
          onChangeText={setTitle}
          placeholder="Tiêu đề ngắn cho ngày hôm nay..."
          placeholderTextColor={lp.tertiary}
          style={[styles.titleInput, { fontFamily: lp.cardTitleFont, color: lp.ink, borderBottomColor: lp.border }]}
        />

        <TextInput
          value={content}
          onChangeText={setContent}
          multiline
          placeholder="Hôm nay của bạn thế nào? Có điều gì đáng nhớ hay khiến bạn thấy bình yên?"
          placeholderTextColor={lp.tertiary}
          style={[styles.bodyInput, { fontFamily: lp.bodyFont, backgroundColor: lp.surfaceAlt, borderColor: lp.border, borderRadius: lp.inputRadius, color: lp.ink }]}
        />

        <View style={[styles.highlightBox, { backgroundColor: lp.surfaceAlt, borderColor: lp.border, borderRadius: lp.inputRadius }]}>
          <Ionicons name="sparkles" size={15} color={lp.accent} />
          <TextInput
            value={highlight}
            onChangeText={setHighlight}
            placeholder="Điểm nhấn nhỏ hôm nay..."
            placeholderTextColor={lp.tertiary}
            style={[styles.highlightInput, { fontFamily: lp.bodyFont, color: lp.ink }]}
          />
        </View>

        <Text style={{ fontFamily: lp.bodyFont, fontSize: 11, color: lp.tertiary, marginTop: -4 }}>
          Mỗi ngày 1 nhật ký duy nhất — chỉnh sửa thêm/bớt bất cứ lúc nào.
        </Text>

        {/* Diary Photo Picker */}
        <View style={styles.diaryPhotoRow}>
          <Pressable
            onPress={() => pickDiaryPhoto(true)}
            style={[
              styles.diaryPhotoBox,
              {
                backgroundColor: lp.oledBg,
                borderColor: lp.border,
                borderRadius: lp.innerRadius,
              },
            ]}
          >
            {photoUri ? (
              <EntryVisual
                entry={{
                  id: `diary-preview-${selectedDate}`,
                  type: 'moment',
                  date: selectedDate,
                  createdAt: new Date().toISOString(),
                  title: title || 'Nhật ký',
                  photoUri,
                }}
                style={styles.diaryPhotoFill}
                emojiSize={24}
              />
            ) : (
              <Ionicons name="camera-outline" size={20} color={lp.accent2} />
            )}
          </Pressable>
          <View style={{ flex: 1, gap: 6 }}>
            <Text style={{ fontFamily: lp.monoFont, fontSize: 9.5, color: lp.muted }}>
              ẢNH KỶ NIỆM HÔM NAY
            </Text>
            <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap' }}>
              <Pressable
                onPress={() => pickDiaryPhoto(true)}
                style={[styles.miniPhotoBtn, { backgroundColor: lp.accent, borderRadius: lp.chipRadius }]}
              >
                <Ionicons name="camera" size={12} color={lp.onAccent} />
                <Text style={{ fontFamily: lp.monoFont, fontSize: 9.5, color: lp.onAccent }}>CHỤP</Text>
              </Pressable>
              <Pressable
                onPress={() => pickDiaryPhoto(false)}
                style={[
                  styles.miniPhotoBtn,
                  { backgroundColor: lp.surfaceAlt, borderWidth: 1, borderColor: lp.border, borderRadius: lp.chipRadius },
                ]}
              >
                <Ionicons name="images-outline" size={12} color={lp.ink} />
                <Text style={{ fontFamily: lp.monoFont, fontSize: 9.5, color: lp.ink }}>CHỌN ẢNH</Text>
              </Pressable>
              {photoUri ? (
                <Pressable
                  onPress={() => {
                    Haptics.selectionAsync();
                    setPhotoUri(undefined);
                    setPhotoBase64(undefined);
                  }}
                  style={[
                    styles.miniPhotoBtn,
                    { backgroundColor: lp.surfaceAlt, borderWidth: 1, borderColor: lp.danger, borderRadius: lp.chipRadius },
                  ]}
                >
                  <Ionicons name="trash-outline" size={12} color={lp.danger} />
                  <Text style={{ fontFamily: lp.monoFont, fontSize: 9.5, color: lp.danger }}>XÓA</Text>
                </Pressable>
              ) : null}
            </View>
          </View>
        </View>

        <View style={styles.tagWrap}>
          {DIARY_TAGS.map((t) => {
            const active = tag === t;
            return (
              <Pressable
                key={t}
                onPress={() => {
                  Haptics.selectionAsync();
                  setTag(t);
                }}
                style={[
                  styles.tagPill,
                  { backgroundColor: active ? lp.accent : lp.surfaceAlt, borderColor: active ? lp.accent : lp.border, borderRadius: lp.chipRadius },
                ]}
              >
                <Text style={[styles.tagText, { fontFamily: lp.monoFont, color: active ? lp.onAccent : lp.ink }]}>{t}</Text>
              </Pressable>
            );
          })}
        </View>

        <Pressable
          onPress={handleSave}
          style={[styles.saveBtn, { backgroundColor: lp.accent2, borderColor: lp.border, borderRadius: lp.buttonRadius }]}
        >
          <Ionicons name="checkmark" size={18} color={lp.onAccent2} />
          <Text style={[styles.saveBtnText, { fontFamily: lp.monoFont, color: lp.onAccent2 }]}>
            {savedFlag
              ? 'ĐÃ LƯU ✓'
              : existing
                ? 'CẬP NHẬT NHẬT KÝ'
                : 'LƯU NHẬT KÝ'}
          </Text>
        </Pressable>
      </LayoutCard>

      {/* Archive */}
      <View style={[styles.archiveHead, { borderTopColor: lp.border }]}>
        <Text style={[styles.sectionTitle, { fontFamily: lp.cardTitleFont, color: lp.ink }]}>
          {lp.id === 'kinfolk' ? 'Lưu trữ' : 'ARCHIVE'}
        </Text>
        <View style={[styles.searchBox, { backgroundColor: lp.surfaceAlt, borderColor: lp.border, borderRadius: lp.chipRadius }]}>
          <Ionicons name="search" size={14} color={lp.tertiary} />
          <TextInput
            value={query}
            onChangeText={setQuery}
            placeholder="Tìm..."
            placeholderTextColor={lp.tertiary}
            style={[styles.searchInput, { fontFamily: lp.bodyFont, color: lp.ink }]}
          />
        </View>
      </View>

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={{ gap: 6, paddingBottom: 2, paddingRight: 24 }}
      >
        {['Tất cả', ...DIARY_TAGS].map((t) => {
          const active = filterTag === t;
          return (
            <Pressable
              key={t}
              onPress={() => {
                Haptics.selectionAsync();
                animateLayout();
                setFilterTag(t);
              }}
              style={[
                styles.filterPill,
                { backgroundColor: active ? lp.accent : lp.surfaceAlt, borderColor: active ? lp.accent : lp.border, borderRadius: lp.chipRadius },
              ]}
            >
              <Text style={[styles.filterText, { fontFamily: lp.monoFont, color: active ? lp.onAccent : lp.ink }]}>{t}</Text>
            </Pressable>
          );
        })}
      </ScrollView>

      <View style={{ gap: 10 }}>
        {filteredDiaries.length === 0 ? (
          <LayoutCard contentStyle={{ alignItems: 'center', paddingVertical: 22 }}>
            <Text style={{ fontFamily: lp.bodyFont, color: lp.muted, fontSize: 13.5 }}>
              Chưa có bài nhật ký nào khớp bộ lọc.
            </Text>
          </LayoutCard>
        ) : (
          filteredDiaries.map((d) => {
            const mealCount = entries.filter((e) => e.date === d.date && e.type === 'meal').length;
            const hasWorkout =
              strengthSessions.some((s) => s.date === d.date) ||
              entries.some((e) => e.date === d.date && e.type === 'workout');
            return (
              <Pressable
                key={d.id}
                onPress={() => {
                  Haptics.selectionAsync();
                  openDayOverview(d.date);
                }}
                onLongPress={() => {
                  Alert.alert('Xóa bài nhật ký?', `"${d.title}" sẽ bị xóa.`, [
                    { text: 'Hủy', style: 'cancel' },
                    {
                      text: 'Xóa',
                      style: 'destructive',
                      onPress: () => onDeleteDiary(d.id),
                    },
                  ]);
                }}
              >
                <LayoutCard contentStyle={{ padding: 14, gap: 6 }} routeColor={lp.accent3}>
                  <View style={styles.archiveTop}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 7, flexWrap: 'wrap', flex: 1 }}>
                      <Text style={[styles.archiveDate, { fontFamily: lp.monoFont, color: lp.muted }]}>
                        {formatReadableDate(d.date)}
                      </Text>
                      <View style={[styles.archiveTag, { backgroundColor: lp.accent2, borderColor: 'transparent', borderRadius: lp.chipRadius }]}>
                        <Text style={[styles.archiveTagText, { fontFamily: lp.monoFont, color: lp.onAccent2 }]}>{d.tag}</Text>
                      </View>
                      <Text style={{ fontSize: 14 }}>
                        {(MOOD_META[d.mood] ?? MOOD_META.calm).emoji}
                      </Text>
                    </View>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                      {(mealCount > 0 || hasWorkout) && (
                        <Text style={{ fontFamily: lp.monoFont, fontSize: 9.5, color: lp.muted }}>
                          {mealCount > 0 ? `🍽${mealCount}` : ''}
                          {mealCount > 0 && hasWorkout ? ' ' : ''}
                          {hasWorkout ? '🏋️' : ''}
                        </Text>
                      )}
                      <Ionicons name="chevron-forward" size={14} color={lp.tertiary} />
                    </View>
                  </View>

                  <View style={{ flexDirection: 'row', gap: 10, alignItems: 'center' }}>
                    {d.photoUri ? (
                      <EntryVisual
                        entry={{
                          id: `arch-${d.id}`,
                          type: 'moment',
                          date: d.date,
                          createdAt: d.updatedAt,
                          title: d.title,
                          photoUri: d.photoUri,
                        }}
                        style={{ width: 54, height: 54, borderRadius: Math.max(8, lp.innerRadius - 4) }}
                        emojiSize={24}
                      />
                    ) : null}
                    <View style={{ flex: 1, gap: 3 }}>
                      <Text style={[styles.archiveTitle, { fontFamily: lp.cardTitleFont, color: lp.ink }]}>{d.title}</Text>
                      <Text style={[styles.archiveBody, { fontFamily: lp.bodyFont, color: lp.muted }]} numberOfLines={2}>
                        {d.content}
                      </Text>
                    </View>
                  </View>
                  {d.highlight ? (
                    <Text style={[styles.archiveHighlight, { fontFamily: lp.monoFont, color: lp.accent3 }]}>✦ {d.highlight}</Text>
                  ) : null}
                </LayoutCard>
              </Pressable>
            );
          })
        )}
      </View>
        </>
      )}
      </DirectionalSlideView>
      </LayoutPaperShell>
    </ScrollView>

      <DayOverviewModal
        visible={overviewOpen}
        dateKey={overviewDate}
        diary={overviewDate ? diaries.find((d) => d.date === overviewDate) : undefined}
        entries={entries}
        strengthSession={
          overviewDate ? strengthSessions.find((s) => s.date === overviewDate) : undefined
        }
        catalog={catalog}
        settings={settings}
        onClose={() => setOverviewOpen(false)}
        onEditDiary={(dk) => {
          onChangeDate(dk);
          setMode('write');
        }}
        onOpenStrength={(dk) => {
          onChangeDate(dk);
          setMode('strength');
        }}
        onEditEntry={onEditEntry}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: 'transparent' },
  content: { paddingHorizontal: 14, paddingTop: 12, paddingBottom: 162, gap: 13 },
  header: { borderBottomWidth: 1.5, borderBottomColor: COLORS.ink, paddingBottom: 6 },
  sub: { fontFamily: MONO, fontSize: 10, fontWeight: '700', letterSpacing: 1, color: COLORS.inkSecondary },
  title: { fontFamily: DISPLAY, fontSize: 28, letterSpacing: -0.6, color: COLORS.ink },
  weekCardInner: {
    padding: 6,
    flexDirection: 'row',
    gap: 4,
  },
  cardInner: {
    padding: 14,
    gap: 11,
  },
  weekCard: {
    backgroundColor: COLORS.surface,
    borderRadius: 3,
    padding: 5,
    flexDirection: 'row',
    gap: 4,
    borderWidth: 1.5,
    borderColor: COLORS.ink,
  },
  dayCell: { flex: 1, alignItems: 'center', paddingVertical: 8, borderRadius: 2 },
  dayCellActive: { backgroundColor: COLORS.ink },
  dayLabel: { fontFamily: MONO, fontSize: 9.5, fontWeight: '700', color: COLORS.inkTertiary },
  dayNum: {
    fontFamily: DISPLAY,
    fontSize: 15,
    fontWeight: '800',
    color: COLORS.ink,
    marginTop: 2,
    fontVariant: ['tabular-nums'],
  },
  dotRow: { flexDirection: 'row', gap: 3, marginTop: 4, height: 6 },
  dot: { width: 5, height: 5, borderRadius: 0 },
  card: {
    backgroundColor: COLORS.surface,
    borderRadius: 4,
    padding: 15,
    gap: 11,
    borderWidth: 1.5,
    borderColor: COLORS.ink,
  },
  editorTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 8,
  },
  editorKcal: {
    fontFamily: MONO,
    fontSize: 10.5,
    fontWeight: '700',
    color: COLORS.inkSecondary,
    fontVariant: ['tabular-nums'],
  },
  moodBtn: {
    width: 32,
    height: 32,
    borderRadius: 2,
    backgroundColor: COLORS.surfaceAlt,
    borderWidth: 1,
    borderColor: COLORS.lineSoft,
    alignItems: 'center',
    justifyContent: 'center',
    opacity: 0.65,
  },
  moodBtnActive: {
    opacity: 1,
    backgroundColor: COLORS.volt,
    borderWidth: 1.5,
    borderColor: COLORS.ink,
  },
  titleInput: {
    fontFamily: DISPLAY,
    fontSize: 20,
    fontWeight: '800',
    color: COLORS.ink,
    paddingVertical: 4,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.lineSoft,
  },
  bodyInput: {
    backgroundColor: COLORS.bg,
    borderRadius: 2,
    borderWidth: 1,
    borderColor: COLORS.ink,
    padding: 12,
    minHeight: 116,
    fontSize: 14.5,
    lineHeight: 22,
    color: COLORS.ink,
    textAlignVertical: 'top',
  },
  highlightBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: COLORS.surfaceAlt,
    borderWidth: 1,
    borderColor: COLORS.ink,
    borderRadius: 2,
    paddingHorizontal: 11,
    paddingVertical: 9,
  },
  highlightInput: { flex: 1, fontFamily: MONO, fontSize: 12.5, color: COLORS.ink, padding: 0 },
  tagWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  tagPill: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 2,
    borderWidth: 1,
    borderColor: COLORS.ink,
    backgroundColor: COLORS.surface,
  },
  tagPillActive: { backgroundColor: COLORS.ink },
  tagText: { fontFamily: MONO, fontSize: 10.5, fontWeight: '700', color: COLORS.ink },
  saveBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: COLORS.volt,
    borderWidth: 1.5,
    borderColor: COLORS.ink,
    borderRadius: 3,
    paddingVertical: 12,
  },
  saveBtnText: { fontFamily: MONO, color: COLORS.ink, fontSize: 12.5, fontWeight: '700', letterSpacing: 1 },
  archiveHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 6,
    paddingTop: 8,
    borderTopWidth: 1.5,
    borderTopColor: COLORS.ink,
  },
  sectionTitle: { fontFamily: DISPLAY, fontSize: 20, color: COLORS.ink },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: COLORS.surface,
    borderRadius: 2,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderWidth: 1.5,
    borderColor: COLORS.ink,
    width: 145,
  },
  searchInput: { flex: 1, fontFamily: MONO, fontSize: 12, color: COLORS.ink, padding: 0 },
  filterPill: {
    paddingHorizontal: 11,
    paddingVertical: 5,
    borderRadius: 2,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.ink,
  },
  filterPillActive: { backgroundColor: COLORS.ink },
  filterText: { fontFamily: MONO, fontSize: 10.5, fontWeight: '700', color: COLORS.ink },
  archiveTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  archiveDate: {
    fontFamily: MONO,
    fontSize: 10.5,
    fontWeight: '700',
    color: COLORS.inkSecondary,
    fontVariant: ['tabular-nums'],
  },
  archiveTag: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 2,
    backgroundColor: COLORS.volt,
    borderWidth: 1,
    borderColor: COLORS.ink,
  },
  archiveTagText: { fontFamily: MONO, fontSize: 9.5, fontWeight: '700', color: COLORS.ink },
  archiveTitle: { fontFamily: DISPLAY, fontSize: 16, fontWeight: '800', color: COLORS.ink },
  archiveBody: { fontSize: 13.5, color: COLORS.inkSecondary, lineHeight: 19 },
  archiveHighlight: { fontFamily: MONO, fontSize: 11.5, fontWeight: '700', color: COLORS.cobalt },
  viewDayBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    borderWidth: 1,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  diaryPhotoRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  diaryPhotoBox: {
    width: 64,
    height: 64,
    overflow: 'hidden',
    borderWidth: 1.2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  diaryPhotoFill: { width: 64, height: 64 },
  miniPhotoBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
});
