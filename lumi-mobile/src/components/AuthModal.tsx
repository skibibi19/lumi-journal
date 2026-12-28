import React, { useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import * as Haptics from 'expo-haptics';
import { Ionicons } from '@expo/vector-icons';
import { getSupabaseClient } from '../lib/supabase';
import { COLORS, DISPLAY, MONO, SANS, useTheme } from '../theme';
import { HardwareKey, TapeLabel } from './ArtElements';

interface AuthModalProps {
  visible: boolean;
  onClose: () => void;
  onAuthed: (userId: string, email: string) => void;
}

export const AuthModal: React.FC<AuthModalProps> = ({
  visible,
  onClose,
  onAuthed,
}) => {
  const { theme } = useTheme();
  const tc = theme.colors;
  const [mode, setMode] = useState<'login' | 'signup'>('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [signupSuccess, setSignupSuccess] = useState<{
    email: string;
    needsVerify: boolean;
  } | null>(null);

  const handleSubmit = async () => {
    setMsg(null);
    if (!email.trim() || !password) {
      setMsg({ ok: false, text: 'Nhập đầy đủ email và mật khẩu nhé.' });
      return;
    }
    setLoading(true);
    try {
      const supabase = await getSupabaseClient();
      if (!supabase) {
        setMsg({
          ok: false,
          text: 'Chưa kết nối Supabase. Hãy dán URL & Anon Key trong Cài đặt trước.',
        });
        return;
      }

      if (mode === 'login') {
        const { data, error } = await supabase.auth.signInWithPassword({
          email: email.trim(),
          password,
        });
        if (error) throw error;
        if (data.user) {
          Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
          onAuthed(data.user.id, data.user.email ?? email.trim());
          onClose();
        }
      } else {
        const { data, error } = await supabase.auth.signUp({
          email: email.trim(),
          password,
          options: { data: { name: name.trim() || 'Bạn' } },
        });
        if (error) throw error;
        if (data.session && data.user) {
          Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
          setSignupSuccess({
            email: data.user.email ?? email.trim(),
            needsVerify: false,
          });
          setTimeout(() => {
            onAuthed(data.user!.id, data.user!.email ?? email.trim());
            setSignupSuccess(null);
            onClose();
          }, 1400);
        } else {
          Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
          setSignupSuccess({
            email: email.trim(),
            needsVerify: true,
          });
        }
      }
    } catch (err) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      setMsg({
        ok: false,
        text: err instanceof Error ? err.message : 'Đăng nhập thất bại.',
      });
    } finally {
      setLoading(false);
    }
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onClose}
    >
      <KeyboardAvoidingView
        style={styles.backdrop}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <View style={[styles.sheet, { backgroundColor: tc.surface, borderColor: tc.line }]}>
          <View style={styles.top}>
            <TapeLabel text="ACCESS // AUTH" bg={tc.volt} color={tc.onVolt} />
            <Pressable
              onPress={onClose}
              style={[styles.closeBtn, { backgroundColor: tc.bg, borderColor: tc.line }]}
            >
              <Ionicons name="close" size={18} color={tc.ink} />
            </Pressable>
          </View>

          {signupSuccess ? (
            <View style={styles.successCard}>
              <View style={styles.successIcon}>
                <Ionicons name="checkmark-circle" size={44} color={COLORS.ink} />
              </View>
              <Text style={styles.successTitle}>Tạo tài khoản thành công!</Text>
              <Text style={styles.successEmail}>{signupSuccess.email}</Text>
              <Text style={styles.successSub}>
                {signupSuccess.needsVerify
                  ? 'Hãy kiểm tra hộp thư email (cả mục Spam) để bấm xác nhận, sau đó quay lại đăng nhập nhé!'
                  : 'Đang đăng nhập và đồng bộ dữ liệu Cloud của bạn...'}
              </Text>
              {signupSuccess.needsVerify && (
                <HardwareKey
                  onPress={() => {
                    setSignupSuccess(null);
                    setMode('login');
                    setMsg(null);
                  }}
                  style={[styles.submitBtn, { width: '100%', backgroundColor: COLORS.surface }]}
                >
                  <Text style={styles.submitTxt}>ĐI TỚI ĐĂNG NHẬP</Text>
                </HardwareKey>
              )}
            </View>
          ) : (
            <>
              <Text style={[styles.title, { color: tc.ink }]}>
                {mode === 'login' ? 'Đăng nhập tài khoản' : 'Tạo tài khoản mới'}
              </Text>
              <Text style={[styles.sub, { color: tc.inkSecondary }]}>
                Đồng bộ ảnh Instant, calo và nhật ký giữa iPhone & máy tính.
              </Text>

              <View style={[styles.switchRow, { backgroundColor: tc.bg, borderColor: tc.line }]}>
                <Pressable
                  onPress={() => {
                    setMode('login');
                    setMsg(null);
                  }}
                  style={[styles.switchBtn, mode === 'login' && { backgroundColor: tc.darkPlate }]}
                >
                  <Text
                    style={[
                      styles.switchTxt,
                      { color: mode === 'login' ? tc.volt : tc.ink },
                    ]}
                  >
                    ĐĂNG NHẬP
                  </Text>
                </Pressable>
                <Pressable
                  onPress={() => {
                    setMode('signup');
                    setMsg(null);
                  }}
                  style={[styles.switchBtn, mode === 'signup' && { backgroundColor: tc.darkPlate }]}
                >
                  <Text
                    style={[
                      styles.switchTxt,
                      { color: mode === 'signup' ? tc.volt : tc.ink },
                    ]}
                  >
                    ĐĂNG KÝ
                  </Text>
                </Pressable>
              </View>

              {mode === 'signup' && (
                <TextInput
                  value={name}
                  onChangeText={setName}
                  placeholder="Tên hiển thị"
                  placeholderTextColor={tc.inkTertiary}
                  style={[styles.input, { backgroundColor: tc.bg, borderColor: tc.line, color: tc.ink }]}
                />
              )}

              <TextInput
                value={email}
                onChangeText={setEmail}
                placeholder="Email"
                placeholderTextColor={tc.inkTertiary}
                keyboardType="email-address"
                autoCapitalize="none"
                autoCorrect={false}
                style={[styles.input, { backgroundColor: tc.bg, borderColor: tc.line, color: tc.ink }]}
              />

              <TextInput
                value={password}
                onChangeText={setPassword}
                placeholder="Mật khẩu (tối thiểu 6 ký tự)"
                placeholderTextColor={tc.inkTertiary}
                secureTextEntry
                style={[styles.input, { backgroundColor: tc.bg, borderColor: tc.line, color: tc.ink }]}
              />

              {msg && (
                <View
                  style={[
                    styles.msgBox,
                    {
                      backgroundColor: msg.ok ? COLORS.volt : COLORS.crimsonSoft,
                    },
                  ]}
                >
                  <Text style={styles.msgTxt}>{msg.text}</Text>
                </View>
              )}

              <HardwareKey
                onPress={handleSubmit}
                disabled={loading}
                style={styles.submitBtn}
              >
                {loading ? (
                  <ActivityIndicator color={COLORS.ink} />
                ) : (
                  <Text style={styles.submitTxt}>
                    {mode === 'login' ? 'ĐĂNG NHẬP NGAY' : 'TẠO TÀI KHOẢN'}
                  </Text>
                )}
              </HardwareKey>
            </>
          )}
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
};

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(17,17,17,0.75)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 18,
  },
  sheet: {
    width: '100%',
    maxWidth: 380,
    backgroundColor: COLORS.surface,
    borderWidth: 2,
    borderColor: COLORS.ink,
    borderRadius: 12,
    padding: 18,
    gap: 11,
  },
  top: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  closeBtn: {
    width: 32,
    height: 32,
    borderRadius: 6,
    borderWidth: 1.5,
    borderColor: COLORS.ink,
    backgroundColor: COLORS.bg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: { fontFamily: DISPLAY, fontSize: 22, color: COLORS.ink },
  sub: { fontFamily: SANS, fontSize: 13, color: COLORS.inkSecondary, lineHeight: 18 },
  switchRow: {
    flexDirection: 'row',
    borderWidth: 1.5,
    borderColor: COLORS.ink,
    borderRadius: 6,
    overflow: 'hidden',
    backgroundColor: COLORS.bg,
  },
  switchBtn: { flex: 1, paddingVertical: 9, alignItems: 'center' },
  switchActive: { backgroundColor: COLORS.ink },
  switchTxt: { fontFamily: MONO, fontSize: 11, color: COLORS.ink },
  input: {
    backgroundColor: COLORS.bg,
    borderWidth: 1.5,
    borderColor: COLORS.ink,
    borderRadius: 6,
    paddingHorizontal: 12,
    paddingVertical: 11,
    fontFamily: SANS,
    fontSize: 14.5,
    color: COLORS.ink,
  },
  msgBox: {
    borderWidth: 1.5,
    borderColor: COLORS.ink,
    borderRadius: 6,
    paddingHorizontal: 11,
    paddingVertical: 8,
  },
  msgTxt: { fontFamily: SANS, fontSize: 12.5, color: COLORS.ink, lineHeight: 17 },
  submitBtn: {
    backgroundColor: COLORS.signal,
    borderWidth: 1.5,
    borderColor: COLORS.ink,
    borderRadius: 8,
    paddingVertical: 13,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 2,
  },
  submitTxt: { fontFamily: MONO, fontSize: 12.5, color: COLORS.ink },
  successCard: {
    alignItems: 'center',
    backgroundColor: COLORS.volt,
    borderWidth: 2,
    borderColor: COLORS.ink,
    borderRadius: 10,
    padding: 18,
    gap: 8,
  },
  successIcon: { marginBottom: 2 },
  successTitle: {
    fontFamily: DISPLAY,
    fontSize: 20,
    color: COLORS.ink,
    textAlign: 'center',
  },
  successEmail: {
    fontFamily: MONO,
    fontSize: 12,
    color: COLORS.ink,
    backgroundColor: COLORS.surface,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderWidth: 1,
    borderColor: COLORS.ink,
    borderRadius: 4,
  },
  successSub: {
    fontFamily: SANS,
    fontSize: 13,
    color: COLORS.ink,
    textAlign: 'center',
    lineHeight: 19,
    marginBottom: 4,
  },
});
