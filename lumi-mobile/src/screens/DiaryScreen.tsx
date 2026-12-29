import React, { useEffect, useMemo, useState } from 'react';
import {
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import * as Haptics from 'expo-haptics';
import { Ionicons } from '@expo/vector-icons';
import {
  DIARY_TAGS,
  MOOD_META,
  type DiaryEntry,
  type ExerciseDef,
  type LogEntry,
  type MoodType,
  type StrengthSession,
  type WeeklyWorkoutPlan,
} from '../types';
import {
  formatReadableDate,
  getDayNumber,
  getShortWeekday,
  shiftDateKey,
} from '../lib/dateUtils';
import { COLORS, DISPLAY, MONO, useTheme } from '../theme';
import { animateLayout } from '../components/AppleMotion';
import { HardwareKey, TapeLabel } from '../components/ArtElements';
import { StrengthJournalTab } from '../components/StrengthJournalTab';

interface DiaryScreenProps {
  selectedDate: string;
  todayKey: string;
  onChangeDate: (date: string) => void;
  diaries: DiaryEntry[];
  entries: LogEntry[];
  catalog: ExerciseDef[];
  strengthSessions: StrengthSession[];
  workoutPlan: WeeklyWorkoutPlan;
  apiKey: string;
  initialMode?: 'write' | 'strength';
  autoLoadTodaySplit?: boolean;
  onSaveDiary: (diary: DiaryEntry) => void;
  onDeleteDiary: (id: string) => void;
  onSaveStrengthSession: (session: StrengthSession) => void;
  onUpdateCatalog: (next: ExerciseDef[]) => void;
  onSaveWorkoutPlan: (plan: WeeklyWorkoutPlan) => void;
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
  apiKey,
  initialMode = 'write',
  autoLoadTodaySplit = false,
  onSaveDiary,
  onDeleteDiary,
  onSaveStrengthSession,
  onUpdateCatalog,
  onSaveWorkoutPlan,
}) => {
  const { theme } = useTheme();
  const tc = theme.colors;
  const [mode, setMode] = useState<'write' | 'strength'>(initialMode);
  const existing = diaries.find((d) => d.date === selectedDate);

  useEffect(() => {
    setMode(initialMode);
  }, [initialMode]);

  const [title, setTitle] = useState(existing?.title ?? '');
  const [content, setContent] = useState(existing?.content ?? '');
  const [highlight, setHighlight] = useState(existing?.highlight ?? '');
  const [mood, setMood] = useState<MoodType>(existing?.mood ?? 'calm');
  const [tag, setTag] = useState(existing?.tag ?? DIARY_TAGS[0]);
  const [savedFlag, setSavedFlag] = useState(false);

  const [query, setQuery] = useState('');
  const [filterTag, setFilterTag] = useState('Tất cả');

  useEffect(() => {
    const found = diaries.find((d) => d.date === selectedDate);
    setTitle(found?.title ?? '');
    setContent(found?.content ?? '');
    setHighlight(found?.highlight ?? '');
    setMood(found?.mood ?? 'calm');
    setTag(found?.tag ?? DIARY_TAGS[0]);
    setSavedFlag(false);
  }, [selectedDate, diaries]);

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
    if (!title.trim() && !content.trim()) return;
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    onSaveDiary({
      id: existing?.id ?? `diary-${selectedDate}`,
      date: selectedDate,
      updatedAt: new Date().toISOString(),
      title: title.trim() || `Nhật ký ${formatReadableDate(selectedDate)}`,
      content: content.trim(),
      highlight: highlight.trim() || undefined,
      mood,
      tag,
    });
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
    <ScrollView
      style={styles.root}
      contentContainerStyle={styles.content}
      keyboardShouldPersistTaps="handled"
      showsVerticalScrollIndicator={false}
    >
      <View style={[styles.header, { borderBottomColor: tc.line, flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', gap: 10 }]}>
        <View>
          <Text style={[styles.sub, { color: tc.inkSecondary }]}>
            {mode === 'strength' ? 'GYM // STRENGTH LOG' : 'DOSSIER // ARCHIVE TAPE'}
          </Text>
          <Text style={[styles.title, { color: tc.ink }]}>
            {mode === 'strength' ? 'TẬP TẠ' : 'JOURNAL'}
          </Text>
        </View>

        <View style={{ flexDirection: 'row', backgroundColor: tc.surface, borderWidth: 1.2, borderColor: tc.line, borderRadius: 999, padding: 3, gap: 3 }}>
          <Pressable
            onPress={() => {
              Haptics.selectionAsync();
              animateLayout();
              setMode('write');
            }}
            style={{
              paddingHorizontal: 12,
              paddingVertical: 6,
              borderRadius: 999,
              backgroundColor: mode === 'write' ? tc.darkPlate : 'transparent',
            }}
          >
            <Text style={{ fontFamily: MONO, fontSize: 10.5, color: mode === 'write' ? tc.volt : tc.inkSecondary }}>
              VIẾT
            </Text>
          </Pressable>
          <Pressable
            onPress={() => {
              Haptics.selectionAsync();
              animateLayout();
              setMode('strength');
            }}
            style={{
              paddingHorizontal: 12,
              paddingVertical: 6,
              borderRadius: 999,
              backgroundColor: mode === 'strength' ? tc.volt : 'transparent',
            }}
          >
            <Text style={{ fontFamily: MONO, fontSize: 10.5, color: mode === 'strength' ? tc.onVolt : tc.inkSecondary }}>
              TẬP TẠ
            </Text>
          </Pressable>
        </View>
      </View>

      {/* 7-day ruled index strip */}
      <View style={[styles.weekCard, { backgroundColor: tc.surface, borderColor: tc.line, borderRadius: Math.min(theme.radius, 14) }]}>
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
                active && { backgroundColor: tc.darkPlate },
              ]}
            >
              <Text style={[styles.dayLabel, { color: active ? '#A9A79F' : tc.inkTertiary }]}>
                {getShortWeekday(dk)}
              </Text>
              <Text style={[styles.dayNum, { color: active ? '#FFFFFF' : tc.ink }]}>
                {getDayNumber(dk)}
              </Text>
              <View style={styles.dotRow}>
                {hasDiary && (
                  <View
                    style={[
                      styles.dot,
                      { backgroundColor: active ? '#FFF' : tc.ink },
                    ]}
                  />
                )}
                {hasEntry && (
                  <View
                    style={[
                      styles.dot,
                      { backgroundColor: active ? tc.volt : tc.signal },
                    ]}
                  />
                )}
              </View>
            </Pressable>
          );
        })}
      </View>

      {mode === 'strength' ? (
        <StrengthJournalTab
          selectedDate={selectedDate}
          catalog={catalog}
          sessions={strengthSessions}
          workoutPlan={workoutPlan}
          apiKey={apiKey}
          autoLoadTodaySplit={autoLoadTodaySplit}
          onSaveSession={onSaveStrengthSession}
          onUpdateCatalog={onUpdateCatalog}
          onSavePlan={onSaveWorkoutPlan}
        />
      ) : (
        <>
      {/* Editor Dossier */}
      <View style={[styles.card, { backgroundColor: tc.surface, borderColor: tc.line, borderRadius: Math.min(theme.radius, 16) }]}>
        <View style={styles.editorTop}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <TapeLabel
              text={formatReadableDate(selectedDate).toUpperCase()}
              bg={tc.darkPlate}
              color={tc.volt}
            />
            <Text style={[styles.editorKcal, { color: tc.inkSecondary }]}>
              {dayCalories.toLocaleString('vi-VN')} KCAL
            </Text>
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
                  { backgroundColor: tc.surfaceAlt, borderColor: tc.line },
                  mood === m && { opacity: 1, backgroundColor: tc.volt, borderWidth: 1.5, borderColor: tc.line },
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
          placeholderTextColor={tc.inkTertiary}
          style={[styles.titleInput, { color: tc.ink, borderBottomColor: tc.line }]}
        />

        <TextInput
          value={content}
          onChangeText={setContent}
          multiline
          placeholder="Hôm nay của bạn thế nào? Có điều gì đáng nhớ hay khiến bạn thấy bình yên?"
          placeholderTextColor={tc.inkTertiary}
          style={[styles.bodyInput, { backgroundColor: tc.bg, borderColor: tc.line, color: tc.ink }]}
        />

        <View style={[styles.highlightBox, { backgroundColor: tc.surfaceAlt, borderColor: tc.line }]}>
          <Ionicons name="sparkles" size={15} color={tc.signal} />
          <TextInput
            value={highlight}
            onChangeText={setHighlight}
            placeholder="Điểm nhấn nhỏ hôm nay..."
            placeholderTextColor={tc.inkTertiary}
            style={[styles.highlightInput, { color: tc.ink }]}
          />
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
                  { backgroundColor: active ? tc.darkPlate : tc.surface, borderColor: tc.line },
                ]}
              >
                <Text style={[styles.tagText, { color: active ? tc.volt : tc.ink }]}>{t}</Text>
              </Pressable>
            );
          })}
        </View>

        <HardwareKey
          shadowColor={tc.line}
          onPress={handleSave}
          style={[styles.saveBtn, { backgroundColor: tc.volt, borderColor: tc.line }]}
        >
          <Ionicons name="checkmark" size={18} color={tc.onVolt} />
          <Text style={[styles.saveBtnText, { color: tc.onVolt }]}>
            {savedFlag ? 'SAVED ✓' : 'COMMIT ENTRY'}
          </Text>
        </HardwareKey>
      </View>

      {/* Archive */}
      <View style={[styles.archiveHead, { borderTopColor: tc.line }]}>
        <Text style={[styles.sectionTitle, { color: tc.ink }]}>ARCHIVE</Text>
        <View style={[styles.searchBox, { backgroundColor: tc.surface, borderColor: tc.line }]}>
          <Ionicons name="search" size={14} color={tc.inkTertiary} />
          <TextInput
            value={query}
            onChangeText={setQuery}
            placeholder="Tìm..."
            placeholderTextColor={tc.inkTertiary}
            style={[styles.searchInput, { color: tc.ink }]}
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
                { backgroundColor: active ? tc.darkPlate : tc.surface, borderColor: tc.line },
              ]}
            >
              <Text style={[styles.filterText, { color: active ? tc.volt : tc.ink }]}>{t}</Text>
            </Pressable>
          );
        })}
      </ScrollView>

      <View style={{ gap: 10 }}>
        {filteredDiaries.length === 0 ? (
          <View
            style={[
              styles.card,
              {
                alignItems: 'center',
                paddingVertical: 24,
                backgroundColor: tc.surface,
                borderColor: tc.line,
              },
            ]}
          >
            <Text style={{ color: tc.inkSecondary, fontSize: 13.5 }}>
              Chưa có bài nhật ký nào khớp bộ lọc.
            </Text>
          </View>
        ) : (
          filteredDiaries.map((d) => (
            <Pressable
              key={d.id}
              onPress={() => {
                Haptics.selectionAsync();
                onChangeDate(d.date);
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
              style={[styles.card, { gap: 6, backgroundColor: tc.surface, borderColor: tc.line }]}
            >
              <View style={styles.archiveTop}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                  <Text style={[styles.archiveDate, { color: tc.inkSecondary }]}>
                    {formatReadableDate(d.date)} ({d.date})
                  </Text>
                  <View style={[styles.archiveTag, { backgroundColor: tc.volt, borderColor: tc.line }]}>
                    <Text style={[styles.archiveTagText, { color: tc.onVolt }]}>{d.tag}</Text>
                  </View>
                  <Text style={{ fontSize: 14 }}>{MOOD_META[d.mood].emoji}</Text>
                </View>
              </View>
              <Text style={[styles.archiveTitle, { color: tc.ink }]}>{d.title}</Text>
              <Text style={[styles.archiveBody, { color: tc.inkSecondary }]} numberOfLines={3}>
                {d.content}
              </Text>
              {d.highlight ? (
                <Text style={[styles.archiveHighlight, { color: tc.cobalt }]}>✦ {d.highlight}</Text>
              ) : null}
            </Pressable>
          ))
        )}
      </View>
        </>
      )}
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: 'transparent' },
  content: { paddingHorizontal: 14, paddingTop: 12, paddingBottom: 162, gap: 13 },
  header: { borderBottomWidth: 1.5, borderBottomColor: COLORS.ink, paddingBottom: 6 },
  sub: { fontFamily: MONO, fontSize: 10, fontWeight: '700', letterSpacing: 1, color: COLORS.inkSecondary },
  title: { fontFamily: DISPLAY, fontSize: 28, letterSpacing: -0.6, color: COLORS.ink },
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
});
