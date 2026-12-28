import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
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
import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import type { UserSettings } from '../types';
import { testGeminiApiKey } from '../lib/aiService';
import { storage } from '../lib/storage';
import { getSupabaseConfig, saveSupabaseConfig } from '../lib/supabase';
import { THEME_PRESETS, type ThemeId } from '../lib/themePresets';
import { DISPLAY, MONO, SANS, SANS_BOLD, useTheme } from '../theme';
import { HardwareKey, TapeLabel } from '../components/ArtElements';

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
}) => {
  const { theme, setThemeId } = useTheme();
  const c = theme.colors;

  const [name, setName] = useState(settings.name);
  const [calGoal, setCalGoal] = useState(String(settings.dailyCalorieGoal));

  // Derive initial percentages from saved grams
  const initialTotal = Math.max(
    1,
    settings.proteinGoal * 4 + settings.carbsGoal * 4 + settings.fatGoal * 9
  );
  const [pPct, setPPct] = useState(String(Math.round(((settings.proteinGoal * 4) / initialTotal) * 100)));
  const [cPct, setCPct] = useState(String(Math.round(((settings.carbsGoal * 4) / initialTotal) * 100)));
  const [fPct, setFPct] = useState(String(Math.round(((settings.fatGoal * 9) / initialTotal) * 100)));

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

  useEffect(() => {
    getSupabaseConfig().then((cfg) => {
      setSbUrl(cfg.url);
      setSbAnon(cfg.anonKey);
    });
  }, []);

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
      dailyCalorieGoal: Math.max(800, Math.round(Number(calGoal) || 2000)),
      proteinGoal: Math.max(20, Math.round(Number(proGoal) || 110)),
      carbsGoal: Math.max(20, Math.round(Number(carbGoal) || 230)),
      fatGoal: Math.max(15, Math.round(Number(fatGoal) || 65)),
      geminiApiKey: apiKey.trim(),
      themeId: theme.id,
    });
    setSavedFlag(true);
    setTimeout(() => setSavedFlag(false), 1800);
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
          dialogTitle: 'Sao lưu dữ liệu Lumi',
        });
      } else {
        Alert.alert('Đã tạo file sao lưu', file.uri);
      }
    } catch (err) {
      Alert.alert('Lỗi xuất dữ liệu', err instanceof Error ? err.message : 'Thử lại sau.');
    }
  };

  const cardStyle = {
    backgroundColor: c.surface,
    borderColor: c.line,
    borderWidth: theme.borderWidth,
    borderRadius: theme.radius,
  };
  const inputStyle = {
    backgroundColor: c.bg,
    borderColor: c.line,
    borderWidth: 1,
    borderRadius: Math.min(theme.radius, 10),
    color: c.ink,
  };

  return (
    <ScrollView
      style={styles.root}
      contentContainerStyle={styles.content}
      keyboardShouldPersistTaps="handled"
      showsVerticalScrollIndicator={false}
    >
      <View style={[styles.header, { borderBottomColor: c.line }]}>
        <Text style={[styles.sub, { color: c.inkSecondary }]}>SYSTEM // CONFIG</Text>
        <Text style={[styles.title, { color: c.ink }]}>Cài đặt</Text>
      </View>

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

      {/* ============ PROFILE & MACRO % SPLIT ============ */}
      <View style={[styles.card, cardStyle]}>
        <Text style={[styles.cardTitle, { color: c.ink }]}>
          Hồ sơ & chia P / C / F theo %
        </Text>

        <View style={{ gap: 6 }}>
          <Text style={[styles.label, { color: c.inkSecondary }]}>Tên hiển thị</Text>
          <TextInput value={name} onChangeText={setName} style={[styles.input, inputStyle]} />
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

      {/* ============ GEMINI API KEY ============ */}
      <View style={[styles.card, cardStyle]}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <Ionicons name="key-outline" size={18} color={c.cobalt} />
          <Text style={[styles.cardTitle, { color: c.ink }]}>
            Gemini AI Key (iOS Keychain)
          </Text>
        </View>
        <Text style={[styles.desc, { color: c.inkSecondary }]}>
          Key được mã hóa trong SecureStore / Keychain trên máy. Tự động chọn model Flash ổn định nhất và tự chuyển dự phòng khi quá tải.
        </Text>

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
              { backgroundColor: c.cobalt, borderColor: c.line },
              (testing || !apiKey.trim()) && { opacity: 0.4 },
            ]}
          >
            {testing ? (
              <ActivityIndicator size="small" color="#FFF" />
            ) : (
              <Text style={styles.testBtnText}>Kiểm tra</Text>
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
    </ScrollView>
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
