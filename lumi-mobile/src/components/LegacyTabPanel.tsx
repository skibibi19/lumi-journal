import React, { useMemo, useRef, useState } from 'react';
import {
  Alert,
  Image,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import * as Sharing from 'expo-sharing';
import * as Haptics from 'expo-haptics';
import { Ionicons } from '@expo/vector-icons';
import ViewShot from 'react-native-view-shot';
import type {
  DailyWeightMap,
  DiaryEntry,
  LifeArc,
  LogEntry,
  StrengthSession,
  TimeCapsule,
  UserSettings,
} from '../types';
import {
  computeMonthlyPosterSummary,
  createTimeCapsule,
  evaluateTimeCapsules,
  findThrowbackMemories,
  groupEntriesByLifeArc,
} from '../lib/legacyEngine';
import { persistPhotoToDocuments } from '../lib/photoHelpers';
import { playSound } from '../lib/soundEngine';
import { useLayout } from '../lib/layoutContext';
import { DISPLAY, DISPLAY_BLACK, MONO, SANS, SANS_BOLD } from '../theme';
import { AnimatedBar } from './AppleMotion';
import { TapeLabel } from './ArtElements';
import { LayoutCard } from './LayoutPrimitives';

interface LegacyTabPanelProps {
  todayKey: string;
  entries: LogEntry[];
  diaries: DiaryEntry[];
  sessions: StrengthSession[];
  weightsMap: DailyWeightMap;
  settings: UserSettings;
  streak: number;
  onSaveSettings: (next: UserSettings) => void;
  onOpenDayOverview: (dateKey: string) => void;
}

const LOCK_OPTIONS: Array<30 | 90 | 180 | 365> = [30, 90, 180, 365];
const ARC_COLORS = ['#FF4D00', '#0057FF', '#16A34A', '#9333EA', '#E11D48'];

export const LegacyTabPanel: React.FC<LegacyTabPanelProps> = ({
  todayKey,
  entries,
  diaries,
  sessions,
  weightsMap,
  settings,
  streak,
  onSaveSettings,
  onOpenDayOverview,
}) => {
  const lp = useLayout();
  const posterRef = useRef<React.ElementRef<typeof ViewShot> | null>(null);
  const [exportingPoster, setExportingPoster] = useState(false);

  // New Time Capsule draft
  const [capTitle, setCapTitle] = useState('');
  const [capMsg, setCapMsg] = useState('');
  const [lockDays, setLockDays] = useState<30 | 90 | 180 | 365>(90);
  const [capPhotoUri, setCapPhotoUri] = useState<string | undefined>();

  // New Life Arc draft
  const [arcTitle, setArcTitle] = useState('');
  const [arcGoal, setArcGoal] = useState('');

  // Before / After interactive comparison slider (0..100%)
  const [sliderPct, setSliderPct] = useState(50);

  const monthKey = todayKey.slice(0, 7);
  const poster = useMemo(
    () => computeMonthlyPosterSummary({ monthKey, entries, diaries, sessions }),
    [monthKey, entries, diaries, sessions]
  );

  const capsules = useMemo(
    () =>
      evaluateTimeCapsules({
        capsules: settings.timeCapsules ?? [],
        todayKey,
        weightsMap,
        sessions,
      }),
    [settings.timeCapsules, todayKey, weightsMap, sessions]
  );

  const throwbacks = useMemo(
    () => findThrowbackMemories({ todayKey, diaries, entries }),
    [todayKey, diaries, entries]
  );

  const arcStats = useMemo(
    () => groupEntriesByLifeArc(settings.lifeArcs ?? [], entries, diaries),
    [settings.lifeArcs, entries, diaries]
  );

  const progressPhotos = useMemo(() => {
    const all = [...entries, ...diaries]
      .filter((x) => Boolean(x.photoUri))
      .sort((a, b) => a.date.localeCompare(b.date));
    return {
      before: all[0]?.photoUri,
      beforeDate: all[0]?.date,
      after: all.length > 1 ? all[all.length - 1]?.photoUri : undefined,
      afterDate: all.length > 1 ? all[all.length - 1]?.date : undefined,
    };
  }, [entries, diaries]);

  const handlePickCapsulePhoto = async () => {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) return;
    const res = await ImagePicker.launchImageLibraryAsync({
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.72,
    });
    if (!res.canceled && res.assets[0]) {
      setCapPhotoUri(
        persistPhotoToDocuments(res.assets[0].uri, `capsule-${Date.now()}`)
      );
    }
  };

  const handleSealCapsule = () => {
    if (!capTitle.trim() && !capMsg.trim()) {
      Alert.alert('Thiếu nội dung', 'Viết 1 lời nhắn gửi tương lai trước khi niêm phong hộp thời gian nhé.');
      return;
    }
    const created: TimeCapsule = createTimeCapsule({
      title: capTitle,
      message: capMsg,
      lockDays,
      todayKey,
      photoUri: capPhotoUri,
      weightsMap,
      sessions,
      streak,
    });
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    playSound('success', lp.id);
    onSaveSettings({
      ...settings,
      timeCapsules: [created, ...(settings.timeCapsules ?? [])],
    });
    setCapTitle('');
    setCapMsg('');
    setCapPhotoUri(undefined);
  };

  const handleAddArc = () => {
    if (!arcTitle.trim()) return;
    const nextArc: LifeArc = {
      id: `arc-${Date.now()}`,
      title: arcTitle.trim(),
      startDate: todayKey,
      accentColor: ARC_COLORS[(settings.lifeArcs?.length ?? 0) % ARC_COLORS.length],
      goalNote: arcGoal.trim() || undefined,
    };
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    playSound('success', lp.id);
    onSaveSettings({
      ...settings,
      lifeArcs: [nextArc, ...(settings.lifeArcs ?? [])],
    });
    setArcTitle('');
    setArcGoal('');
  };

  const handleExportPoster = async () => {
    if (Platform.OS === 'web') {
      Alert.alert('Xuất Poster 9:16 trên iPhone', 'Tính năng lưu ảnh PNG 9:16 hoạt động trực tiếp trên iPhone / Android.');
      return;
    }
    try {
      setExportingPoster(true);
      const uri = await posterRef.current?.capture?.();
      if (!uri) throw new Error('Không chụp được khung Poster.');
      if (await Sharing.isAvailableAsync()) {
        await Sharing.shareAsync(uri, {
          mimeType: 'image/png',
          dialogTitle: `Vault Poster ${poster.monthLabel}`,
        });
      }
      playSound('success', lp.id);
    } catch (err) {
      Alert.alert('Không xuất được Poster', err instanceof Error ? err.message : 'Thử lại sau nhé.');
    } finally {
      setExportingPoster(false);
    }
  };

  return (
    <View style={{ gap: 13 }}>
      {/* 1. ON THIS DAY THROWBACKS */}
      {throwbacks.length > 0 && (
        <LayoutCard contentStyle={{ padding: 13, gap: 9 }} routeColor={lp.accent2}>
          <Text style={[styles.microLbl, { fontFamily: lp.monoFont, color: lp.accent3 }]}>
            ✦ NGÀY NÀY KỲ TRƯỚC (THROWBACK)
          </Text>
          {throwbacks.map((tb) => (
            <Pressable
              key={tb.dateKey}
              onPress={() => onOpenDayOverview(tb.dateKey)}
              style={[
                styles.tbRow,
                { backgroundColor: lp.surfaceAlt, borderColor: lp.border, borderRadius: lp.innerRadius },
              ]}
            >
              <View style={{ flex: 1 }}>
                <Text style={{ fontFamily: lp.monoFont, fontSize: 9.5, color: lp.accent }}>
                  {tb.label.toUpperCase()} · {tb.dateKey}
                </Text>
                <Text style={{ fontFamily: lp.boldFont, fontSize: 13, color: lp.ink }} numberOfLines={2}>
                  {tb.summary}
                </Text>
              </View>
              <Ionicons name="chevron-forward" size={16} color={lp.muted} />
            </Pressable>
          ))}
        </LayoutCard>
      )}

      {/* 2. TIME CAPSULE (30 / 90 / 180 / 365 DAYS) */}
      <LayoutCard contentStyle={{ padding: 14, gap: 10 }} routeColor={lp.accent}>
        <View style={styles.rowBetween}>
          <View>
            <Text style={[styles.microLbl, { fontFamily: lp.monoFont, color: lp.muted }]}>
              TIME CAPSULE // GỬI TƯƠNG LAI
            </Text>
            <Text style={[styles.cardTitle, { fontFamily: lp.cardTitleFont, color: lp.ink }]}>
              Hộp Thời Gian ({capsules.length})
            </Text>
          </View>
          <TapeLabel text={`${lockDays}D LOCK`} bg={lp.accent2} color={lp.onAccent2} style={{ borderRadius: lp.chipRadius }} />
        </View>

        <View style={{ flexDirection: 'row', gap: 6 }}>
          {LOCK_OPTIONS.map((d) => {
            const active = lockDays === d;
            return (
              <Pressable
                key={d}
                onPress={() => {
                  Haptics.selectionAsync();
                  setLockDays(d);
                }}
                style={[
                  styles.lockChip,
                  {
                    backgroundColor: active ? lp.accent : lp.surfaceAlt,
                    borderColor: active ? 'transparent' : lp.border,
                    borderRadius: lp.chipRadius,
                  },
                ]}
              >
                <Text style={{ fontFamily: lp.monoFont, fontSize: 10, color: active ? lp.onAccent : lp.ink }}>
                  {d} NGÀY
                </Text>
              </Pressable>
            );
          })}
        </View>

        <TextInput
          value={capTitle}
          onChangeText={setCapTitle}
          placeholder="Tiêu đề hộp (VD: Gửi tôi sau 90 ngày Cut)..."
          placeholderTextColor={lp.tertiary}
          style={[styles.input, { backgroundColor: lp.surfaceAlt, borderColor: lp.border, color: lp.ink, borderRadius: lp.inputRadius }]}
        />
        <TextInput
          value={capMsg}
          onChangeText={setCapMsg}
          multiline
          placeholder="Lời nhắn, mục tiêu cân nặng / 1RM cho chính mình tương lai..."
          placeholderTextColor={lp.tertiary}
          style={[styles.input, { minHeight: 68, textAlignVertical: 'top', backgroundColor: lp.surfaceAlt, borderColor: lp.border, color: lp.ink, borderRadius: lp.inputRadius }]}
        />

        <View style={{ flexDirection: 'row', gap: 8 }}>
          <Pressable
            onPress={handlePickCapsulePhoto}
            style={[
              styles.secBtn,
              { backgroundColor: lp.surfaceAlt, borderColor: lp.border, borderRadius: lp.buttonRadius },
            ]}
          >
            <Ionicons name="image-outline" size={15} color={lp.ink} />
            <Text style={{ fontFamily: lp.monoFont, fontSize: 10, color: lp.ink }}>
              {capPhotoUri ? 'ĐÃ GẮN ẢNH ✓' : 'ẢNH BEFORE'}
            </Text>
          </Pressable>
          <Pressable
            onPress={handleSealCapsule}
            style={[
              styles.secBtn,
              { flex: 1.4, backgroundColor: lp.accent, borderColor: 'transparent', borderRadius: lp.buttonRadius },
            ]}
          >
            <Ionicons name="lock-closed" size={14} color={lp.onAccent} />
            <Text style={{ fontFamily: lp.monoFont, fontSize: 10.5, color: lp.onAccent }}>
              NIÊM PHONG {lockDays} NGÀY
            </Text>
          </Pressable>
        </View>

        {capsules.map((item) => (
          <View
            key={item.capsule.id}
            style={[
              styles.capCard,
              { backgroundColor: lp.surfaceAlt, borderColor: item.isUnlocked ? '#16A34A' : lp.border, borderRadius: lp.innerRadius },
            ]}
          >
            <View style={styles.rowBetween}>
              <Text style={{ fontFamily: lp.boldFont, fontSize: 13.5, color: lp.ink, flex: 1 }} numberOfLines={1}>
                {item.isUnlocked ? '🔓 ' : '🔒 '}
                {item.capsule.title}
              </Text>
              <Text style={{ fontFamily: lp.monoFont, fontSize: 9.5, color: item.isUnlocked ? '#16A34A' : lp.accent3 }}>
                {item.isUnlocked ? 'ĐÃ MỞ KHÓA' : `CÒN ${item.daysRemaining}D`}
              </Text>
            </View>
            <AnimatedBar
              ratio={item.progressRatio}
              color={item.isUnlocked ? '#16A34A' : lp.accent}
              trackColor={lp.cardBg}
              height={6}
            />
            {item.isUnlocked ? (
              <View style={{ gap: 4 }}>
                <Text style={{ fontFamily: SANS, fontSize: 12.5, color: lp.ink }}>
                  {item.capsule.message}
                </Text>
                <Text style={{ fontFamily: lp.monoFont, fontSize: 9.5, color: lp.muted }}>
                  ĐỐI CHIẾU: {item.weightDeltaKg !== null ? `Cân ${item.weightDeltaKg > 0 ? '+' : ''}${item.weightDeltaKg}kg` : 'Cân —'}
                  {item.best1RMDeltaKg !== null ? ` · 1RM ${item.best1RMDeltaKg > 0 ? '+' : ''}${item.best1RMDeltaKg}kg` : ''}
                </Text>
              </View>
            ) : (
              <Text style={{ fontFamily: lp.monoFont, fontSize: 9.5, color: lp.muted }}>
                Mở khóa ngày {item.capsule.unlockDate} · Lưu mốc: {item.capsule.snapshotWeightKg ? `${item.capsule.snapshotWeightKg}kg` : '—'} · 1RM {item.capsule.snapshotBest1RM ?? '—'}kg
              </Text>
            )}
          </View>
        ))}
      </LayoutCard>

      {/* 3. LIFE ARCS (CHƯƠNG ĐỜI) */}
      <LayoutCard contentStyle={{ padding: 14, gap: 10 }} routeColor={lp.accent3}>
        <Text style={[styles.microLbl, { fontFamily: lp.monoFont, color: lp.muted }]}>
          LIFE ARCS // CHƯƠNG HÀNH TRÌNH
        </Text>
        <View style={{ flexDirection: 'row', gap: 7 }}>
          <TextInput
            value={arcTitle}
            onChangeText={setArcTitle}
            placeholder="Tên chương (VD: Chương 1 · Săn S-Rank Mùa Đông)"
            placeholderTextColor={lp.tertiary}
            style={[styles.input, { flex: 1, minWidth: 0, backgroundColor: lp.surfaceAlt, borderColor: lp.border, color: lp.ink, borderRadius: lp.inputRadius }]}
          />
          <Pressable
            onPress={handleAddArc}
            style={[styles.addArcBtn, { backgroundColor: lp.accent2, borderRadius: lp.inputRadius }]}
          >
            <Ionicons name="add" size={18} color={lp.onAccent2} />
          </Pressable>
        </View>
        {arcStats.length === 0 ? (
          <Text style={{ fontFamily: SANS, fontSize: 12, color: lp.muted }}>
            Tạo Chương Đời đầu tiên để Vault tự gom số ngày kỷ luật & buổi tập theo từng chặng hành trình.
          </Text>
        ) : (
          arcStats.map(({ arc, daysCount, workoutsCount, diariesCount }) => (
            <View
              key={arc.id}
              style={[
                styles.arcRow,
                {
                  backgroundColor: lp.surfaceAlt,
                  borderColor: lp.border,
                  borderLeftColor: arc.accentColor,
                  borderRadius: lp.innerRadius,
                },
              ]}
            >
              <Text style={{ fontFamily: lp.boldFont, fontSize: 13.5, color: lp.ink }}>{arc.title}</Text>
              <Text style={{ fontFamily: lp.monoFont, fontSize: 9.5, color: lp.muted }}>
                TỪ {arc.startDate} · {daysCount} NGÀY · {workoutsCount} TẬP · {diariesCount} SỔ
              </Text>
            </View>
          ))
        )}
      </LayoutCard>

      {/* 4. BEFORE / AFTER VISUAL COMPARISON SLIDER */}
      {progressPhotos.before && progressPhotos.after && (
        <LayoutCard contentStyle={{ padding: 14, gap: 10 }} routeColor={lp.accent2}>
          <View style={styles.rowBetween}>
            <Text style={[styles.cardTitle, { fontFamily: lp.cardTitleFont, color: lp.ink }]}>
              So sánh Trước / Sau
            </Text>
            <Text style={{ fontFamily: lp.monoFont, fontSize: 9.5, color: lp.muted }}>
              {progressPhotos.beforeDate?.slice(5)} → {progressPhotos.afterDate?.slice(5)}
            </Text>
          </View>
          <View style={styles.compareBox}>
            <Image source={{ uri: progressPhotos.after }} style={StyleSheet.absoluteFill} resizeMode="cover" />
            <View style={[styles.compareLeftMask, { width: `${sliderPct}%` }]}>
              <Image source={{ uri: progressPhotos.before }} style={{ width: 320, height: 220 }} resizeMode="cover" />
            </View>
            <View style={[styles.compareDivider, { left: `${sliderPct}%` }]} />
          </View>
          <View style={{ flexDirection: 'row', gap: 6 }}>
            {[15, 35, 50, 65, 85].map((p) => (
              <Pressable
                key={p}
                onPress={() => {
                  Haptics.selectionAsync();
                  setSliderPct(p);
                }}
                style={[
                  styles.lockChip,
                  {
                    backgroundColor: sliderPct === p ? lp.accent : lp.surfaceAlt,
                    borderColor: sliderPct === p ? 'transparent' : lp.border,
                    borderRadius: lp.chipRadius,
                  },
                ]}
              >
                <Text style={{ fontFamily: lp.monoFont, fontSize: 9.5, color: sliderPct === p ? lp.onAccent : lp.ink }}>
                  {p}%
                </Text>
              </Pressable>
            ))}
          </View>
        </LayoutCard>
      )}

      {/* 5. 9:16 MONTHLY SUMMARY POSTER (EXPORTABLE VIA VIEW-SHOT) */}
      <LayoutCard contentStyle={{ padding: 14, gap: 11 }} routeColor={lp.accent}>
        <View style={styles.rowBetween}>
          <View>
            <Text style={[styles.microLbl, { fontFamily: lp.monoFont, color: lp.muted }]}>
              9:16 STORY EXPORT // {lp.id.toUpperCase()} EDITION
            </Text>
            <Text style={[styles.cardTitle, { fontFamily: lp.cardTitleFont, color: lp.ink }]}>
              Poster Tổng Kết {poster.monthLabel}
            </Text>
          </View>
          <TapeLabel text={`RANK ${poster.grade}`} bg={lp.oledBg} color="#D4FF00" style={{ borderRadius: lp.chipRadius }} />
        </View>

        <ViewShot ref={posterRef} options={{ format: 'png', quality: 0.95 }}>
          <View
            style={[
              styles.posterCanvas,
              {
                backgroundColor: lp.isPaperRoll ? '#FAFBF8' : lp.oledBg,
                borderColor: lp.accent2,
              },
            ]}
          >
            <View style={styles.rowBetween}>
              <Text style={{ fontFamily: MONO, fontSize: 9.5, color: lp.isPaperRoll ? '#1C201C' : '#D4FF00' }}>
                VAULT // {poster.monthLabel}
              </Text>
              <Text style={{ fontFamily: MONO, fontSize: 9.5, color: lp.isPaperRoll ? '#555' : '#9CA3AF' }}>
                {(settings.name || 'PLAYER').toUpperCase()}
              </Text>
            </View>

            <View style={{ alignItems: 'center', paddingVertical: 8 }}>
              <Text style={{ fontFamily: MONO, fontSize: 9, color: lp.isPaperRoll ? '#666' : '#9CA3AF' }}>
                MONTHLY EVALUATION
              </Text>
              <Text
                style={{
                  fontFamily: DISPLAY_BLACK,
                  fontSize: 52,
                  lineHeight: 56,
                  color: lp.isPaperRoll ? '#111' : '#D4FF00',
                }}
              >
                {poster.grade}
              </Text>
              <Text style={{ fontFamily: MONO, fontSize: 10.5, color: lp.isPaperRoll ? '#333' : '#F7F6F0' }}>
                {poster.loggedDays} NGÀY KỶ LUẬT · {poster.totalPRs} PR MỚI
              </Text>
            </View>

            <View style={styles.posterGrid}>
              {[
                { k: 'BUỔI TẬP', v: String(poster.totalWorkouts) },
                { k: 'VOLUME TẠ', v: `${poster.totalVolumeKg.toLocaleString('vi-VN')}kg` },
                { k: 'CARDIO', v: `${poster.totalCardioKm} km` },
                { k: 'TB ĐẠM/NGÀY', v: `${poster.avgProteinG} g` },
                { k: 'ĐỐT TỔNG', v: `+${poster.totalBurnedKcal}` },
                { k: 'NHẬT KÝ', v: `${poster.diaryCount} bài` },
              ].map((cell) => (
                <View
                  key={cell.k}
                  style={[
                    styles.posterCell,
                    {
                      backgroundColor: lp.isPaperRoll
                        ? 'rgba(0,0,0,0.04)'
                        : 'rgba(255,255,255,0.07)',
                    },
                  ]}
                >
                  <Text style={{ fontFamily: MONO, fontSize: 8.5, color: lp.isPaperRoll ? '#555' : '#9CA3AF' }}>
                    {cell.k}
                  </Text>
                  <Text style={{ fontFamily: DISPLAY, fontSize: 15, color: lp.isPaperRoll ? '#111' : '#FFFFFF' }}>
                    {cell.v}
                  </Text>
                </View>
              ))}
            </View>

            <Text
              style={{
                fontFamily: MONO,
                fontSize: 8.5,
                textAlign: 'center',
                color: lp.isPaperRoll ? '#666' : 'rgba(255,255,255,0.52)',
                marginTop: 6,
              }}
            >
              GENERATED OFFLINE BY VAULT v3.3
            </Text>
          </View>
        </ViewShot>

        <Pressable
          onPress={handleExportPoster}
          disabled={exportingPoster}
          style={[
            styles.exportBtn,
            { backgroundColor: lp.accent, borderRadius: lp.buttonRadius },
          ]}
        >
          <Ionicons name="share-outline" size={16} color={lp.onAccent} />
          <Text style={{ fontFamily: lp.monoFont, fontSize: 11, color: lp.onAccent }}>
            {exportingPoster ? 'ĐANG XUẤT PNG 9:16...' : 'XUẤT POSTER TỔNG KẾT 9:16 (PNG)'}
          </Text>
        </Pressable>
      </LayoutCard>
    </View>
  );
};

const styles = StyleSheet.create({
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  microLbl: { fontFamily: MONO, fontSize: 9.5, letterSpacing: 0.7 },
  cardTitle: { fontFamily: DISPLAY, fontSize: 16, marginTop: 1 },
  tbRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: 11,
    borderWidth: 1,
  },
  lockChip: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 7,
    borderWidth: 1,
  },
  input: {
    borderWidth: 1,
    paddingHorizontal: 11,
    paddingVertical: 9,
    fontFamily: SANS,
    fontSize: 13,
  },
  secBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    borderWidth: 1,
    paddingVertical: 10,
  },
  capCard: {
    padding: 11,
    borderWidth: 1.2,
    gap: 6,
  },
  addArcBtn: {
    width: 42,
    alignItems: 'center',
    justifyContent: 'center',
  },
  arcRow: {
    padding: 11,
    borderWidth: 1,
    borderLeftWidth: 4,
    gap: 3,
  },
  compareBox: {
    height: 210,
    borderRadius: 16,
    overflow: 'hidden',
    position: 'relative',
  },
  compareLeftMask: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    left: 0,
    overflow: 'hidden',
  },
  compareDivider: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    width: 2.5,
    backgroundColor: '#FFFFFF',
  },
  posterCanvas: {
    borderRadius: 20,
    borderWidth: 1.5,
    padding: 16,
    gap: 10,
  },
  posterGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 7,
  },
  posterCell: {
    width: '48%',
    borderRadius: 12,
    padding: 10,
    gap: 2,
  },
  exportBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    paddingVertical: 13,
  },
});
