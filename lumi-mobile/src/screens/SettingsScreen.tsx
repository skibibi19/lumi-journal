import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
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
import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import type { AIModelProfile, ActivityLevel, AnimeLayoutId, Biometrics, CustomHeroConfig, GoalType, LayoutMode, SexType, UserSettings } from '../types';
import { configureAIService, testGeminiApiKey } from '../lib/aiService';
import {
  ACTIVITY_META,
  DEFAULT_BIOMETRICS,
  GOAL_META,
  calculateTDEE,
  resolveMacroSplit,
} from '../lib/tdee';
import { stravaService, type StravaStatus } from '../lib/stravaService';
import { backupService, type AccountBackupMeta } from '../lib/backupService';
import { storage } from '../lib/storage';
import { getSupabaseConfig, saveSupabaseConfig } from '../lib/supabase';
import { THEME_PRESETS, type ThemeId } from '../lib/themePresets';
import { LAYOUT_PRESETS, getLayoutPreset } from '../lib/layoutPresets';
import {
  SOUND_PACK_META,
  configureSoundEngine,
  playSound,
  type SoundCue,
} from '../lib/soundEngine';
import { useLayout } from '../lib/layoutContext';
import { LayoutPaperShell, LayoutScreenHeader } from '../components/LayoutPrimitives';
import { SlidingSegmented } from '../components/SlidingSegmented';
import { ANIME_CHARACTER_META } from '../components/AnimeLayoutView';
import { HeroPortraitModal } from '../components/HeroPortraitModal';
import { isValidCustomHero, resolveHeroPalette } from '../lib/heroThemes';
import { DISPLAY, MONO, SANS, SANS_BOLD, useTheme } from '../theme';
import { HardwareKey, TapeLabel } from '../components/ArtElements';
import { Linking, Platform } from 'react-native';
import * as LocalAuthentication from 'expo-local-authentication';
import {
  computeBaseWaterGoalMl,
} from '../lib/hydrationEngine';
import {
  computeSideloadStatus,
  requestLocalNotificationPermission,
} from '../lib/notificationGuardian';
import { APP_BUNDLE_ID, formatVersionStamp } from '../lib/versionInfo';

interface SettingsScreenProps {
  settings: UserSettings;
  userEmail: string | null;
  syncing: boolean;
  onSaveSettings: (s: UserSettings) => void;
  onResetDemo: () => void;
  onOpenAuth: () => void;
  onSignOut: () => void;
  onDeleteAccount: () => Promise<void>;
  onPushCloud: () => Promise<void>;
  onPullCloud: () => Promise<void>;
  onRestoredBackup: () => Promise<void>;
  onSyncStrava: () => Promise<void>;
  syncingStrava: boolean;
  onReplayBootIntro?: () => void;
}

const MACRO_PRESETS = [
  { label: 'Cân bằng', p: 30, c: 45, f: 25 },
  { label: 'Tăng cơ', p: 35, c: 40, f: 25 },
  { label: 'Giảm mỡ', p: 35, c: 25, f: 40 },
  { label: 'Bền bỉ', p: 20, c: 55, f: 25 },
];

export const SettingsScreen: React.FC<SettingsScreenProps> = ({
  settings,
  userEmail,
  syncing,
  onSaveSettings,
  onResetDemo,
  onOpenAuth,
  onSignOut,
  onDeleteAccount,
  onPushCloud,
  onPullCloud,
  onRestoredBackup,
  onSyncStrava,
  syncingStrava,
  onReplayBootIntro,
}) => {
  const { theme, setThemeId } = useTheme();
  const lp = useLayout();
  const c = theme.colors;

  const [name, setName] = useState(settings.name);
  const [appDisplayName, setAppDisplayName] = useState(settings.appDisplayName ?? 'Vault');
  const [calGoal, setCalGoal] = useState(String(settings.dailyCalorieGoal));

  const initSplit = resolveMacroSplit(settings);
  const [pPct, setPPct] = useState(String(initSplit.proteinPct));
  const [cPct, setCPct] = useState(String(initSplit.carbsPct));
  const [fPct, setFPct] = useState(String(initSplit.fatPct));

  // TDEE biometrics state
  const initBio: Biometrics = { ...DEFAULT_BIOMETRICS, ...(settings.biometrics ?? {}) };
  const [bioSex, setBioSex] = useState<SexType>(initBio.sex);
  const [bioAge, setBioAge] = useState(String(initBio.age));
  const [bioHeight, setBioHeight] = useState(String(initBio.heightCm));
  const [bioWeight, setBioWeight] = useState(String(initBio.weightKg));
  const [bioBf, setBioBf] = useState(initBio.bodyFatPct ? String(initBio.bodyFatPct) : '');
  const [bioActivity, setBioActivity] = useState<ActivityLevel>(initBio.activityLevel);
  const [bioGoal, setBioGoal] = useState<GoalType>(initBio.goal);
  const [bioStepsGoal, setBioStepsGoal] = useState(String(initBio.dailyStepsGoal ?? 8000));

  const liveBio: Biometrics = {
    sex: bioSex,
    age: Number(bioAge) || 26,
    heightCm: Number(bioHeight) || 170,
    weightKg: Number(bioWeight) || 68,
    bodyFatPct: Number(bioBf) >= 4 && Number(bioBf) <= 60 ? Number(bioBf) : undefined,
    activityLevel: bioActivity,
    goal: bioGoal,
    dailyStepsGoal: Math.max(1000, Number(bioStepsGoal) || 8000),
  };
  const tdeeResult = calculateTDEE(liveBio);

  // Strava state
  const [stravaStatus, setStravaStatus] = useState<StravaStatus | null>(null);
  const [stravaCode, setStravaCode] = useState('');
  const [stravaBusy, setStravaBusy] = useState(false);
  const [stravaMsg, setStravaMsg] = useState('');

  // Cloud backup state
  const [backups, setBackups] = useState<AccountBackupMeta[]>([]);
  const [backupBusy, setBackupBusy] = useState(false);
  const [backupMsg, setBackupMsg] = useState('');

  const [proGoal, setProGoal] = useState(String(settings.proteinGoal));
  const [carbGoal, setCarbGoal] = useState(String(settings.carbsGoal));
  const [fatGoal, setFatGoal] = useState(String(settings.fatGoal));
  const [apiKey, setApiKey] = useState(settings.geminiApiKey);
  const [savedFlag, setSavedFlag] = useState(false);

  const [sbUrl, setSbUrl] = useState('');
  const [sbAnon, setSbAnon] = useState('');
  const [sbSaved, setSbSaved] = useState('');

  const [testing, setTesting] = useState(false);
  const [keyMsg, setKeyMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [deletingAcc, setDeletingAcc] = useState(false);
  const [sideloadResetAck, setSideloadResetAck] = useState(false);
  const [heroStudioOpen, setHeroStudioOpen] = useState(false);
  const [heroStudioSlot, setHeroStudioSlot] = useState<AnimeLayoutId>('jujutsu');

  useEffect(() => {
    getSupabaseConfig().then((cfg) => {
      setSbUrl(cfg.url);
      setSbAnon(cfg.anonKey);
    });
  }, []);

  useEffect(() => {
    if (!userEmail) {
      setStravaStatus(null);
      setBackups([]);
      return;
    }
    stravaService
      .getStatus()
      .then(setStravaStatus)
      .catch(() => setStravaStatus(null));
    backupService
      .list()
      .then(setBackups)
      .catch(() => setBackups([]));
  }, [userEmail]);

  const handleCreateCloudBackup = async () => {
    setBackupBusy(true);
    setBackupMsg('');
    try {
      const b = await backupService.create('manual');
      setBackups((prev) => [b, ...prev]);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      const mb = (b.total_photo_bytes / (1024 * 1024)).toFixed(2);
      setBackupMsg(`Đã sao lưu ${b.entry_count} bản ghi & ${b.photo_count} ảnh (${mb} MB) lên Cloud!`);
    } catch (err) {
      setBackupMsg(err instanceof Error ? err.message : 'Không tạo được bản backup.');
    } finally {
      setBackupBusy(false);
    }
  };

  const handleRestoreCloudBackup = (b: AccountBackupMeta) => {
    Alert.alert(
      'Khôi phục bản backup này?',
      `Hệ thống sẽ tự tạo 1 bản an toàn trước, rồi khôi phục ${b.entry_count} bản ghi và ${b.photo_count} ảnh từ ngày ${b.created_at.slice(0, 10)}.`,
      [
        { text: 'Hủy', style: 'cancel' },
        {
          text: 'Khôi phục',
          onPress: async () => {
            setBackupBusy(true);
            setBackupMsg('');
            try {
              const res = await backupService.restore(b.id);
              await onRestoredBackup();
              const fresh = await backupService.list().catch(() => []);
              setBackups(fresh);
              Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
              setBackupMsg(`Khôi phục xong ${res.entryCount} bản ghi & ${res.restoredPhotos} ảnh!`);
            } catch (err) {
              setBackupMsg(err instanceof Error ? err.message : 'Lỗi khôi phục backup.');
            } finally {
              setBackupBusy(false);
            }
          },
        },
      ]
    );
  };

  const handleExportCloudBackup = async (b: AccountBackupMeta) => {
    setBackupBusy(true);
    try {
      const exported = await backupService.exportWithSignedPhotos(b.id);
      const file = new File(
        Paths.cache,
        `lumi-cloud-backup-${b.created_at.slice(0, 10)}.json`
      );
      file.write(JSON.stringify(exported, null, 2));
      if (await Sharing.isAvailableAsync()) {
        await Sharing.shareAsync(file.uri, {
          mimeType: 'application/json',
          dialogTitle: 'Xuất backup DB + link ảnh (1 giờ)',
        });
      } else {
        Alert.alert('Đã tạo file backup', file.uri);
      }
    } catch (err) {
      setBackupMsg(err instanceof Error ? err.message : 'Lỗi xuất file backup.');
    } finally {
      setBackupBusy(false);
    }
  };

  const handleApplyTDEE = () => {
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    const nextKcalNum = Math.max(800, Math.round(tdeeResult.targetCalories));
    const nextKcal = String(nextKcalNum);
    const pVal = Math.max(0, Number(pPct) || 0);
    const cVal = Math.max(0, Number(cPct) || 0);
    const fVal = Math.max(0, Number(fPct) || 0);
    const nextP = Math.max(20, Math.round((nextKcalNum * (pVal / 100)) / 4));
    const nextC = Math.max(20, Math.round((nextKcalNum * (cVal / 100)) / 4));
    const nextF = Math.max(15, Math.round((nextKcalNum * (fVal / 100)) / 9));

    setCalGoal(nextKcal);
    setProGoal(String(nextP));
    setCarbGoal(String(nextC));
    setFatGoal(String(nextF));

    // Persist immediately so switching tabs never loses the applied TDEE target
    onSaveSettings({
      ...settings,
      name: name.trim() || 'Bạn',
      dailyCalorieGoal: nextKcalNum,
      proteinGoal: nextP,
      carbsGoal: nextC,
      fatGoal: nextF,
      macroSplit: { proteinPct: pVal, carbsPct: cVal, fatPct: fVal },
      biometrics: liveBio,
      geminiApiKey: apiKey.trim(),
      themeId: theme.id,
    });
    setSavedFlag(true);
    setTimeout(() => setSavedFlag(false), 1800);
  };

  const handleStravaConnect = async () => {
    setStravaBusy(true);
    setStravaMsg('');
    try {
      const url = await stravaService.getAuthUrl('https://www.strava.com/oauth/mobile/authorized');
      await Linking.openURL(url);
      setStravaMsg('Sau khi bấm Authorize trên Strava, copy mã ?code=... dán vào ô bên dưới.');
    } catch (err) {
      setStravaMsg(err instanceof Error ? err.message : 'Chưa mở được Strava OAuth.');
    } finally {
      setStravaBusy(false);
    }
  };

  const handleStravaExchange = async () => {
    if (!stravaCode.trim()) return;
    setStravaBusy(true);
    setStravaMsg('');
    try {
      const res = await stravaService.exchangeCode(stravaCode.trim());
      setStravaCode('');
      setStravaStatus({
        configured: true,
        connected: true,
        athleteName: res.athleteName,
        athleteId: null,
        updatedAt: new Date().toISOString(),
      });
      setStravaMsg(`Đã kết nối Strava (${res.athleteName})!`);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    } catch (err) {
      setStravaMsg(err instanceof Error ? err.message : 'Không đổi được mã Strava.');
    } finally {
      setStravaBusy(false);
    }
  };

  // Recompute grams whenever total calories or macro percentages change
  const recomputeFromPercent = (kcalStr: string, pStr: string, cStr: string, fStr: string) => {
    const kcal = Math.max(800, Number(kcalStr) || 2000);
    const p = Math.max(0, Number(pStr) || 0);
    const carb = Math.max(0, Number(cStr) || 0);
    const fat = Math.max(0, Number(fStr) || 0);
    setProGoal(String(Math.round((kcal * (p / 100)) / 4)));
    setCarbGoal(String(Math.round((kcal * (carb / 100)) / 4)));
    setFatGoal(String(Math.round((kcal * (fat / 100)) / 9)));
  };

  const applyPreset = (p: number, carb: number, f: number) => {
    Haptics.selectionAsync();
    const ps = String(p);
    const cs = String(carb);
    const fs = String(f);
    setPPct(ps);
    setCPct(cs);
    setFPct(fs);
    recomputeFromPercent(calGoal, ps, cs, fs);
  };

  const totalPct =
    (Number(pPct) || 0) + (Number(cPct) || 0) + (Number(fPct) || 0);
  const pctBalanced = totalPct === 100;

  const handleSave = () => {
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    onSaveSettings({
      ...settings,
      name: name.trim() || 'Bạn',
      appDisplayName: appDisplayName.trim() || 'Vault',
      dailyCalorieGoal: Math.max(800, Math.round(Number(calGoal) || 2000)),
      proteinGoal: Math.max(20, Math.round(Number(proGoal) || 150)),
      carbsGoal: Math.max(20, Math.round(Number(carbGoal) || 225)),
      fatGoal: Math.max(15, Math.round(Number(fatGoal) || 56)),
      macroSplit: {
        proteinPct: Math.max(0, Math.round(Number(pPct) || 0)),
        carbsPct: Math.max(0, Math.round(Number(cPct) || 0)),
        fatPct: Math.max(0, Math.round(Number(fPct) || 0)),
      },
      biometrics: liveBio,
      geminiApiKey: apiKey.trim(),
      themeId: theme.id,
    });
    setSavedFlag(true);
    setTimeout(() => setSavedFlag(false), 1800);
  };

  const handlePickLayout = (mode: LayoutMode) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    configureSoundEngine({ layoutMode: mode });
    playSound('switch', mode);
    onSaveSettings({
      ...settings,
      layoutMode: mode,
    });
  };

  const handleSaveCustomHero = (
    slot: AnimeLayoutId,
    hero: CustomHeroConfig | null,
    options: { applyToAllSlots: boolean }
  ) => {
    const nextMap: Partial<Record<AnimeLayoutId, CustomHeroConfig>> = {
      ...(settings.customHeroes ?? {}),
    };
    const slots: AnimeLayoutId[] = options.applyToAllSlots
      ? ['jujutsu', 'clover', 'slayer']
      : [slot];
    for (const s of slots) {
      if (hero) nextMap[s] = hero;
      else delete nextMap[s];
    }
    onSaveSettings({
      ...settings,
      layoutMode: slot,
      customHeroes: nextMap,
    });
  };

  const activeLayout = getLayoutPreset(settings.layoutMode);
  const soundEnabled = settings.soundEnabled !== false;
  const soundVol = settings.soundVolume ?? 0.72;
  const soundVolKey: 'soft' | 'med' | 'loud' =
    soundVol <= 0.45 ? 'soft' : soundVol >= 0.9 ? 'loud' : 'med';
  const activeSoundMeta = SOUND_PACK_META[activeLayout.id];

  const handleToggleSound = (next: boolean) => {
    Haptics.selectionAsync();
    configureSoundEngine({ layoutMode: activeLayout.id, enabled: next, volume: soundVol });
    if (next) playSound('success', activeLayout.id);
    onSaveSettings({
      ...settings,
      soundEnabled: next,
    });
  };

  const handleSoundVol = (key: 'soft' | 'med' | 'loud') => {
    const val = key === 'soft' ? 0.35 : key === 'loud' ? 1.0 : 0.72;
    configureSoundEngine({ layoutMode: activeLayout.id, enabled: soundEnabled, volume: val });
    playSound('tap', activeLayout.id);
    onSaveSettings({
      ...settings,
      soundVolume: val,
    });
  };

  const handlePickTheme = (id: ThemeId) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setThemeId(id);
    onSaveSettings({
      ...settings,
      themeId: id,
    });
  };

  const handleTestKey = async () => {
    setTesting(true);
    setKeyMsg(null);
    try {
      const res = await testGeminiApiKey(apiKey);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      setKeyMsg({
        ok: true,
        text: `Kết nối thành công! Model chính: ${res.model}${res.fallbackCount > 0 ? ` (+${res.fallbackCount} dự phòng)` : ''}. Nhớ bấm SAVE CONFIG.`,
      });
    } catch (err) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      setKeyMsg({
        ok: false,
        text: err instanceof Error ? err.message : 'Không kiểm tra được API Key.',
      });
    } finally {
      setTesting(false);
    }
  };

  const confirmDeleteAccount = () => {
    Alert.alert(
      'Xóa vĩnh viễn tài khoản?',
      'Toàn bộ dữ liệu calo, nhật ký, lịch sử chat AI và ảnh trên Cloud lẫn máy này sẽ bị xóa vĩnh viễn và không thể khôi phục.',
      [
        { text: 'Hủy', style: 'cancel' },
        {
          text: 'Xóa vĩnh viễn',
          style: 'destructive',
          onPress: async () => {
            setDeletingAcc(true);
            try {
              await onDeleteAccount();
              Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
              Alert.alert('Đã xóa tài khoản', 'Tài khoản và toàn bộ dữ liệu đã được gỡ bỏ.');
            } catch (err) {
              Alert.alert(
                'Lỗi xóa tài khoản',
                err instanceof Error ? err.message : 'Thử lại sau nhé.'
              );
            } finally {
              setDeletingAcc(false);
            }
          },
        },
      ]
    );
  };

  const handleExport = async () => {
    try {
      const payload = await storage.exportPayload();
      const file = new File(
        Paths.cache,
        `lumi-backup-${new Date().toISOString().slice(0, 10)}.json`
      );
      file.write(JSON.stringify(payload, null, 2));
      if (await Sharing.isAvailableAsync()) {
        await Sharing.shareAsync(file.uri, {
          mimeType: 'application/json',
          dialogTitle: 'Sao lưu dữ liệu Vault',
        });
      } else {
        Alert.alert('Đã tạo file sao lưu', file.uri);
      }
    } catch (err) {
      Alert.alert('Lỗi xuất dữ liệu', err instanceof Error ? err.message : 'Thử lại sau.');
    }
  };

  const cardStyle = lp.isPaperRoll
    ? {
        backgroundColor: '#FAFBF8',
        borderColor: 'rgba(28,32,28,0.2)',
        borderWidth: 0,
        borderBottomWidth: 1,
        borderStyle: 'dashed' as const,
        borderRadius: 0,
        paddingHorizontal: 2,
      }
    : lp.id === 'transit'
      ? {
          backgroundColor: lp.cardBg,
          borderColor: lp.border,
          borderWidth: 1,
          borderLeftWidth: 4,
          borderLeftColor: lp.routeAccent ?? '#16A34A',
          borderRadius: lp.cardRadius,
        }
      : {
          backgroundColor: lp.cardBg,
          borderColor: lp.border,
          borderWidth: 1,
          borderRadius: lp.cardRadius,
        };
  const inputStyle = {
    backgroundColor: lp.surfaceAlt,
    borderColor: lp.border,
    borderWidth: 1,
    borderRadius: lp.inputRadius,
    color: lp.ink,
  };

  return (
    <View style={styles.root}>
    <ScrollView
      style={styles.root}
      contentContainerStyle={styles.content}
      keyboardShouldPersistTaps="handled"
      showsVerticalScrollIndicator={false}
    >
      <LayoutPaperShell>
      <LayoutScreenHeader
        eyebrow={lp.id === 'kinfolk' ? 'Tùy chỉnh hệ thống' : 'SYSTEM // CONFIG'}
        title="Cài đặt"
        accentColor={lp.accent}
      />

      {/* Soft-Rounded Glass Mode Picker on #1 Field */}
      <View style={[styles.card, cardStyle]}>
        <View style={styles.rowBetween}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flex: 1, minWidth: 0 }}>
            <Ionicons name="layers-outline" size={18} color={lp.ink} />
            <Text style={[styles.cardTitle, { fontFamily: lp.cardTitleFont, color: lp.ink, flexShrink: 1 }]} numberOfLines={1}>Kiến trúc giao diện (10 kiểu)</Text>
          </View>
          <TapeLabel
            text={activeLayout.index}
            bg={lp.accent}
            color={lp.onAccent}
            style={{ borderRadius: lp.chipRadius, flexShrink: 0 }}
          />
        </View>
        <Text style={[styles.desc, { fontFamily: lp.bodyFont, color: lp.muted }]}>
          Soft Rounded × Liquid Glass (#1–#7) + 3 bộ Anime Live RPG (#8–#10) có hào quang động, tàn lửa & bộ âm thanh riêng:
        </Text>
        <View style={{ gap: 8 }}>
          {LAYOUT_PRESETS.map((item) => {
            const active = item.id === activeLayout.id;
            return (
              <Pressable
                key={item.id}
                onPress={() => handlePickLayout(item.id)}
                style={[
                  styles.themeRow,
                  {
                    backgroundColor: active ? (lp.isDark ? 'rgba(255,255,255,0.12)' : 'rgba(0,0,0,0.05)') : lp.surfaceAlt,
                    borderColor: active ? lp.accent : lp.border,
                    borderWidth: active ? 2 : 1,
                    borderRadius: lp.innerRadius,
                  },
                ]}
              >
                <View style={styles.swatches}>
                  {item.swatches.map((hex, i) => (
                    <View
                      key={i}
                      style={[styles.swatch, { backgroundColor: hex, borderColor: 'rgba(0,0,0,0.25)' }]}
                    />
                  ))}
                </View>
                <View style={{ flex: 1 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                    <Text style={{ fontFamily: lp.monoFont, fontSize: 10, color: lp.accent3 }}>{item.index}</Text>
                    <Text style={[styles.themeName, { fontFamily: lp.boldFont, color: lp.ink }]}>{item.name}</Text>
                  </View>
                  <Text style={[styles.themeDesc, { fontFamily: lp.bodyFont, color: lp.muted }]} numberOfLines={1}>
                    {item.subtitle}
                  </Text>
                </View>
                {active && <Ionicons name="checkmark-circle" size={20} color={lp.accent} />}
              </Pressable>
            );
          })}
        </View>
      </View>

      {/* ============ HERO PORTRAIT STUDIO (#8 -> #10) ============ */}
      <View style={[styles.card, cardStyle]}>
        <View style={styles.rowBetween}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flex: 1, minWidth: 0 }}>
            <Ionicons name="sparkles-outline" size={18} color={lp.ink} />
            <Text style={[styles.cardTitle, { fontFamily: lp.cardTitleFont, color: lp.ink, flexShrink: 1 }]} numberOfLines={1}>
              Chân dung Hero & Hiệu ứng
            </Text>
          </View>
          <TapeLabel
            text="STUDIO"
            bg={lp.accent2}
            color={lp.onAccent2}
            style={{ borderRadius: lp.chipRadius, flexShrink: 0 }}
          />
        </View>
        <Text style={[styles.desc, { fontFamily: lp.bodyFont, color: lp.muted }]}>
          Thêm ảnh bất kỳ (người, anime, gym, PNG tách nền iPhone) — Vault tự phủ hào quang, hòa nền thông minh, tàn lửa/mưa sấm & vòng cổ ngữ xoay 60fps:
        </Text>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          {(['jujutsu', 'clover', 'slayer'] as AnimeLayoutId[]).map((slotId) => {
            const m = ANIME_CHARACTER_META[slotId];
            const custom = settings.customHeroes?.[slotId];
            const hasCustom = isValidCustomHero(custom);
            const pal = resolveHeroPalette(slotId, hasCustom ? custom.auraPreset : 'auto');
            return (
              <Pressable
                key={slotId}
                onPress={() => {
                  Haptics.selectionAsync();
                  playSound('switch', slotId);
                  setHeroStudioSlot(slotId);
                  setHeroStudioOpen(true);
                }}
                style={{
                  flex: 1,
                  borderRadius: lp.innerRadius,
                  borderWidth: 1.4,
                  borderColor: hasCustom ? pal.secondary : lp.border,
                  backgroundColor: pal.cardGrad[0],
                  paddingVertical: 11,
                  paddingHorizontal: 8,
                  alignItems: 'center',
                  gap: 5,
                }}
              >
                <View
                  style={{
                    width: 28,
                    height: 28,
                    borderRadius: 14,
                    backgroundColor: `${pal.primary}55`,
                    borderWidth: 1,
                    borderColor: pal.secondary,
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <Ionicons
                    name={hasCustom ? 'sparkles' : m.badgeIcon}
                    size={14}
                    color={pal.secondary}
                  />
                </View>
                <Text
                  style={{ fontFamily: lp.monoFont, fontSize: 9.5, color: '#FFFFFF' }}
                  numberOfLines={1}
                >
                  {slotId === 'jujutsu' ? '#8 TOJI' : slotId === 'clover' ? '#9 JINWOO' : '#10 BATMAN'}
                </Text>
                <Text
                  style={{
                    fontFamily: lp.bodyFont,
                    fontSize: 9.5,
                    color: hasCustom ? pal.secondary : 'rgba(255,255,255,0.6)',
                  }}
                  numberOfLines={1}
                >
                  {hasCustom ? 'Đã tùy chỉnh' : 'Mặc định'}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </View>

      {/* ============ 7-LAYOUT SOUND FX ENGINE ============ */}
      <View style={[styles.card, cardStyle]}>
        <View style={styles.rowBetween}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <Ionicons name="volume-high-outline" size={18} color={lp.ink} />
            <Text style={[styles.cardTitle, { fontFamily: lp.cardTitleFont, color: lp.ink }]}>
              Âm thanh tương tác (10 bộ)
            </Text>
          </View>
          <Switch
            value={soundEnabled}
            onValueChange={handleToggleSound}
            trackColor={{ false: lp.surfaceAlt, true: lp.accent }}
          />
        </View>

        <Text style={[styles.desc, { fontFamily: lp.bodyFont, color: lp.muted }]}>
          Đang dùng: <Text style={{ fontFamily: lp.boldFont, color: lp.ink }}>{activeSoundMeta.name}</Text> — {activeSoundMeta.vibe}. Tự động trộn êm với nhạc nền & tôn trọng công tắc im lặng iPhone.
        </Text>

        <View style={{ gap: 8, opacity: soundEnabled ? 1 : 0.45 }}>
          <SlidingSegmented
            options={[
              { key: 'soft', label: 'Nhẹ' },
              { key: 'med', label: 'Vừa' },
              { key: 'loud', label: 'Rõ' },
            ]}
            value={soundVolKey}
            onChange={handleSoundVol}
            trackBg={lp.surfaceAlt}
            trackBorder={lp.border}
            pillBg={lp.accent2}
            activeColor={lp.onAccent2}
            inactiveColor={lp.muted}
            fontFamily={lp.monoFont}
            fontSize={10.5}
            height={34}
            radius={lp.chipRadius}
            sound={false}
          />

          <View style={{ flexDirection: 'row', gap: 6 }}>
            {(
              [
                { cue: 'tap', label: 'Tap', icon: 'radio-button-on-outline' },
                { cue: 'switch', label: 'Glide', icon: 'swap-horizontal-outline' },
                { cue: 'capture', label: 'Shutter', icon: 'aperture-outline' },
                { cue: 'success', label: 'Done', icon: 'checkmark-circle-outline' },
              ] as Array<{ cue: SoundCue; label: string; icon: keyof typeof Ionicons.glyphMap }>
            ).map((btn) => (
              <Pressable
                key={btn.cue}
                onPress={() => {
                  Haptics.selectionAsync();
                  playSound(btn.cue, activeLayout.id);
                }}
                style={{
                  flex: 1,
                  flexDirection: 'row',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 4,
                  paddingVertical: 9,
                  backgroundColor: lp.surfaceAlt,
                  borderWidth: 1,
                  borderColor: lp.border,
                  borderRadius: lp.innerRadius,
                }}
              >
                <Ionicons name={btn.icon} size={13} color={lp.ink} />
                <Text style={{ fontFamily: lp.monoFont, fontSize: 9.5, color: lp.ink }}>
                  {btn.label}
                </Text>
              </Pressable>
            ))}
          </View>
        </View>
      </View>

      {/* ============ SIDELOAD 7-DAY SHIELD, LOCAL REMINDERS & FACE ID ============ */}
      {(() => {
        const shield = computeSideloadStatus(settings.sideloadRefreshedAt);
        const notifOn = Boolean(settings.notificationsEnabled);
        const diaryNotifOn = Boolean(settings.diaryReminderEnabled);
        const lockOn = Boolean(settings.diaryLockEnabled);

        const toggleNotifications = async (next: boolean) => {
          Haptics.selectionAsync();
          if (next) {
            const granted = await requestLocalNotificationPermission();
            if (!granted && Platform.OS !== 'web') {
              Alert.alert(
                'Cần quyền thông báo',
                'Hãy bật Thông báo cho Vault trong Cài đặt iPhone để nhận nhắc lịch tập & hạn 7 ngày.'
              );
              return;
            }
          }
          onSaveSettings({
            ...settings,
            notificationsEnabled: next,
            sideloadRefreshedAt: settings.sideloadRefreshedAt ?? new Date().toISOString(),
          });
        };

        const toggleDiaryLock = async (next: boolean) => {
          Haptics.selectionAsync();
          if (Platform.OS === 'web') {
            Alert.alert('Face ID trên iPhone', 'Khóa Face ID hoạt động trên bản cài iPhone / Android.');
            return;
          }
          try {
            const hasHw = await LocalAuthentication.hasHardwareAsync();
            const enrolled = hasHw ? await LocalAuthentication.isEnrolledAsync() : false;
            if (!hasHw || !enrolled) {
              Alert.alert('Chưa thiết lập Face ID', 'Hãy bật Face ID hoặc mật mã trong Cài đặt máy trước.');
              return;
            }
            const auth = await LocalAuthentication.authenticateAsync({
              promptMessage: next ? 'Xác nhận bật khóa Sổ Nhật Ký' : 'Xác nhận tắt khóa Sổ Nhật Ký',
              disableDeviceFallback: false,
            });
            if (!auth.success) return;
          } catch {
            return;
          }
          onSaveSettings({ ...settings, diaryLockEnabled: next });
        };

        return (
          <View style={[styles.card, cardStyle]}>
            <View style={styles.rowBetween}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flex: 1, minWidth: 0 }}>
                <Ionicons name="shield-checkmark-outline" size={18} color={lp.ink} />
                <Text style={[styles.cardTitle, { fontFamily: lp.cardTitleFont, color: lp.ink, flexShrink: 1 }]} numberOfLines={1}>
                  Bảo vệ 7 ngày & Riêng tư
                </Text>
              </View>
              <TapeLabel
                text={`CÒN ${shield.daysRemaining}/7D`}
                bg={shield.isUrgent ? lp.danger : shield.showWarningBadge ? '#F59E0B' : lp.accent2}
                color={shield.isUrgent ? '#FFFFFF' : lp.onAccent2}
                style={{ borderRadius: lp.chipRadius, flexShrink: 0 }}
              />
            </View>

            <Text style={[styles.desc, { fontFamily: lp.bodyFont, color: lp.muted }]}>
              {shield.detailText}
            </Text>

            <Pressable
              onPress={() => {
                Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
                playSound('success', activeLayout.id);
                onSaveSettings({
                  ...settings,
                  sideloadRefreshedAt: new Date().toISOString(),
                });
                setSideloadResetAck(true);
                setTimeout(() => setSideloadResetAck(false), 2600);
              }}
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 6,
                paddingVertical: 10,
                paddingHorizontal: 10,
                borderRadius: lp.innerRadius,
                borderWidth: 1,
                borderColor: sideloadResetAck ? lp.accent : lp.border,
                backgroundColor: lp.surfaceAlt,
              }}
            >
              <Ionicons
                name={sideloadResetAck ? 'checkmark-circle' : 'refresh-circle-outline'}
                size={17}
                color={lp.accent}
              />
              <Text style={{ fontFamily: lp.boldFont, fontSize: 12.5, color: lp.ink }}>
                {sideloadResetAck
                  ? 'Đã đặt lại bộ đếm 7 ngày an toàn!'
                  : 'Tôi vừa gia hạn iloader / SideStore (Reset 7 ngày)'}
              </Text>
            </Pressable>

            <View style={{ gap: 10, marginTop: 2 }}>
              <View style={styles.rowBetween}>
                <View style={{ flex: 1 }}>
                  <Text style={{ fontFamily: lp.boldFont, fontSize: 13, color: lp.ink }}>
                    Nhắc lịch tập & hạn 7 ngày
                  </Text>
                  <Text style={{ fontFamily: lp.bodyFont, fontSize: 11, color: lp.muted }}>
                    Thông báo local lúc 17:30 + báo trước 24h khi sắp hết 7 ngày
                  </Text>
                </View>
                <Switch
                  value={notifOn}
                  onValueChange={toggleNotifications}
                  trackColor={{ false: lp.surfaceAlt, true: lp.accent }}
                />
              </View>

              {notifOn && (
                <View style={styles.rowBetween}>
                  <View style={{ flex: 1 }}>
                    <Text style={{ fontFamily: lp.boldFont, fontSize: 13, color: lp.ink }}>
                      Nhắc viết sổ 21:30 tối
                    </Text>
                    <Text style={{ fontFamily: lp.bodyFont, fontSize: 11, color: lp.muted }}>
                      Tự động bỏ qua nếu hôm nay bạn đã viết sổ
                    </Text>
                  </View>
                  <Switch
                    value={diaryNotifOn}
                    onValueChange={(v) => {
                      Haptics.selectionAsync();
                      onSaveSettings({ ...settings, diaryReminderEnabled: v });
                    }}
                    trackColor={{ false: lp.surfaceAlt, true: lp.accent }}
                  />
                </View>
              )}

              <View style={styles.rowBetween}>
                <View style={{ flex: 1 }}>
                  <Text style={{ fontFamily: lp.boldFont, fontSize: 13, color: lp.ink }}>
                    Khóa Face ID cho Sổ viết
                  </Text>
                  <Text style={{ fontFamily: lp.bodyFont, fontSize: 11, color: lp.muted }}>
                    Chỉ khóa mục Viết nhật ký; mục Tập luyện & ghi Calo vẫn mở tức thì
                  </Text>
                </View>
                <Switch
                  value={lockOn}
                  onValueChange={toggleDiaryLock}
                  trackColor={{ false: lp.surfaceAlt, true: lp.accent }}
                />
              </View>

              <View style={styles.rowBetween}>
                <View style={{ flex: 1 }}>
                  <Text style={{ fontFamily: lp.boldFont, fontSize: 13, color: lp.ink }}>
                    Hiện mẫu số DAY / Mục tiêu ({settings.dayCounterGoal ?? 66} ngày)
                  </Text>
                  <Text style={{ fontFamily: lp.bodyFont, fontSize: 11, color: lp.muted }}>
                    Cho phép bật/tắt hoặc chọn mốc 30 · 66 · 90 · 180 · 365 ngày ở Home Anime
                  </Text>
                </View>
                <Switch
                  value={settings.showDayCounterGoal !== false}
                  onValueChange={(v) => {
                    Haptics.selectionAsync();
                    onSaveSettings({ ...settings, showDayCounterGoal: v });
                  }}
                  trackColor={{ false: lp.surfaceAlt, true: lp.accent }}
                />
              </View>

              {settings.showDayCounterGoal !== false && (
                <View style={{ flexDirection: 'row', gap: 6 }}>
                  {[30, 66, 90, 180, 365].map((n) => {
                    const active = (settings.dayCounterGoal ?? 66) === n;
                    return (
                      <Pressable
                        key={`goal-${n}`}
                        onPress={() => {
                          Haptics.selectionAsync();
                          playSound('tap', activeLayout.id);
                          onSaveSettings({ ...settings, dayCounterGoal: n });
                        }}
                        style={{
                          flex: 1,
                          alignItems: 'center',
                          paddingVertical: 7,
                          borderRadius: lp.chipRadius,
                          borderWidth: 1,
                          borderColor: active ? 'transparent' : lp.border,
                          backgroundColor: active ? lp.accent2 : lp.surfaceAlt,
                        }}
                      >
                        <Text
                          style={{
                            fontFamily: lp.monoFont,
                            fontSize: 10,
                            color: active ? lp.onAccent2 : lp.ink,
                          }}
                        >
                          /{n}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              )}

              <View style={styles.rowBetween}>
                <View style={{ flex: 1 }}>
                  <Text style={{ fontFamily: lp.boldFont, fontSize: 13, color: lp.ink }}>
                    Penalty / Redemption Quest (Solo Leveling)
                  </Text>
                  <Text style={{ fontFamily: lp.bodyFont, fontSize: 11, color: lp.muted }}>
                    Thử thách nhẹ 24h cứu chuỗi khi bỏ lỡ lịch tập hôm qua
                  </Text>
                </View>
                <Switch
                  value={settings.penaltyQuestEnabled !== false}
                  onValueChange={(v) => {
                    Haptics.selectionAsync();
                    onSaveSettings({ ...settings, penaltyQuestEnabled: v });
                  }}
                  trackColor={{ false: lp.surfaceAlt, true: lp.accent }}
                />
              </View>
            </View>
          </View>
        );
      })()}

      {/* ============ 5 THEME PICKER ============ */}
      <View style={[styles.card, cardStyle]}>
        <View style={styles.rowBetween}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <Ionicons name="color-palette-outline" size={18} color={c.ink} />
            <Text style={[styles.cardTitle, { color: c.ink }]}>Phong cách giao diện</Text>
          </View>
          <TapeLabel
            text={theme.tag}
            bg={c.volt}
            color={c.onVolt}
            style={{ borderWidth: 1, borderColor: c.line }}
          />
        </View>
        <Text style={[styles.desc, { color: c.inkSecondary }]}>
          Chọn 1 trong 5 giao diện nghệ thuật & tối giản — đổi màu trực tiếp ngay lập tức:
        </Text>

        <View style={{ gap: 8 }}>
          {THEME_PRESETS.map((preset) => {
            const active = preset.id === theme.id;
            return (
              <Pressable
                key={preset.id}
                onPress={() => handlePickTheme(preset.id)}
                style={[
                  styles.themeRow,
                  {
                    backgroundColor: active ? c.surfaceAlt : c.bg,
                    borderColor: active ? c.signal : c.line,
                    borderWidth: active ? 2 : 1,
                    borderRadius: Math.min(theme.radius, 12),
                  },
                ]}
              >
                <View style={styles.swatches}>
                  <View style={[styles.swatch, { backgroundColor: preset.colors.bg, borderColor: preset.colors.ink }]} />
                  <View style={[styles.swatch, { backgroundColor: preset.colors.signal, borderColor: preset.colors.ink }]} />
                  <View style={[styles.swatch, { backgroundColor: preset.colors.volt, borderColor: preset.colors.ink }]} />
                  <View style={[styles.swatch, { backgroundColor: preset.colors.cobalt, borderColor: preset.colors.ink }]} />
                </View>

                <View style={{ flex: 1 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                    <Text style={[styles.themeName, { color: c.ink }]}>{preset.name}</Text>
                    <Text style={[styles.themeTagTxt, { color: c.inkSecondary }]}>
                      {preset.tag}
                    </Text>
                  </View>
                  <Text style={[styles.themeDesc, { color: c.inkSecondary }]} numberOfLines={1}>
                    {preset.description}
                  </Text>
                </View>

                {active && (
                  <Ionicons name="checkmark-circle" size={20} color={c.signal} />
                )}
              </Pressable>
            );
          })}
        </View>
      </View>

      {/* ============ CLOUD DB & ACCOUNT ============ */}
      <View style={[styles.card, cardStyle]}>
        <View style={styles.rowBetween}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <Ionicons name="cloud-outline" size={18} color={c.ink} />
            <Text style={[styles.cardTitle, { color: c.ink }]}>Cloud DB & Tài khoản</Text>
          </View>
          <TapeLabel
            text={userEmail ? '● SIGNED IN' : '○ LOCAL'}
            bg={userEmail ? c.volt : c.surfaceAlt}
            color={userEmail ? c.onVolt : c.ink}
            style={{ borderWidth: 1, borderColor: c.line }}
          />
        </View>

        {userEmail ? (
          <View style={{ gap: 10 }}>
            <Text style={[styles.desc, { color: c.inkSecondary }]}>
              Đang đăng nhập:{' '}
              <Text style={{ fontFamily: SANS_BOLD, color: c.ink }}>{userEmail}</Text>
            </Text>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <Pressable
                onPress={async () => {
                  await onPullCloud();
                  setSbSaved('Đã tải dữ liệu mới nhất từ Cloud!');
                }}
                disabled={syncing}
                style={[styles.secBtn, { backgroundColor: c.volt, borderColor: c.line }]}
              >
                <Ionicons name="cloud-download-outline" size={15} color={c.onVolt} />
                <Text style={[styles.secBtnText, { color: c.onVolt }]}>
                  {syncing ? '...' : 'Tải về'}
                </Text>
              </Pressable>
              <Pressable
                onPress={async () => {
                  await onPushCloud();
                  setSbSaved('Đã đẩy toàn bộ dữ liệu máy lên Cloud!');
                }}
                disabled={syncing}
                style={[styles.secBtn, { backgroundColor: c.bg, borderColor: c.line }]}
              >
                <Ionicons name="cloud-upload-outline" size={15} color={c.ink} />
                <Text style={[styles.secBtnText, { color: c.ink }]}>
                  {syncing ? '...' : 'Đẩy lên'}
                </Text>
              </Pressable>
              <Pressable
                onPress={onSignOut}
                style={[styles.secBtn, { flex: 0.72, backgroundColor: c.bg, borderColor: c.line }]}
              >
                <Text style={[styles.secBtnText, { color: c.ink }]}>Thoát</Text>
              </Pressable>
            </View>

            {/* Google Play required in-app account deletion */}
            <Pressable
              onPress={confirmDeleteAccount}
              disabled={deletingAcc}
              style={styles.deleteAccBtn}
            >
              {deletingAcc ? (
                <ActivityIndicator size="small" color="#E60023" />
              ) : (
                <>
                  <Ionicons name="trash-outline" size={15} color="#E60023" />
                  <Text style={styles.deleteAccTxt}>
                    Xóa tài khoản & toàn bộ dữ liệu
                  </Text>
                </>
              )}
            </Pressable>
          </View>
        ) : (
          <View style={{ gap: 9 }}>
            <Text style={[styles.desc, { color: c.inkSecondary }]}>
              Kết nối Supabase để đăng nhập và đồng bộ ảnh/calo/nhật ký giữa iPhone & máy tính.
            </Text>
            <TextInput
              value={sbUrl}
              onChangeText={(v) => {
                setSbUrl(v);
                setSbSaved('');
              }}
              placeholder="https://xxxx.supabase.co"
              placeholderTextColor={c.inkTertiary}
              autoCapitalize="none"
              autoCorrect={false}
              style={[styles.input, inputStyle, { fontFamily: MONO, fontSize: 11.5 }]}
            />
            <TextInput
              value={sbAnon}
              onChangeText={(v) => {
                setSbAnon(v);
                setSbSaved('');
              }}
              placeholder="Supabase Publishable / Anon Key"
              placeholderTextColor={c.inkTertiary}
              secureTextEntry
              autoCapitalize="none"
              autoCorrect={false}
              style={[styles.input, inputStyle, { fontFamily: MONO, fontSize: 11.5 }]}
            />
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <Pressable
                onPress={async () => {
                  await saveSupabaseConfig({ url: sbUrl, anonKey: sbAnon });
                  Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
                  setSbSaved('Đã lưu kết nối Supabase!');
                }}
                style={[styles.secBtn, { backgroundColor: c.bg, borderColor: c.line }]}
              >
                <Ionicons name="save-outline" size={15} color={c.ink} />
                <Text style={[styles.secBtnText, { color: c.ink }]}>Lưu kết nối</Text>
              </Pressable>
              <Pressable
                onPress={async () => {
                  await saveSupabaseConfig({ url: sbUrl, anonKey: sbAnon });
                  onOpenAuth();
                }}
                style={[styles.secBtn, { backgroundColor: c.signal, borderColor: c.line }]}
              >
                <Ionicons name="person-outline" size={15} color={c.onSignal} />
                <Text style={[styles.secBtnText, { color: c.onSignal }]}>Đăng nhập</Text>
              </Pressable>
            </View>
          </View>
        )}

        {sbSaved ? (
          <View style={[styles.msgBox, { backgroundColor: c.volt, borderColor: c.line }]}>
            <Text style={[styles.msgText, { color: c.onVolt }]}>{sbSaved}</Text>
          </View>
        ) : null}
      </View>

      {/* ============ PER-ACCOUNT CLOUD BACKUP (DB + PHOTOS) ============ */}
      {userEmail && (
        <View style={[styles.card, cardStyle]}>
          <View style={styles.rowBetween}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <Ionicons name="shield-checkmark-outline" size={19} color={c.cobalt} />
              <Text style={[styles.cardTitle, { color: c.ink }]}>Backup DB & Ảnh (Cloud)</Text>
            </View>
            <TapeLabel
              text={`${backups.length} BẢN`}
              bg={c.surfaceAlt}
              color={c.ink}
              style={{ borderWidth: 1, borderColor: c.line }}
            />
          </View>
          <Text style={[styles.desc, { color: c.inkSecondary }]}>
            Sao lưu toàn bộ dữ liệu + lịch sử tạ + ảnh theo tài khoản riêng vào kho lưu trữ bảo mật. Tự động backup mỗi 24 giờ & <Text style={{ fontFamily: SANS_BOLD, color: c.ink }}>Auto-Prune giữ tối đa 7 bản gần nhất</Text>.
          </Text>

          <HardwareKey
            shadowOffset={2}
            shadowColor={c.line}
            onPress={handleCreateCloudBackup}
            disabled={backupBusy}
            style={[styles.secBtn, { backgroundColor: c.cobalt, borderColor: c.line }]}
          >
            {backupBusy ? (
              <ActivityIndicator size="small" color="#FFF" />
            ) : (
              <Ionicons name="save-outline" size={15} color="#FFF" />
            )}
            <Text style={[styles.secBtnText, { color: '#FFF' }]}>
              {backupBusy ? 'Đang xử lý...' : 'BACKUP NGAY (DB + ẢNH)'}
            </Text>
          </HardwareKey>

          {backupMsg ? (
            <View style={[styles.msgBox, { backgroundColor: c.volt, borderColor: c.line }]}>
              <Text style={[styles.msgText, { color: c.onVolt }]}>{backupMsg}</Text>
            </View>
          ) : null}

          {backups.length > 0 && (
            <View style={{ gap: 7, marginTop: 2 }}>
              {backups.slice(0, 5).map((b) => {
                const mb = (b.total_photo_bytes / (1024 * 1024)).toFixed(2);
                const dateLabel = b.created_at.slice(0, 16).replace('T', ' ');
                const typeTag =
                  b.backup_type === 'auto'
                    ? 'AUTO'
                    : b.backup_type === 'pre_restore'
                      ? 'SAFE'
                      : 'MANUAL';
                return (
                  <View
                    key={b.id}
                    style={{
                      backgroundColor: c.bg,
                      borderColor: c.line,
                      borderWidth: 1,
                      borderRadius: 8,
                      padding: 10,
                      gap: 6,
                    }}
                  >
                    <View style={styles.rowBetween}>
                      <Text style={{ fontFamily: MONO, fontSize: 10.5, color: c.ink }}>
                        {dateLabel}
                      </Text>
                      <Text style={{ fontFamily: MONO, fontSize: 9, color: c.cobalt }}>
                        {typeTag}
                      </Text>
                    </View>
                    <Text style={{ fontFamily: MONO, fontSize: 10, color: c.inkSecondary }}>
                      {b.entry_count} mục · {b.diary_count} nhật ký · {b.photo_count} ảnh ({mb} MB)
                    </Text>
                    <View style={{ flexDirection: 'row', gap: 6 }}>
                      <Pressable
                        onPress={() => handleRestoreCloudBackup(b)}
                        disabled={backupBusy}
                        style={[
                          styles.secBtn,
                          { paddingVertical: 7, backgroundColor: c.volt, borderColor: c.line },
                        ]}
                      >
                        <Text style={[styles.secBtnText, { fontSize: 10.5, color: c.onVolt }]}>
                          Khôi phục
                        </Text>
                      </Pressable>
                      <Pressable
                        onPress={() => handleExportCloudBackup(b)}
                        disabled={backupBusy}
                        style={[
                          styles.secBtn,
                          { paddingVertical: 7, backgroundColor: c.surface, borderColor: c.line },
                        ]}
                      >
                        <Text style={[styles.secBtnText, { fontSize: 10.5, color: c.ink }]}>
                          Xuất JSON
                        </Text>
                      </Pressable>
                    </View>
                  </View>
                );
              })}
            </View>
          )}
        </View>
      )}

      {/* ============ GARMIN / STRAVA SYNC (OPTION B) ============ */}
      <View style={[styles.card, cardStyle]}>
        <View style={styles.rowBetween}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <Ionicons name="sync-circle-outline" size={20} color="#FC4C02" />
            <Text style={[styles.cardTitle, { color: c.ink }]}>Garmin → Strava Sync</Text>
          </View>
          <TapeLabel
            text={stravaStatus?.connected ? '● LINKED' : '○ READY'}
            bg={stravaStatus?.connected ? c.volt : c.surfaceAlt}
            color={stravaStatus?.connected ? c.onVolt : c.ink}
            style={{ borderWidth: 1, borderColor: c.line }}
          />
        </View>
        <Text style={[styles.desc, { color: c.inkSecondary }]}>
          Đồng bộ tự động các buổi chạy / bơi / đạp xe từ đồng hồ Garmin qua Strava API (lưu token an toàn bằng Supabase Edge Function).
        </Text>

        {!userEmail ? (
          <Text style={[styles.desc, { color: c.signal, fontFamily: MONO, fontSize: 11 }]}>
            → Hãy đăng nhập tài khoản Cloud ở mục trên để dùng đồng bộ Strava.
          </Text>
        ) : stravaStatus?.connected ? (
          <View style={{ gap: 8 }}>
            <Text style={[styles.desc, { color: c.ink }]}>
              Athlete: <Text style={{ fontFamily: SANS_BOLD }}>{stravaStatus.athleteName || 'Strava User'}</Text>
            </Text>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <Pressable
                onPress={onSyncStrava}
                disabled={syncingStrava}
                style={[styles.secBtn, { backgroundColor: '#FC4C02', borderColor: c.line }]}
              >
                {syncingStrava ? (
                  <ActivityIndicator size="small" color="#FFF" />
                ) : (
                  <Ionicons name="sync-outline" size={15} color="#FFF" />
                )}
                <Text style={[styles.secBtnText, { color: '#FFF' }]}>Đồng bộ ngay</Text>
              </Pressable>
              <Pressable
                onPress={async () => {
                  await stravaService.disconnect().catch(() => {});
                  setStravaStatus((prev) => (prev ? { ...prev, connected: false, athleteName: null } : null));
                  setStravaMsg('Đã ngắt kết nối Strava.');
                }}
                style={[styles.secBtn, { flex: 0.65, backgroundColor: c.bg, borderColor: c.line }]}
              >
                <Text style={[styles.secBtnText, { color: c.ink }]}>Ngắt</Text>
              </Pressable>
            </View>
          </View>
        ) : (
          <View style={{ gap: 8 }}>
            <Pressable
              onPress={handleStravaConnect}
              disabled={stravaBusy}
              style={[styles.secBtn, { backgroundColor: '#FC4C02', borderColor: c.line }]}
            >
              <Ionicons name="link-outline" size={15} color="#FFF" />
              <Text style={[styles.secBtnText, { color: '#FFF' }]}>
                {stravaBusy ? '...' : 'Kết nối tài khoản Strava'}
              </Text>
            </Pressable>
            <View style={{ flexDirection: 'row', gap: 7 }}>
              <TextInput
                value={stravaCode}
                onChangeText={setStravaCode}
                placeholder="Dán mã code từ Strava redirect..."
                placeholderTextColor={c.inkTertiary}
                autoCapitalize="none"
                style={[styles.input, inputStyle, { flex: 1, fontFamily: MONO, fontSize: 11 }]}
              />
              <Pressable
                onPress={handleStravaExchange}
                disabled={stravaBusy || !stravaCode.trim()}
                style={[
                  styles.testBtn,
                  { backgroundColor: c.volt, borderColor: c.line },
                  (!stravaCode.trim() || stravaBusy) && { opacity: 0.4 },
                ]}
              >
                <Text style={[styles.testBtnText, { color: c.onVolt }]}>Lưu</Text>
              </Pressable>
            </View>
            {!stravaStatus?.configured && (
              <Text style={[styles.desc, { fontSize: 11.5, color: c.inkSecondary }]}>
                Cần thêm `STRAVA_CLIENT_ID` & `STRAVA_CLIENT_SECRET` vào Supabase Dashboard → Edge Functions → Secrets (2 phút).
              </Text>
            )}
          </View>
        )}

        {stravaMsg ? (
          <View style={[styles.msgBox, { backgroundColor: c.volt, borderColor: c.line }]}>
            <Text style={[styles.msgText, { color: c.onVolt }]}>{stravaMsg}</Text>
          </View>
        ) : null}
      </View>

      {/* ============ TDEE CALCULATOR ============ */}
      <View style={[styles.card, cardStyle]}>
        <View style={styles.rowBetween}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <Ionicons name="calculator-outline" size={18} color={c.ink} />
            <Text style={[styles.cardTitle, { color: c.ink }]}>Tính TDEE chuẩn</Text>
          </View>
          <TapeLabel
            text={tdeeResult.formulaUsed.toUpperCase()}
            bg={c.cobalt}
            color="#FFFFFF"
          />
        </View>
        <Text style={[styles.desc, { color: c.inkSecondary, fontSize: 12 }]}>
          {tdeeResult.formulaNote}
        </Text>

        {/* Sex toggle */}
        <View style={{ flexDirection: 'row', gap: 6 }}>
          {(['male', 'female'] as SexType[]).map((sx) => {
            const active = bioSex === sx;
            return (
              <Pressable
                key={sx}
                onPress={() => setBioSex(sx)}
                style={[
                  styles.mpChip,
                  {
                    backgroundColor: active ? c.volt : c.bg,
                    borderColor: c.line,
                  },
                ]}
              >
                <Text style={[styles.mpTitle, { color: active ? c.onVolt : c.ink }]}>
                  {sx === 'male' ? 'Nam' : 'Nữ'}
                </Text>
              </Pressable>
            );
          })}
        </View>

        <View style={styles.macroGrid}>
          <View style={[styles.macroBox, { backgroundColor: c.bg, borderColor: c.line }]}>
            <Text style={[styles.macroLabel, { color: c.inkSecondary }]}>TUỔI</Text>
            <TextInput keyboardType="number-pad" value={bioAge} onChangeText={setBioAge} style={[styles.macroInput, { color: c.ink }]} />
          </View>
          <View style={[styles.macroBox, { backgroundColor: c.bg, borderColor: c.line }]}>
            <Text style={[styles.macroLabel, { color: c.inkSecondary }]}>CAO (cm)</Text>
            <TextInput keyboardType="number-pad" value={bioHeight} onChangeText={setBioHeight} style={[styles.macroInput, { color: c.ink }]} />
          </View>
          <View style={[styles.macroBox, { backgroundColor: c.bg, borderColor: c.line }]}>
            <Text style={[styles.macroLabel, { color: c.inkSecondary }]}>NẶNG (kg)</Text>
            <TextInput keyboardType="decimal-pad" value={bioWeight} onChangeText={setBioWeight} style={[styles.macroInput, { color: c.ink }]} />
          </View>
          <View style={[styles.macroBox, { backgroundColor: c.bg, borderColor: c.line }]}>
            <Text style={[styles.macroLabel, { color: c.cobalt }]}>% MỠ</Text>
            <TextInput
              keyboardType="decimal-pad"
              value={bioBf}
              onChangeText={setBioBf}
              placeholder="—"
              placeholderTextColor={c.inkTertiary}
              style={[styles.macroInput, { color: c.ink }]}
            />
          </View>
        </View>

        {/* Activity level */}
        <View style={styles.presetRow}>
          {(Object.keys(ACTIVITY_META) as ActivityLevel[]).map((act) => {
            const active = bioActivity === act;
            return (
              <Pressable
                key={act}
                onPress={() => setBioActivity(act)}
                style={[
                  styles.mpChip,
                  {
                    minWidth: '30%',
                    backgroundColor: active ? c.volt : c.bg,
                    borderColor: c.line,
                  },
                ]}
              >
                <Text style={[styles.mpTitle, { color: active ? c.onVolt : c.ink }]}>
                  {ACTIVITY_META[act].label}
                </Text>
                <Text style={[styles.mpNums, { color: active ? c.onVolt : c.inkSecondary }]}>
                  ×{ACTIVITY_META[act].factor}
                </Text>
              </Pressable>
            );
          })}
        </View>

        {/* Goal */}
        <View style={{ flexDirection: 'row', gap: 6 }}>
          {(Object.keys(GOAL_META) as GoalType[]).map((g) => {
            const active = bioGoal === g;
            return (
              <Pressable
                key={g}
                onPress={() => setBioGoal(g)}
                style={[
                  styles.mpChip,
                  { backgroundColor: active ? c.signal : c.bg, borderColor: c.line },
                ]}
              >
                <Text style={[styles.mpTitle, { color: active ? c.onSignal : c.ink }]}>
                  {GOAL_META[g].label}
                </Text>
                <Text style={[styles.mpNums, { color: active ? c.onSignal : c.inkSecondary }]}>
                  {GOAL_META[g].tag}
                </Text>
              </Pressable>
            );
          })}
        </View>

        <View style={[styles.macroBox, { backgroundColor: c.darkPlate, borderColor: c.line, gap: 6 }]}>
          <View style={styles.rowBetween}>
            <Text style={{ fontFamily: MONO, fontSize: 10, color: '#8E8C84' }}>
              BMR: {tdeeResult.bmr} · TDEE: {tdeeResult.tdee}
            </Text>
            <Text style={{ fontFamily: MONO, fontSize: 10, color: c.volt }}>
              TEF: {tdeeResult.breakdown.tef}
            </Text>
          </View>
          <View style={styles.rowBetween}>
            <View>
              <Text style={{ fontFamily: MONO, fontSize: 9.5, color: '#8E8C84' }}>
                MỤC TIÊU NỀN ĐỀ XUẤT
              </Text>
              <Text style={{ fontFamily: DISPLAY, fontSize: 28, color: '#F7F6F0' }}>
                {tdeeResult.targetCalories.toLocaleString('vi-VN')} kcal
              </Text>
            </View>
            <Pressable
              onPress={handleApplyTDEE}
              style={{
                backgroundColor: c.volt,
                paddingHorizontal: 13,
                paddingVertical: 9,
                borderRadius: 6,
                borderWidth: 1,
                borderColor: c.line,
              }}
            >
              <Text style={{ fontFamily: MONO, fontSize: 11, color: c.onVolt }}>
                {savedFlag ? 'ĐÃ LƯU ✓' : 'ÁP DỤNG & LƯU'}
              </Text>
            </Pressable>
          </View>
        </View>

        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
          <Text style={[styles.label, { color: c.inkSecondary }]}>Mục tiêu bước chân / ngày</Text>
          <TextInput
            keyboardType="number-pad"
            value={bioStepsGoal}
            onChangeText={setBioStepsGoal}
            style={[styles.input, inputStyle, { width: 110, textAlign: 'right', fontFamily: MONO }]}
          />
        </View>
      </View>

      {/* ============ PROFILE & MACRO % SPLIT ============ */}
      <View style={[styles.card, cardStyle]}>
        <Text style={[styles.cardTitle, { color: c.ink }]}>
          Hồ sơ & chia P / C / F theo %
        </Text>

        <View style={{ gap: 6 }}>
          <Text style={[styles.label, { color: c.inkSecondary }]}>Tên hiển thị</Text>
          <TextInput value={name} onChangeText={setName} style={[styles.input, inputStyle]} />
        </View>
        <View style={{ gap: 6 }}>
          <Text style={[styles.label, { color: c.inkSecondary }]}>Tên app trên thanh đầu</Text>
          <TextInput
            value={appDisplayName}
            onChangeText={setAppDisplayName}
            placeholder="Vault"
            placeholderTextColor={c.inkTertiary}
            style={[styles.input, inputStyle]}
          />
        </View>

        <View style={[styles.macroBox, { backgroundColor: c.bg, borderColor: c.line }]}>
          <Text style={[styles.macroLabel, { color: c.signal }]}>
            TỔNG CALO MỤC TIÊU / NGÀY
          </Text>
          <TextInput
            keyboardType="number-pad"
            value={calGoal}
            onChangeText={(v) => {
              setCalGoal(v);
              recomputeFromPercent(v, pPct, cPct, fPct);
            }}
            style={[styles.calBigInput, { color: c.ink }]}
          />
        </View>

        {/* Quick % Presets */}
        <View style={styles.presetRow}>
          {MACRO_PRESETS.map((mp) => {
            const active =
              Number(pPct) === mp.p && Number(cPct) === mp.c && Number(fPct) === mp.f;
            return (
              <Pressable
                key={mp.label}
                onPress={() => applyPreset(mp.p, mp.c, mp.f)}
                style={[
                  styles.mpChip,
                  {
                    backgroundColor: active ? c.volt : c.bg,
                    borderColor: c.line,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.mpTitle,
                    { color: active ? c.onVolt : c.ink },
                  ]}
                >
                  {mp.label}
                </Text>
                <Text
                  style={[
                    styles.mpNums,
                    { color: active ? c.onVolt : c.inkSecondary },
                  ]}
                >
                  {mp.p}/{mp.c}/{mp.f}
                </Text>
              </Pressable>
            );
          })}
        </View>

        {/* Custom % inputs + live total */}
        <View style={styles.rowBetween}>
          <Text style={[styles.label, { color: c.inkSecondary }]}>
            Tỷ lệ % (P = 4kcal/g · C = 4 · F = 9)
          </Text>
          <Text
            style={[
              styles.pctTotal,
              { color: pctBalanced ? '#16A34A' : '#E60023' },
            ]}
          >
            Tổng: {totalPct}%
          </Text>
        </View>

        <View style={styles.macroGrid}>
          <View style={[styles.macroBox, { backgroundColor: c.bg, borderColor: c.line }]}>
            <Text style={[styles.macroLabel, { color: c.ink }]}>P % (Đạm)</Text>
            <TextInput
              keyboardType="number-pad"
              value={pPct}
              onChangeText={(v) => {
                setPPct(v);
                recomputeFromPercent(calGoal, v, cPct, fPct);
              }}
              style={[styles.macroInput, { color: c.ink }]}
            />
            <Text style={[styles.gramPreview, { color: c.inkSecondary }]}>
              = {proGoal}g
            </Text>
          </View>
          <View style={[styles.macroBox, { backgroundColor: c.bg, borderColor: c.line }]}>
            <Text style={[styles.macroLabel, { color: c.cobalt }]}>C % (Carb)</Text>
            <TextInput
              keyboardType="number-pad"
              value={cPct}
              onChangeText={(v) => {
                setCPct(v);
                recomputeFromPercent(calGoal, pPct, v, fPct);
              }}
              style={[styles.macroInput, { color: c.ink }]}
            />
            <Text style={[styles.gramPreview, { color: c.inkSecondary }]}>
              = {carbGoal}g
            </Text>
          </View>
          <View style={[styles.macroBox, { backgroundColor: c.bg, borderColor: c.line }]}>
            <Text style={[styles.macroLabel, { color: c.signal }]}>F % (Béo)</Text>
            <TextInput
              keyboardType="number-pad"
              value={fPct}
              onChangeText={(v) => {
                setFPct(v);
                recomputeFromPercent(calGoal, pPct, cPct, v);
              }}
              style={[styles.macroInput, { color: c.ink }]}
            />
            <Text style={[styles.gramPreview, { color: c.inkSecondary }]}>
              = {fatGoal}g
            </Text>
          </View>
        </View>
      </View>

      {/* ============ SMART HYDRATION PRO (B + C) ============ */}
      <View style={[styles.card, cardStyle]}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <Ionicons name="water-outline" size={18} color="#0EA5E9" />
          <Text style={[styles.cardTitle, { color: c.ink }]}>
            Smart Hydration Pro (Nước · BHI · Caffeine)
          </Text>
        </View>
        <Text style={[styles.desc, { color: c.inkSecondary }]}>
          Mục tiêu nền tự tính 35 ml/kg ({computeBaseWaterGoalMl({ ...settings, dailyWaterGoalMl: undefined }).toLocaleString('vi-VN')} ml) + tự cộng bù mồ hôi tập luyện & đồ uống chuẩn BHI.
        </Text>

        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
          <Text style={{ fontFamily: MONO, fontSize: 10.5, color: c.inkSecondary, flex: 1 }}>
            MỤC TIÊU NỀN TÙY CHỈNH (ML · ĐỂ TRỐNG = TỰ TÍNH)
          </Text>
          <TextInput
            value={settings.dailyWaterGoalMl ? String(settings.dailyWaterGoalMl) : ''}
            onChangeText={(raw) => {
              const n = Number(raw.replace(/[^0-9]/g, ''));
              onSaveSettings({
                ...settings,
                dailyWaterGoalMl: raw.trim() && n >= 1000 && n <= 7000 ? n : undefined,
              });
            }}
            keyboardType="number-pad"
            placeholder={String(computeBaseWaterGoalMl({ ...settings, dailyWaterGoalMl: undefined }))}
            placeholderTextColor={c.inkTertiary}
            style={[styles.input, inputStyle, { width: 92, textAlign: 'center', fontFamily: MONO, fontSize: 12.5 }]}
          />
        </View>

        <View style={styles.rowBetween}>
          <Text style={[styles.desc, { color: c.ink, flex: 1 }]}>Hiện thanh uống nước ở Trang chủ</Text>
          <Switch
            value={settings.showHydrationStrip !== false}
            onValueChange={(v) => onSaveSettings({ ...settings, showHydrationStrip: v })}
            trackColor={{ false: c.surfaceAlt, true: '#0EA5E9' }}
          />
        </View>

        <View style={styles.rowBetween}>
          <Text style={[styles.desc, { color: c.ink, flex: 1 }]}>Tự cộng nước từ đồ uống BHI khi log món</Text>
          <Switch
            value={settings.autoBeverageHydration !== false}
            onValueChange={(v) => onSaveSettings({ ...settings, autoBeverageHydration: v })}
            trackColor={{ false: c.surfaceAlt, true: '#0EA5E9' }}
          />
        </View>

        <View style={styles.rowBetween}>
          <Text style={[styles.desc, { color: c.ink, flex: 1 }]}>Cảnh báo Caffeine (&gt;300mg hoặc sau 15:00)</Text>
          <Switch
            value={settings.caffeineAlertEnabled !== false}
            onValueChange={(v) => onSaveSettings({ ...settings, caffeineAlertEnabled: v })}
            trackColor={{ false: c.surfaceAlt, true: '#D97706' }}
          />
        </View>

        <View style={styles.rowBetween}>
          <Text style={[styles.desc, { color: c.ink, flex: 1 }]}>Nhắc uống nước ban ngày (09:00–21:00)</Text>
          <Switch
            value={Boolean(settings.waterReminderEnabled)}
            onValueChange={async (v) => {
              if (v) await requestLocalNotificationPermission();
              onSaveSettings({
                ...settings,
                waterReminderEnabled: v,
                notificationsEnabled: v ? true : settings.notificationsEnabled,
              });
            }}
            trackColor={{ false: c.surfaceAlt, true: '#0EA5E9' }}
          />
        </View>
      </View>

      {/* ============ GEMINI API KEY ============ */}
      <View style={[styles.card, cardStyle]}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <Ionicons name="key-outline" size={18} color={c.cobalt} />
          <Text style={[styles.cardTitle, { color: c.ink }]}>
            Gemini AI Key & Engine v2
          </Text>
        </View>
        <Text style={[styles.desc, { color: c.inkSecondary }]}>
          Key được mã hóa trong SecureStore / Keychain trên máy. Tự động chọn model Gemini 3 / 2.5 mới nhất theo độ khó câu hỏi và tự chuyển dự phòng khi quá tải.
        </Text>

        {/* AI Engine v2 Speed / Quality Profile Switcher */}
        <View style={{ gap: 6, marginTop: 2 }}>
          <Text style={[styles.macroLabel, { color: c.inkSecondary }]}>
            CHẾ ĐỘ TỐC ĐỘ & MÔ HÌNH AI
          </Text>
          <SlidingSegmented<AIModelProfile>
            options={[
              { key: 'auto', label: 'Tự động', icon: 'sparkles-outline' },
              { key: 'fast', label: 'Siêu tốc', icon: 'flash-outline' },
              { key: 'deep', label: 'Chuyên sâu', icon: 'bulb-outline' },
            ]}
            value={settings.aiModelProfile ?? 'auto'}
            onChange={(next) => {
              Haptics.selectionAsync();
              playSound('switch', lp.id);
              configureAIService({ profile: next });
              onSaveSettings({ ...settings, aiModelProfile: next });
            }}
            trackBg={c.bg}
            trackBorder={c.line}
            pillBg={c.cobalt}
            activeColor="#FFFFFF"
            inactiveColor={c.inkSecondary}
            fontFamily={MONO}
            fontSize={10.5}
            height={36}
            radius={lp.chipRadius}
          />
          <Text style={[styles.desc, { color: c.inkTertiary, fontSize: 11 }]}>
            {(settings.aiModelProfile ?? 'auto') === 'fast'
              ? '⚡ Siêu tốc: tắt Thinking ẩn trên mọi tác vụ để phản hồi nhanh nhất (~1–2s).'
              : (settings.aiModelProfile ?? 'auto') === 'deep'
                ? '🧠 Chuyên sâu: ưu tiên model Pro / Gemini 3 mới nhất để lập giáo án & phân tích chi tiết.'
                : '✦ Tự động (khuyên dùng): tác vụ nhanh tắt Thinking (nhanh 2–3×), lên lịch tập / tư duy sâu tự gọi model mạnh nhất.'}
          </Text>
        </View>

        <View style={{ flexDirection: 'row', gap: 8 }}>
          <TextInput
            value={apiKey}
            onChangeText={(v) => {
              setApiKey(v);
              setKeyMsg(null);
            }}
            placeholder="Dán API Key (AQ... hoặc AIza...)"
            placeholderTextColor={c.inkTertiary}
            secureTextEntry
            autoCapitalize="none"
            autoCorrect={false}
            style={[styles.input, inputStyle, { flex: 1, fontFamily: MONO, fontSize: 12 }]}
          />
          <Pressable
            onPress={handleTestKey}
            disabled={testing || !apiKey.trim()}
            style={[
              styles.testBtn,
              {
                backgroundColor: testing || !apiKey.trim() ? c.surfaceAlt : c.cobalt,
                borderColor: c.line,
              },
            ]}
          >
            {testing ? (
              <ActivityIndicator size="small" color={c.ink} />
            ) : (
              <Text
                style={[
                  styles.testBtnText,
                  { color: testing || !apiKey.trim() ? c.inkSecondary : '#FFF' },
                ]}
              >
                Kiểm tra
              </Text>
            )}
          </Pressable>
        </View>

        {keyMsg && (
          <View
            style={[
              styles.msgBox,
              {
                backgroundColor: keyMsg.ok ? c.volt : 'rgba(230,0,35,0.12)',
                borderColor: c.line,
              },
            ]}
          >
            <Text style={[styles.msgText, { color: keyMsg.ok ? c.onVolt : '#B91C1C' }]}>
              {keyMsg.text}
            </Text>
          </View>
        )}
      </View>

      <HardwareKey
        onPress={handleSave}
        shadowColor={c.line}
        style={[styles.saveBtn, { backgroundColor: c.signal, borderColor: c.line }]}
      >
        <Ionicons name="checkmark" size={18} color={c.onSignal} />
        <Text style={[styles.saveBtnText, { color: c.onSignal }]}>
          {savedFlag ? 'ĐÃ LƯU ✓' : 'LƯU THAY ĐỔI'}
        </Text>
      </HardwareKey>

      {/* ============ BACKUP & RESET ============ */}
      <View style={[styles.card, cardStyle]}>
        <Text style={[styles.cardTitle, { color: c.ink }]}>Sao lưu & dữ liệu</Text>
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <Pressable
            onPress={handleExport}
            style={[styles.secBtn, { backgroundColor: c.bg, borderColor: c.line }]}
          >
            <Ionicons name="share-outline" size={16} color={c.ink} />
            <Text style={[styles.secBtnText, { color: c.ink }]}>Xuất JSON</Text>
          </Pressable>
          <Pressable
            onPress={() => {
              Alert.alert(
                'Khôi phục dữ liệu mẫu?',
                'Dữ liệu cục bộ hiện tại sẽ được thay bằng dữ liệu mẫu.',
                [
                  { text: 'Hủy', style: 'cancel' },
                  { text: 'Khôi phục', style: 'destructive', onPress: onResetDemo },
                ]
              );
            }}
            style={[styles.secBtn, { backgroundColor: 'rgba(230,0,35,0.1)', borderColor: '#E60023' }]}
          >
            <Ionicons name="refresh-outline" size={16} color="#E60023" />
            <Text style={[styles.secBtnText, { color: '#E60023' }]}>Dữ liệu mẫu</Text>
          </Pressable>
        </View>
      </View>

      {/* ============ FIRMWARE VERSION STAMP & BOOT INTRO PREVIEW ============ */}
      <View
        style={{
          alignItems: 'center',
          gap: 8,
          paddingVertical: 10,
          opacity: 0.9,
        }}
      >
        <Text style={{ fontFamily: lp.monoFont, fontSize: 10.5, color: lp.muted, letterSpacing: 1 }}>
          {formatVersionStamp('full')}
        </Text>
        <Text style={{ fontFamily: lp.monoFont, fontSize: 9, color: lp.tertiary, letterSpacing: 0.7 }}>
          {`BUNDLE: ${APP_BUNDLE_ID} · ${activeLayout.index} ${activeLayout.name.toUpperCase()}`}
        </Text>
        {onReplayBootIntro && (
          <Pressable
            onPress={() => {
              Haptics.selectionAsync();
              onReplayBootIntro();
            }}
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              gap: 6,
              paddingHorizontal: 14,
              paddingVertical: 7,
              borderRadius: lp.chipRadius,
              borderWidth: 1,
              borderColor: lp.border,
              backgroundColor: lp.surfaceAlt,
            }}
          >
            <Ionicons name="play-outline" size={13} color={lp.accent} />
            <Text style={{ fontFamily: lp.monoFont, fontSize: 10, color: lp.ink }}>
              XEM THỬ HIỆU ỨNG MỞ APP
            </Text>
          </Pressable>
        )}
      </View>
      </LayoutPaperShell>
    </ScrollView>

    <HeroPortraitModal
      visible={heroStudioOpen}
      layoutMode={heroStudioSlot}
      layoutLabel={ANIME_CHARACTER_META[heroStudioSlot].label}
      userName={settings.name}
      defaultAssets={ANIME_CHARACTER_META[heroStudioSlot].assets}
      currentHero={settings.customHeroes?.[heroStudioSlot] ?? null}
      onClose={() => setHeroStudioOpen(false)}
      onSave={(hero, options) => handleSaveCustomHero(heroStudioSlot, hero, options)}
    />
    </View>
  );
};

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: 'transparent' },
  content: { paddingHorizontal: 14, paddingTop: 12, paddingBottom: 162, gap: 14 },
  header: { borderBottomWidth: 1.5, paddingBottom: 6 },
  sub: { fontFamily: MONO, fontSize: 10, letterSpacing: 1 },
  title: { fontFamily: DISPLAY, fontSize: 28, letterSpacing: -0.6 },
  card: { padding: 15, gap: 11 },
  cardTitle: { fontFamily: DISPLAY, fontSize: 16 },
  label: { fontFamily: MONO, fontSize: 10 },
  desc: { fontFamily: SANS, fontSize: 13, lineHeight: 19 },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  input: { paddingHorizontal: 12, paddingVertical: 10, fontFamily: SANS, fontSize: 14.5 },

  themeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
    paddingHorizontal: 12,
    paddingVertical: 11,
  },
  swatches: { flexDirection: 'row', gap: 3 },
  swatch: { width: 14, height: 14, borderRadius: 7, borderWidth: 1 },
  themeName: { fontFamily: SANS_BOLD, fontSize: 13.5 },
  themeTagTxt: { fontFamily: MONO, fontSize: 8.5, letterSpacing: 0.7 },
  themeDesc: { fontFamily: SANS, fontSize: 11.5, marginTop: 1 },

  calBigInput: {
    fontFamily: DISPLAY,
    fontSize: 28,
    marginTop: 2,
    fontVariant: ['tabular-nums'],
    padding: 0,
  },
  presetRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  mpChip: {
    flex: 1,
    minWidth: '22%',
    borderWidth: 1.2,
    borderRadius: 6,
    paddingVertical: 7,
    paddingHorizontal: 4,
    alignItems: 'center',
  },
  mpTitle: { fontFamily: SANS_BOLD, fontSize: 11 },
  mpNums: { fontFamily: MONO, fontSize: 9, marginTop: 1 },
  pctTotal: { fontFamily: MONO, fontSize: 10.5 },

  macroGrid: { flexDirection: 'row', gap: 8 },
  macroBox: { flex: 1, borderRadius: 6, borderWidth: 1.5, padding: 10 },
  macroLabel: { fontFamily: MONO, fontSize: 9.5 },
  macroInput: {
    fontFamily: DISPLAY,
    fontSize: 20,
    marginTop: 2,
    fontVariant: ['tabular-nums'],
    padding: 0,
  },
  gramPreview: { fontFamily: MONO, fontSize: 10.5, marginTop: 2 },

  testBtn: {
    paddingHorizontal: 14,
    borderRadius: 6,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  testBtnText: { fontFamily: MONO, fontSize: 11.5, color: '#FFF' },
  msgBox: { borderRadius: 6, borderWidth: 1, paddingHorizontal: 11, paddingVertical: 8 },
  msgText: { fontFamily: MONO, fontSize: 11.5, lineHeight: 17 },
  saveBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    borderWidth: 1.5,
    borderRadius: 8,
    paddingVertical: 14,
  },
  saveBtnText: { fontFamily: MONO, fontSize: 13, letterSpacing: 1 },
  secBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    borderWidth: 1.5,
    borderRadius: 6,
    paddingVertical: 11,
  },
  secBtnText: { fontFamily: MONO, fontSize: 11.5 },
  deleteAccBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 11,
    borderRadius: 6,
    borderWidth: 1.2,
    borderColor: '#E60023',
    backgroundColor: 'rgba(230,0,35,0.07)',
  },
  deleteAccTxt: { fontFamily: SANS_BOLD, fontSize: 12.5, color: '#E60023' },
});
