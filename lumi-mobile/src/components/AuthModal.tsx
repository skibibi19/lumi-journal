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
import { TapeLabel } from './ArtElements';
import { useLayout } from '../lib/layoutContext';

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
  const lp = useLayout();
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
        <View style={[styles.sheet, { backgroundColor: lp.modalBg, borderColor: lp.border, borderRadius: lp.cardRadius + 4 }]}>
          <View style={styles.top}>
            <TapeLabel text="ACCESS // AUTH" bg={lp.accent2} color={lp.onAccent2} style={{ borderRadius: lp.chipRadius }} />
            <Pressable
              onPress={onClose}
              style={[styles.closeBtn, { backgroundColor: lp.surfaceAlt, borderColor: lp.border, borderRadius: 999 }]}
            >
              <Ionicons name="close" size={18} color={lp.ink} />
            </Pressable>
          </View>

          {signupSuccess ? (
            <View style={[styles.successCard, { backgroundColor: lp.accent2, borderColor: lp.border, borderRadius: lp.cardRadius }]}>
              <View style={styles.successIcon}>
                <Ionicons name="checkmark-circle" size={44} color={lp.onAccent2} />
              </View>
              <Text style={[styles.successTitle, { fontFamily: lp.titleFont, color: lp.onAccent2 }]}>Tạo tài khoản thành công!</Text>
              <Text style={[styles.successEmail, { fontFamily: lp.monoFont, color: lp.ink, backgroundColor: lp.modalBg, borderColor: lp.border }]}>{signupSuccess.email}</Text>
              <Text style={[styles.successSub, { fontFamily: lp.bodyFont, color: lp.onAccent2 }]}>
                {signupSuccess.needsVerify
                  ? 'Hãy kiểm tra hộp thư email (cả mục Spam) để bấm xác nhận, sau đó quay lại đăng nhập nhé!'
                  : 'Đang đăng nhập và đồng bộ dữ liệu Cloud của bạn...'}
              </Text>
              {signupSuccess.needsVerify && (
                <Pressable
                  onPress={() => {
                    setSignupSuccess(null);
                    setMode('login');
                    setMsg(null);
                  }}
                  style={[styles.submitBtn, { width: '100%', backgroundColor: lp.accent, borderColor: 'transparent', borderRadius: lp.buttonRadius }]}
                >
                  <Text style={[styles.submitTxt, { fontFamily: lp.monoFont, color: lp.onAccent }]}>ĐI TỚI ĐĂNG NHẬP</Text>
                </Pressable>
              )}
            </View>
          ) : (
            <>
              <Text style={[styles.title, { fontFamily: lp.titleFont, fontStyle: lp.titleItalic ? 'italic' : 'normal', color: lp.ink }]}>
                {mode === 'login' ? 'Đăng nhập tài khoản' : 'Tạo tài khoản mới'}
              </Text>
              <Text style={[styles.sub, { fontFamily: lp.bodyFont, color: lp.muted }]}>
                Đồng bộ ảnh Instant, calo và nhật ký giữa iPhone & máy tính.
              </Text>

              <View style={[styles.switchRow, { backgroundColor: lp.surfaceAlt, borderColor: lp.border, borderRadius: lp.chipRadius }]}>
                <Pressable
                  onPress={() => {
                    setMode('login');
                    setMsg(null);
                  }}
                  style={[styles.switchBtn, { borderRadius: lp.chipRadius }, mode === 'login' && { backgroundColor: lp.accent }]}
                >
                  <Text
                    style={[
                      styles.switchTxt,
                      { fontFamily: lp.monoFont, color: mode === 'login' ? lp.onAccent : lp.ink },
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
                  style={[styles.switchBtn, { borderRadius: lp.chipRadius }, mode === 'signup' && { backgroundColor: lp.accent }]}
                >
                  <Text
                    style={[
                      styles.switchTxt,
                      { fontFamily: lp.monoFont, color: mode === 'signup' ? lp.onAccent : lp.ink },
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
                  placeholderTextColor={lp.tertiary}
                  style={[styles.input, { fontFamily: lp.bodyFont, backgroundColor: lp.surfaceAlt, borderColor: lp.border, borderRadius: lp.inputRadius, color: lp.ink }]}
                />
              )}

              <TextInput
                value={email}
                onChangeText={setEmail}
                placeholder="Email"
                placeholderTextColor={lp.tertiary}
                keyboardType="email-address"
                autoCapitalize="none"
                autoCorrect={false}
                style={[styles.input, { fontFamily: lp.bodyFont, backgroundColor: lp.surfaceAlt, borderColor: lp.border, borderRadius: lp.inputRadius, color: lp.ink }]}
              />

              <TextInput
                value={password}
                onChangeText={setPassword}
                placeholder="Mật khẩu (tối thiểu 6 ký tự)"
                placeholderTextColor={lp.tertiary}
                secureTextEntry
                style={[styles.input, { fontFamily: lp.bodyFont, backgroundColor: lp.surfaceAlt, borderColor: lp.border, borderRadius: lp.inputRadius, color: lp.ink }]}
              />

              {msg && (
                <View
                  style={[
                    styles.msgBox,
                    {
                      backgroundColor: msg.ok ? lp.accent2 : COLORS.crimsonSoft,
                      borderColor: lp.border,
                      borderRadius: lp.innerRadius,
                    },
                  ]}
                >
                  <Text style={[styles.msgTxt, { color: msg.ok ? lp.onAccent2 : lp.ink }]}>{msg.text}</Text>
                </View>
              )}

              <Pressable
                onPress={handleSubmit}
                disabled={loading}
                style={[styles.submitBtn, { backgroundColor: lp.accent, borderColor: 'transparent', borderRadius: lp.buttonRadius }]}
              >
                {loading ? (
                  <ActivityIndicator color={lp.onAccent} />
                ) : (
                  <Text style={[styles.submitTxt, { fontFamily: lp.monoFont, color: lp.onAccent }]}>
                    {mode === 'login' ? 'ĐĂNG NHẬP NGAY' : 'TẠO TÀI KHOẢN'}
                  </Text>
                )}
              </Pressable>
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
