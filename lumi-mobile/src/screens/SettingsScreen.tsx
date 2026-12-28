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
import { COLORS, DISPLAY, MONO } from '../theme';
import { HardwareKey, TapeLabel } from '../components/ArtElements';

interface SettingsScreenProps {
  settings: UserSettings;
  userEmail: string | null;
  syncing: boolean;
  onSaveSettings: (s: UserSettings) => void;
  onResetDemo: () => void;
  onOpenAuth: () => void;
  onSignOut: () => void;
  onPushCloud: () => Promise<void>;
  onPullCloud: () => Promise<void>;
}

export const SettingsScreen: React.FC<SettingsScreenProps> = ({
  settings,
  userEmail,
  syncing,
  onSaveSettings,
  onResetDemo,
  onOpenAuth,
  onSignOut,
  onPushCloud,
  onPullCloud,
}) => {
  const [name, setName] = useState(settings.name);
  const [calGoal, setCalGoal] = useState(String(settings.dailyCalorieGoal));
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

  useEffect(() => {
    getSupabaseConfig().then((cfg) => {
      setSbUrl(cfg.url);
      setSbAnon(cfg.anonKey);
    });
  }, []);

  const handleSave = () => {
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    onSaveSettings({
      name: name.trim() || 'Bạn',
      dailyCalorieGoal: Math.max(800, Math.round(Number(calGoal) || 2000)),
      proteinGoal: Math.max(20, Math.round(Number(proGoal) || 110)),
      carbsGoal: Math.max(20, Math.round(Number(carbGoal) || 230)),
      fatGoal: Math.max(15, Math.round(Number(fatGoal) || 65)),
      geminiApiKey: apiKey.trim(),
    });
    setSavedFlag(true);
    setTimeout(() => setSavedFlag(false), 1800);
  };

  const handleTestKey = async () => {
    setTesting(true);
    setKeyMsg(null);
    try {
      const res = await testGeminiApiKey(apiKey);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      setKeyMsg({
        ok: true,
        text: `Kết nối thành công! Model chính: ${res.model}${res.fallbackCount > 0 ? ` (+${res.fallbackCount} model dự phòng tự động)` : ''}. Nhớ bấm "Lưu thay đổi".`,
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

  const handleExport = async () => {
    try {
      const payload = await storage.exportPayload();
      const file = new File(Paths.cache, `lumi-backup-${new Date().toISOString().slice(0, 10)}.json`);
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
      Alert.alert(
        'Lỗi xuất dữ liệu',
        err instanceof Error ? err.message : 'Thử lại sau nhé.'
      );
    }
  };

  return (
    <ScrollView
      style={styles.root}
      contentContainerStyle={styles.content}
      keyboardShouldPersistTaps="handled"
      showsVerticalScrollIndicator={false}
    >
      <View style={{ borderBottomWidth: 1.5, borderBottomColor: COLORS.ink, paddingBottom: 6 }}>
        <Text style={styles.sub}>SYSTEM // CONFIG</Text>
        <Text style={styles.title}>SETTINGS</Text>
      </View>

      {/* Account & Supabase Cloud Database */}
      <View style={styles.card}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <Ionicons name="cloud-outline" size={18} color={COLORS.ink} />
            <Text style={styles.cardTitle}>Cloud DB & Tài khoản</Text>
          </View>
          <TapeLabel
            text={userEmail ? '● SIGNED IN' : '○ LOCAL'}
            bg={userEmail ? COLORS.volt : COLORS.surfaceAlt}
            color={COLORS.ink}
            style={{ borderWidth: 1, borderColor: COLORS.ink }}
          />
        </View>

        {userEmail ? (
          <View style={{ gap: 10 }}>
            <Text style={styles.desc}>
              Đang đăng nhập: <Text style={{ fontWeight: '700', color: COLORS.ink }}>{userEmail}</Text>
            </Text>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <Pressable
                onPress={async () => {
                  await onPullCloud();
                  setSbSaved('Đã tải dữ liệu mới nhất từ Cloud!');
                }}
                disabled={syncing}
                style={[styles.secBtn, { backgroundColor: COLORS.volt }]}
              >
                <Ionicons name="cloud-download-outline" size={16} color={COLORS.ink} />
                <Text style={styles.secBtnText}>
                  {syncing ? '...' : 'Tải về'}
                </Text>
              </Pressable>
              <Pressable
                onPress={async () => {
                  await onPushCloud();
                  setSbSaved('Đã đẩy toàn bộ dữ liệu máy lên Cloud!');
                }}
                disabled={syncing}
                style={styles.secBtn}
              >
                <Ionicons name="cloud-upload-outline" size={16} color={COLORS.ink} />
                <Text style={styles.secBtnText}>
                  {syncing ? '...' : 'Đẩy lên'}
                </Text>
              </Pressable>
              <Pressable
                onPress={onSignOut}
                style={[styles.secBtn, { flex: 0.7, backgroundColor: COLORS.dangerSoft }]}
              >
                <Text style={[styles.secBtnText, { color: COLORS.danger }]}>Thoát</Text>
              </Pressable>
            </View>
          </View>
        ) : (
          <View style={{ gap: 9 }}>
            <Text style={styles.desc}>
              Dán URL & Anon Public Key từ Supabase (miễn phí) để bật đăng nhập và đồng bộ ảnh/calo/nhật ký giữa iPhone & máy tính.
            </Text>
            <TextInput
              value={sbUrl}
              onChangeText={(v) => {
                setSbUrl(v);
                setSbSaved('');
              }}
              placeholder="https://xxxx.supabase.co"
              placeholderTextColor={COLORS.inkTertiary}
              autoCapitalize="none"
              autoCorrect={false}
              style={[styles.input, { fontFamily: MONO, fontSize: 12 }]}
            />
            <TextInput
              value={sbAnon}
              onChangeText={(v) => {
                setSbAnon(v);
                setSbSaved('');
              }}
              placeholder="Supabase Anon Public Key"
              placeholderTextColor={COLORS.inkTertiary}
              secureTextEntry
              autoCapitalize="none"
              autoCorrect={false}
              style={[styles.input, { fontFamily: MONO, fontSize: 12 }]}
            />
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <Pressable
                onPress={async () => {
                  await saveSupabaseConfig({ url: sbUrl, anonKey: sbAnon });
                  Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
                  setSbSaved('Đã lưu kết nối Supabase!');
                }}
                style={styles.secBtn}
              >
                <Ionicons name="save-outline" size={15} color={COLORS.ink} />
                <Text style={styles.secBtnText}>Lưu kết nối</Text>
              </Pressable>
              <Pressable
                onPress={async () => {
                  await saveSupabaseConfig({ url: sbUrl, anonKey: sbAnon });
                  onOpenAuth();
                }}
                style={[styles.secBtn, { backgroundColor: COLORS.signal }]}
              >
                <Ionicons name="person-outline" size={15} color={COLORS.ink} />
                <Text style={styles.secBtnText}>Đăng nhập</Text>
              </Pressable>
            </View>
          </View>
        )}

        {sbSaved ? (
          <View style={[styles.msgBox, { backgroundColor: COLORS.volt }]}>
            <Text style={styles.msgText}>{sbSaved}</Text>
          </View>
        ) : null}
      </View>

      {/* Profile & Goals */}
      <View style={styles.card}>
        <Text style={styles.cardTitle}>Hồ sơ & mục tiêu calo</Text>

        <View style={{ gap: 6 }}>
          <Text style={styles.label}>Tên hiển thị</Text>
          <TextInput
            value={name}
            onChangeText={setName}
            style={styles.input}
          />
        </View>

        <View style={styles.macroGrid}>
          <View style={[styles.macroBox, { backgroundColor: COLORS.calorieSoft }]}>
            <Text style={[styles.macroLabel, { color: COLORS.calorieText }]}>
              Calo/ngày
            </Text>
            <TextInput
              keyboardType="number-pad"
              value={calGoal}
              onChangeText={setCalGoal}
              style={styles.macroInput}
            />
          </View>
          <View style={styles.macroBox}>
            <Text style={[styles.macroLabel, { color: COLORS.protein }]}>
              Đạm (g)
            </Text>
            <TextInput
              keyboardType="number-pad"
              value={proGoal}
              onChangeText={setProGoal}
              style={styles.macroInput}
            />
          </View>
        </View>
        <View style={styles.macroGrid}>
          <View style={styles.macroBox}>
            <Text style={[styles.macroLabel, { color: COLORS.carbs }]}>
              Carb (g)
            </Text>
            <TextInput
              keyboardType="number-pad"
              value={carbGoal}
              onChangeText={setCarbGoal}
              style={styles.macroInput}
            />
          </View>
          <View style={styles.macroBox}>
            <Text style={[styles.macroLabel, { color: COLORS.fat }]}>
              Béo (g)
            </Text>
            <TextInput
              keyboardType="number-pad"
              value={fatGoal}
              onChangeText={setFatGoal}
              style={styles.macroInput}
            />
          </View>
        </View>
      </View>

      {/* Gemini API Key in iOS Keychain */}
      <View style={styles.card}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <Ionicons name="key-outline" size={18} color={COLORS.blue} />
          <Text style={styles.cardTitle}>Gemini AI Key (iOS Keychain)</Text>
        </View>
        <Text style={styles.desc}>
          API Key được lưu mã hóa trực tiếp trong{' '}
          <Text style={{ fontWeight: '600', color: COLORS.ink }}>
            iOS Keychain (SecureStore)
          </Text>{' '}
          trên máy bạn — an toàn hơn nhiều so với trình duyệt web. Tự động chọn
          model Flash mới nhất khả dụng.
        </Text>

        <View style={{ flexDirection: 'row', gap: 8 }}>
          <TextInput
            value={apiKey}
            onChangeText={(v) => {
              setApiKey(v);
              setKeyMsg(null);
            }}
            placeholder="Dán API Key (AQ... hoặc AIza...)"
            placeholderTextColor={COLORS.inkTertiary}
            secureTextEntry
            autoCapitalize="none"
            autoCorrect={false}
            style={[styles.input, { flex: 1, fontFamily: MONO }]}
          />
          <Pressable
            onPress={handleTestKey}
            disabled={testing || !apiKey.trim()}
            style={[styles.testBtn, (testing || !apiKey.trim()) && { opacity: 0.4 }]}
          >
            {testing ? (
              <ActivityIndicator size="small" color={COLORS.blue} />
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
                backgroundColor: keyMsg.ok ? COLORS.successSoft : COLORS.dangerSoft,
              },
            ]}
          >
            <Text
              style={[
                styles.msgText,
                { color: keyMsg.ok ? COLORS.successText : '#B91C1C' },
              ]}
            >
              {keyMsg.text}
            </Text>
          </View>
        )}
      </View>

      <HardwareKey onPress={handleSave} style={styles.saveBtn}>
        <Ionicons name="checkmark" size={18} color={COLORS.ink} />
        <Text style={styles.saveBtnText}>
          {savedFlag ? 'SAVED ✓' : 'SAVE CONFIG'}
        </Text>
      </HardwareKey>

      {/* Backup & Reset */}
      <View style={styles.card}>
        <Text style={styles.cardTitle}>Sao lưu & dữ liệu</Text>
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <Pressable onPress={handleExport} style={styles.secBtn}>
            <Ionicons name="share-outline" size={16} color={COLORS.ink} />
            <Text style={styles.secBtnText}>Xuất JSON</Text>
          </Pressable>
          <Pressable
            onPress={() => {
              Alert.alert(
                'Khôi phục dữ liệu mẫu?',
                'Dữ liệu hiện tại sẽ được thay bằng dữ liệu mẫu ban đầu.',
                [
                  { text: 'Hủy', style: 'cancel' },
                  { text: 'Khôi phục', style: 'destructive', onPress: onResetDemo },
                ]
              );
            }}
            style={[styles.secBtn, { backgroundColor: COLORS.dangerSoft }]}
          >
            <Ionicons name="refresh-outline" size={16} color={COLORS.danger} />
            <Text style={[styles.secBtnText, { color: COLORS.danger }]}>
              Dữ liệu mẫu
            </Text>
          </Pressable>
        </View>
      </View>
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: 'transparent' },
  content: { paddingHorizontal: 14, paddingTop: 12, paddingBottom: 162, gap: 14 },
  sub: { fontFamily: MONO, fontSize: 10, fontWeight: '700', letterSpacing: 1, color: COLORS.inkSecondary },
  title: { fontFamily: DISPLAY, fontSize: 28, fontWeight: '900', letterSpacing: -0.6, color: COLORS.ink },
  card: {
    backgroundColor: COLORS.surface,
    borderRadius: 4,
    padding: 15,
    gap: 11,
    borderWidth: 1.5,
    borderColor: COLORS.ink,
  },
  cardTitle: { fontFamily: DISPLAY, fontSize: 16, fontWeight: '800', color: COLORS.ink },
  label: { fontFamily: MONO, fontSize: 10.5, fontWeight: '700', color: COLORS.inkSecondary },
  desc: { fontSize: 13, color: COLORS.inkSecondary, lineHeight: 19 },
  input: {
    backgroundColor: COLORS.bg,
    borderRadius: 2,
    borderWidth: 1,
    borderColor: COLORS.ink,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14.5,
    color: COLORS.ink,
  },
  macroGrid: { flexDirection: 'row', gap: 10 },
  macroBox: {
    flex: 1,
    backgroundColor: COLORS.bg,
    borderRadius: 2,
    borderWidth: 1.5,
    borderColor: COLORS.ink,
    padding: 10,
  },
  macroLabel: { fontFamily: MONO, fontSize: 10, fontWeight: '700' },
  macroInput: {
    fontFamily: DISPLAY,
    fontSize: 20,
    fontWeight: '800',
    color: COLORS.ink,
    marginTop: 2,
    fontVariant: ['tabular-nums'],
    padding: 0,
  },
  testBtn: {
    backgroundColor: COLORS.cobalt,
    paddingHorizontal: 14,
    borderRadius: 2,
    borderWidth: 1.5,
    borderColor: COLORS.ink,
    alignItems: 'center',
    justifyContent: 'center',
  },
  testBtnText: { fontFamily: MONO, fontSize: 11.5, fontWeight: '700', color: '#FFF' },
  msgBox: { borderRadius: 2, borderWidth: 1, borderColor: COLORS.ink, paddingHorizontal: 11, paddingVertical: 8 },
  msgText: { fontFamily: MONO, fontSize: 11.5, lineHeight: 17 },
  saveBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: COLORS.volt,
    borderWidth: 1.5,
    borderColor: COLORS.ink,
    borderRadius: 3,
    paddingVertical: 14,
  },
  saveBtnText: { fontFamily: MONO, color: COLORS.ink, fontSize: 13, fontWeight: '700', letterSpacing: 1 },
  secBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: COLORS.bg,
    borderWidth: 1.5,
    borderColor: COLORS.ink,
    borderRadius: 2,
    paddingVertical: 11,
  },
  secBtnText: { fontFamily: MONO, fontSize: 11.5, fontWeight: '700', color: COLORS.ink },
});
