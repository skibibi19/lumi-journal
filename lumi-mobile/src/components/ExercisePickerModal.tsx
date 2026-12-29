import React, { useMemo, useState } from 'react';
import {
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
  type EquipmentType,
  type ExerciseDef,
  type MuscleGroup,
} from '../types';
import { DISPLAY, MONO, SANS, SANS_BOLD, useTheme } from '../theme';
import { GlassCard } from './LiquidGlass';
import { useLayout } from '../lib/layoutContext';

interface CandidateOption {
  id: string;
  name: string;
  confidence: number;
}

interface ExercisePickerModalProps {
  visible: boolean;
  rawQuery?: string;
  candidates?: CandidateOption[];
  catalog: ExerciseDef[];
  onClose: () => void;
  onSelect: (exercise: ExerciseDef, learnedAlias?: string) => void;
  onCreateCustom: (exercise: ExerciseDef) => void;
}

const MUSCLE_KEYS: MuscleGroup[] = [
  'chest',
  'back',
  'legs',
  'shoulders',
  'arms',
  'core',
  'cardio',
  'other',
];

const EQUIP_LIST: Array<{ id: EquipmentType; label: string }> = [
  { id: 'barbell', label: 'Đòn' },
  { id: 'dumbbell', label: 'Tạ đơn' },
  { id: 'machine', label: 'Máy' },
  { id: 'cable', label: 'Cáp' },
  { id: 'bodyweight', label: 'Body' },
  { id: 'other', label: 'Khác' },
];

export const ExercisePickerModal: React.FC<ExercisePickerModalProps> = ({
  visible,
  rawQuery = '',
  candidates = [],
  catalog,
  onClose,
  onSelect,
  onCreateCustom,
}) => {
  const { theme } = useTheme();
  const lp = useLayout();
  const tc = theme.colors;
  const [search, setSearch] = useState(rawQuery);
  const [filterMuscle, setFilterMuscle] = useState<MuscleGroup | 'all'>('all');
  const [creating, setCreating] = useState(false);
  const [newName, setNewName] = useState(rawQuery);
  const [newMuscle, setNewMuscle] = useState<MuscleGroup>('chest');
  const [newEquip, setNewEquip] = useState<EquipmentType>('barbell');

  React.useEffect(() => {
    if (visible) {
      setSearch(rawQuery);
      setNewName(rawQuery);
      setCreating(false);
      setFilterMuscle('all');
    }
  }, [visible, rawQuery]);

  const filtered = useMemo(() => {
    const q = search.toLowerCase().trim();
    return catalog.filter((ex) => {
      if (filterMuscle !== 'all' && ex.muscleGroup !== filterMuscle) return false;
      if (!q) return true;
      return (
        ex.canonicalName.toLowerCase().includes(q) ||
        ex.aliases.some((a) => a.toLowerCase().includes(q))
      );
    });
  }, [catalog, search, filterMuscle]);

  const handleConfirmNew = () => {
    const clean = newName.trim();
    if (!clean) return;
    const slug = `custom_${clean
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/đ/g, 'd')
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_|_$/g, '')
      .slice(0, 32)}_${Date.now().toString(36).slice(-4)}`;

    const aliasSet = new Set<string>([clean.toLowerCase()]);
    if (rawQuery.trim() && rawQuery.trim().toLowerCase() !== clean.toLowerCase()) {
      aliasSet.add(rawQuery.trim().toLowerCase());
    }

    const created: ExerciseDef = {
      id: slug,
      canonicalName: clean,
      muscleGroup: newMuscle,
      equipment: newEquip,
      aliases: Array.from(aliasSet),
      isCustom: true,
    };
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    onCreateCustom(created);
    onClose();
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
            <View style={{ flex: 1 }}>
              <Text style={[styles.sub, { fontFamily: lp.eyebrowFont, color: lp.muted }]}>
                {rawQuery ? `KHỚP TÊN BÀI // "${rawQuery}"` : 'EXERCISE CATALOG'}
              </Text>
              <Text style={[styles.title, { fontFamily: lp.titleFont, fontStyle: lp.titleItalic ? 'italic' : 'normal', color: lp.ink }]}>
                {rawQuery ? 'Xác nhận bài tập chuẩn' : 'Chọn bài tập'}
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
            {/* Top AI Suggestions */}
            {candidates.length > 0 && (
              <GlassCard
                variant={theme.isDark ? 'dark' : 'light'}
                radius={20}
                contentStyle={{ padding: 12, gap: 8 }}
              >
                <Text style={[styles.sectionLbl, { color: tc.cobalt }]}>
                  ✨ AI ĐỀ XUẤT KHỚP NHẤT (CHẠM ĐỂ LƯU ALIAS)
                </Text>
                {candidates.map((cand) => {
                  const def = catalog.find((e) => e.id === cand.id);
                  if (!def) return null;
                  const meta = MUSCLE_META[def.muscleGroup];
                  return (
                    <Pressable
                      key={cand.id}
                      onPress={() => {
                        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
                        onSelect(def, rawQuery || undefined);
                        onClose();
                      }}
                      style={[
                        styles.candRow,
                        { backgroundColor: tc.surface, borderColor: tc.line },
                      ]}
                    >
                      <View style={[styles.mDot, { backgroundColor: meta.color }]} />
                      <View style={{ flex: 1 }}>
                        <Text style={[styles.exName, { color: tc.ink }]}>{def.canonicalName}</Text>
                        <Text style={[styles.exMeta, { color: tc.inkSecondary }]}>
                          {meta.label} · {def.equipment}
                        </Text>
                      </View>
                      <View style={[styles.pctPill, { backgroundColor: tc.volt }]}>
                        <Text style={{ fontFamily: MONO, fontSize: 10, color: tc.onVolt }}>
                          {Math.round(cand.confidence * 100)}%
                        </Text>
                      </View>
                    </Pressable>
                  );
                })}
              </GlassCard>
            )}

            {/* Toggle create custom */}
            <Pressable
              onPress={() => {
                Haptics.selectionAsync();
                setCreating((v) => !v);
              }}
              style={[
                styles.createToggle,
                { backgroundColor: creating ? tc.darkPlate : tc.volt, borderColor: tc.line },
              ]}
            >
              <Ionicons
                name={creating ? 'chevron-up' : 'add-circle-outline'}
                size={18}
                color={creating ? tc.volt : tc.onVolt}
              />
              <Text style={{ fontFamily: MONO, fontSize: 11.5, color: creating ? tc.volt : tc.onVolt }}>
                {creating ? 'ẨN FORM TẠO BÀI MỚI' : 'TẠO BÀI TẬP MỚI'}
              </Text>
            </Pressable>

            {creating && (
              <GlassCard
                variant={theme.isDark ? 'dark' : 'light'}
                radius={20}
                contentStyle={{ padding: 13, gap: 10 }}
              >
                <TextInput
                  value={newName}
                  onChangeText={setNewName}
                  placeholder="VD: Incline Machine Chest Press"
                  placeholderTextColor={tc.inkTertiary}
                  style={[styles.input, { backgroundColor: tc.surface, borderColor: tc.line, color: tc.ink }]}
                />
                <View style={styles.chipWrap}>
                  {MUSCLE_KEYS.map((mk) => (
                    <Pressable
                      key={mk}
                      onPress={() => setNewMuscle(mk)}
                      style={[
                        styles.smallChip,
                        {
                          backgroundColor: newMuscle === mk ? MUSCLE_META[mk].color : tc.bg,
                          borderColor: tc.line,
                        },
                      ]}
                    >
                      <Text
                        style={{
                          fontFamily: MONO,
                          fontSize: 9.5,
                          color: newMuscle === mk ? '#FFFFFF' : tc.ink,
                        }}
                      >
                        {MUSCLE_META[mk].label}
                      </Text>
                    </Pressable>
                  ))}
                </View>
                <View style={styles.chipWrap}>
                  {EQUIP_LIST.map((eq) => (
                    <Pressable
                      key={eq.id}
                      onPress={() => setNewEquip(eq.id)}
                      style={[
                        styles.smallChip,
                        {
                          backgroundColor: newEquip === eq.id ? tc.darkPlate : tc.bg,
                          borderColor: tc.line,
                        },
                      ]}
                    >
                      <Text
                        style={{
                          fontFamily: MONO,
                          fontSize: 9.5,
                          color: newEquip === eq.id ? tc.volt : tc.ink,
                        }}
                      >
                        {eq.label}
                      </Text>
                    </Pressable>
                  ))}
                </View>
                <Pressable
                  onPress={handleConfirmNew}
                  style={[styles.confirmNewBtn, { backgroundColor: tc.signal, borderColor: tc.line }]}
                >
                  <Text style={{ fontFamily: MONO, fontSize: 12, color: tc.onSignal }}>
                    LƯU BÀI MỚI & CHỌN
                  </Text>
                </Pressable>
              </GlassCard>
            )}

            {/* Search & Muscle Filter */}
            <View style={[styles.searchBox, { backgroundColor: tc.surface, borderColor: tc.line }]}>
              <Ionicons name="search" size={16} color={tc.inkTertiary} />
              <TextInput
                value={search}
                onChangeText={setSearch}
                placeholder="Tìm theo tên Anh/Việt hoặc alias..."
                placeholderTextColor={tc.inkTertiary}
                style={[styles.searchInput, { color: tc.ink }]}
              />
            </View>

            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
              <Pressable
                onPress={() => setFilterMuscle('all')}
                style={[
                  styles.smallChip,
                  {
                    backgroundColor: filterMuscle === 'all' ? tc.darkPlate : tc.surface,
                    borderColor: tc.line,
                  },
                ]}
              >
                <Text style={{ fontFamily: MONO, fontSize: 10, color: filterMuscle === 'all' ? tc.volt : tc.ink }}>
                  Tất cả ({catalog.length})
                </Text>
              </Pressable>
              {MUSCLE_KEYS.map((mk) => (
                <Pressable
                  key={mk}
                  onPress={() => setFilterMuscle(mk)}
                  style={[
                    styles.smallChip,
                    {
                      backgroundColor: filterMuscle === mk ? MUSCLE_META[mk].color : tc.surface,
                      borderColor: tc.line,
                    },
                  ]}
                >
                  <Text style={{ fontFamily: MONO, fontSize: 10, color: filterMuscle === mk ? '#FFFFFF' : tc.ink }}>
                    {MUSCLE_META[mk].label}
                  </Text>
                </Pressable>
              ))}
            </ScrollView>

            {/* Full Catalog */}
            <View style={{ gap: 7 }}>
              {filtered.map((ex) => {
                const meta = MUSCLE_META[ex.muscleGroup];
                return (
                  <Pressable
                    key={ex.id}
                    onPress={() => {
                      Haptics.selectionAsync();
                      onSelect(ex, rawQuery || undefined);
                      onClose();
                    }}
                    style={[styles.candRow, { backgroundColor: tc.surface, borderColor: tc.line }]}
                  >
                    <View style={[styles.mDot, { backgroundColor: meta.color }]} />
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.exName, { color: tc.ink }]}>{ex.canonicalName}</Text>
                      <Text style={[styles.exMeta, { color: tc.inkSecondary }]} numberOfLines={1}>
                        {meta.label} · {ex.aliases.slice(0, 3).join(', ')}
                      </Text>
                    </View>
                    <Ionicons name="add-circle-outline" size={20} color={tc.inkSecondary} />
                  </Pressable>
                );
              })}
            </View>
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
  title: { fontFamily: DISPLAY, fontSize: 20, marginTop: 1 },
  closeBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    borderWidth: 1.2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  body: { padding: 14, gap: 12, paddingBottom: 32 },
  sectionLbl: { fontFamily: MONO, fontSize: 9.5, letterSpacing: 0.6 },
  candRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderWidth: 1,
    borderRadius: 16,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  mDot: { width: 10, height: 10, borderRadius: 5 },
  exName: { fontFamily: SANS_BOLD, fontSize: 13.5 },
  exMeta: { fontFamily: SANS, fontSize: 11, marginTop: 1 },
  pctPill: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999 },
  createToggle: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    paddingVertical: 11,
    borderRadius: 16,
    borderWidth: 1.2,
  },
  input: { borderWidth: 1.2, borderRadius: 14, paddingHorizontal: 12, paddingVertical: 10, fontFamily: SANS, fontSize: 14 },
  chipWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  smallChip: { borderWidth: 1, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 5 },
  confirmNewBtn: { borderWidth: 1.2, borderRadius: 14, paddingVertical: 11, alignItems: 'center' },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderWidth: 1.2,
    borderRadius: 16,
    paddingHorizontal: 12,
    paddingVertical: 9,
  },
  searchInput: { flex: 1, fontFamily: SANS, fontSize: 14, padding: 0 },
});
