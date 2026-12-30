import React, { useEffect, useState } from 'react';
import {
  Alert,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import * as ImagePicker from 'expo-image-picker';
import * as Haptics from 'expo-haptics';
import { Ionicons } from '@expo/vector-icons';
import type {
  AnimeLayoutId,
  CustomHeroConfig,
  HeroAuraPreset,
  HeroBlendMode,
  HeroIntensity,
  HeroMotionStyle,
} from '../types';
import {
  HERO_AURA_OPTIONS,
  HERO_AURA_SPECS,
  HERO_BLEND_OPTIONS,
  HERO_INTENSITY_OPTIONS,
  HERO_MOTION_OPTIONS,
  createDefaultCustomHero,
  resolveHeroPalette,
} from '../lib/heroThemes';
import {
  deletePersistedPhoto,
  detectImageExtension,
  persistPhotoToDocuments,
} from '../lib/photoHelpers';
import { playSound } from '../lib/soundEngine';
import { DISPLAY, DISPLAY_BLACK, MONO, SANS, SANS_BOLD } from '../theme';
import { SlidingSegmented } from './SlidingSegmented';
import { HeroSceneLayers, type DefaultSceneAssets } from './HeroSceneLayers';

export interface HeroPortraitModalProps {
  visible: boolean;
  layoutMode: AnimeLayoutId;
  layoutLabel: string;
  userName: string;
  defaultAssets: DefaultSceneAssets;
  currentHero?: CustomHeroConfig | null;
  onClose: () => void;
  onSave: (
    hero: CustomHeroConfig | null,
    options: { applyToAllSlots: boolean }
  ) => void;
}

const SCALE_PRESETS = [
  { key: '0.88', label: '0.88x', value: 0.88 },
  { key: '1', label: '1.0x', value: 1.0 },
  { key: '1.15', label: '1.15x', value: 1.15 },
  { key: '1.28', label: '1.28x', value: 1.28 },
];

const FOCUS_PRESETS = [
  { key: '-14', label: 'Cao', value: -14 },
  { key: '0', label: 'Giữa', value: 0 },
  { key: '12', label: 'Thấp', value: 12 },
];

export const HeroPortraitModal: React.FC<HeroPortraitModalProps> = ({
  visible,
  layoutMode,
  layoutLabel,
  userName,
  defaultAssets,
  currentHero,
  onClose,
  onSave,
}) => {
  const [draft, setDraft] = useState<CustomHeroConfig | null>(null);
  const [tempPickedExt, setTempPickedExt] = useState<'jpg' | 'png' | 'webp'>('jpg');
  const [isFreshPick, setIsFreshPick] = useState(false);
  const [applyToAll, setApplyToAll] = useState(false);

  useEffect(() => {
    if (!visible) return;
    setDraft(currentHero ? { ...currentHero } : null);
    setIsFreshPick(false);
    setApplyToAll(false);
  }, [visible, currentHero, layoutMode]);

  const palette = resolveHeroPalette(layoutMode, draft?.auraPreset);

  const pickPortrait = async (fromCamera: boolean) => {
    Haptics.selectionAsync();
    playSound('tap');
    const perm = fromCamera
      ? await ImagePicker.requestCameraPermissionsAsync()
      : await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      Alert.alert(
        fromCamera ? 'Cần quyền camera' : 'Cần quyền thư viện ảnh',
        'Hãy cấp quyền trong Cài đặt iPhone để chọn ảnh chân dung cho thẻ Hero.'
      );
      return;
    }

    // allowsEditing: false keeps transparent PNG alpha intact (iOS Lift Subject stickers!)
    const res = fromCamera
      ? await ImagePicker.launchCameraAsync({
          allowsEditing: false,
          quality: 0.88,
        })
      : await ImagePicker.launchImageLibraryAsync({
          mediaTypes: ['images'],
          allowsEditing: false,
          quality: 0.88,
        });

    if (res.canceled || !res.assets[0]) return;
    const asset = res.assets[0];
    const ext = detectImageExtension(asset.uri, asset.mimeType);
    const isPng = ext === 'png';
    setTempPickedExt(ext);
    setIsFreshPick(true);

    setDraft((prev) => {
      if (prev) {
        return {
          ...prev,
          photoUri: asset.uri,
          blendMode: isPng ? 'cutout' : prev.blendMode === 'cutout' ? 'fade' : prev.blendMode,
          showRuneRing: isPng ? true : prev.showRuneRing,
          updatedAt: new Date().toISOString(),
        };
      }
      return createDefaultCustomHero(layoutMode, asset.uri, isPng);
    });
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    playSound('capture');
  };

  const handleSelectAura = (aura: HeroAuraPreset) => {
    Haptics.selectionAsync();
    playSound('switch');
    setDraft((prev) => {
      if (!prev) return null;
      if (aura === 'auto') {
        const autoPal = resolveHeroPalette(layoutMode, 'auto');
        return {
          ...prev,
          auraPreset: 'auto',
          motionStyle: autoPal.defaultMotion,
          showRuneRing: prev.blendMode === 'cutout' ? true : autoPal.defaultRuneRing,
          showLightning: autoPal.defaultLightning,
        };
      }
      const spec = HERO_AURA_SPECS[aura];
      return {
        ...prev,
        auraPreset: aura,
        motionStyle: spec.defaultMotion,
        showRuneRing: spec.defaultRuneRing || prev.blendMode === 'cutout',
        showLightning: spec.defaultLightning,
      };
    });
  };

  const handleSave = () => {
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    playSound('success');
    if (!draft) {
      if (currentHero?.photoUri) deletePersistedPhoto(currentHero.photoUri);
      onSave(null, { applyToAllSlots: applyToAll });
      onClose();
      return;
    }

    let finalUri = draft.photoUri;
    if (isFreshPick) {
      const slotKey = applyToAll ? 'hero-all' : `hero-${layoutMode}-${Date.now()}`;
      finalUri = persistPhotoToDocuments(draft.photoUri, slotKey, tempPickedExt);
      if (
        !applyToAll &&
        currentHero?.photoUri &&
        currentHero.photoUri !== finalUri
      ) {
        deletePersistedPhoto(currentHero.photoUri);
      }
    }

    onSave(
      {
        ...draft,
        photoUri: finalUri,
        tagline: draft.tagline?.trim() || undefined,
        updatedAt: new Date().toISOString(),
      },
      { applyToAllSlots: applyToAll }
    );
    onClose();
  };

  const handleResetDefault = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    playSound('tap');
    setDraft(null);
    setIsFreshPick(false);
  };

  return (
    <Modal
      visible={visible}
      animationType="slide"
      presentationStyle="pageSheet"
      onRequestClose={onClose}
    >
      <View
        style={
          Platform.OS === 'web'
            ? { flex: 1, backgroundColor: '#040407', alignItems: 'center' }
            : { flex: 1, backgroundColor: '#090A12' }
        }
      >
        <SafeAreaView
          style={[
            styles.root,
            Platform.OS === 'web' && {
              width: '100%',
              maxWidth: 430,
              borderLeftWidth: 1,
              borderRightWidth: 1,
              borderColor: 'rgba(255,255,255,0.12)',
            },
          ]}
          edges={['top', 'bottom']}
        >
          {/* Header */}
          <View style={styles.header}>
            <View style={{ flex: 1 }}>
              <Text style={[styles.eyebrow, { color: palette.secondary }]}>
                HERO PORTRAIT STUDIO
              </Text>
              <Text style={styles.title} numberOfLines={1}>
                {layoutLabel}
              </Text>
            </View>
            <Pressable onPress={onClose} style={styles.closeBtn} hitSlop={8}>
              <Ionicons name="close" size={20} color="#FFFFFF" />
            </Pressable>
          </View>

          <ScrollView
            style={{ flex: 1 }}
            contentContainerStyle={styles.scrollContent}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
          >
            {/* Live Animated Preview Card */}
            <LinearGradient
              colors={palette.cardGrad}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={[
                styles.previewCard,
                { borderColor: palette.borderGlow, shadowColor: palette.auraOuter },
              ]}
            >
              <HeroSceneLayers
                layoutMode={layoutMode}
                palette={palette}
                defaultAssets={defaultAssets}
                customHero={draft}
              />
              <View style={styles.previewHud}>
                <View style={[styles.livePill, { borderColor: palette.secondary }]}>
                  <View style={[styles.liveDot, { backgroundColor: palette.xpFill }]} />
                  <Text style={[styles.liveTxt, { color: palette.secondary }]}>
                    {draft ? 'LIVE CUSTOM' : 'MẶC ĐỊNH'}
                  </Text>
                </View>
                <Text style={styles.previewName} numberOfLines={1}>
                  {userName || 'Vault Hero'}
                </Text>
                <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 5 }}>
                  <Text style={[styles.previewLvLbl, { color: palette.secondary }]}>LV</Text>
                  <Text style={styles.previewLv} allowFontScaling={false}>
                    12
                  </Text>
                </View>
                <View style={styles.xpRow}>
                  {Array.from({ length: 10 }).map((_, i) => (
                    <View
                      key={i}
                      style={[
                        styles.xpSeg,
                        { backgroundColor: i < 7 ? palette.xpFill : 'rgba(255,255,255,0.16)' },
                      ]}
                    />
                  ))}
                </View>
                <Text style={[styles.previewTag, { color: palette.secondary }]} numberOfLines={1}>
                  {(draft?.tagline?.trim() || 'TỰ ĐỘNG TẠO HÀO QUANG').toUpperCase()}
                </Text>
              </View>
            </LinearGradient>

            {/* Photo Picker Buttons */}
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <Pressable
                onPress={() => pickPortrait(false)}
                style={[styles.pickBtnPrimary, { backgroundColor: palette.primary, borderColor: palette.secondary }]}
              >
                <Ionicons name="images" size={16} color={palette.onPrimary} />
                <Text style={[styles.pickBtnTxt, { color: palette.onPrimary }]}>
                  {draft ? 'Đổi ảnh chân dung' : 'Chọn ảnh từ máy'}
                </Text>
              </Pressable>
              <Pressable
                onPress={() => pickPortrait(true)}
                style={styles.pickBtnSec}
              >
                <Ionicons name="camera-outline" size={16} color="#FFFFFF" />
                <Text style={[styles.pickBtnTxt, { color: '#FFFFFF' }]}>Chụp</Text>
              </Pressable>
            </View>

            <View style={styles.tipBox}>
              <Ionicons name="sparkles-outline" size={14} color={palette.secondary} />
              <Text style={styles.tipTxt}>
                Mẹo iPhone: mở app Ảnh → nhấn giữ vào nhân vật → lưu PNG tách nền rồi chọn chế độ{' '}
                <Text style={{ fontFamily: SANS_BOLD, color: '#FFFFFF' }}>Tách nền</Text> để hào quang và vòng cổ ngữ chạy sau lưng!
              </Text>
            </View>

            {/* Customization Controls (unlocked once a custom photo is chosen) */}
            {draft ? (
              <View style={{ gap: 14 }}>
                {/* Framing Mode */}
                <View style={styles.section}>
                  <Text style={styles.sectionLbl}>Kiểu hòa trộn ảnh</Text>
                  <SlidingSegmented
                    options={HERO_BLEND_OPTIONS}
                    value={draft.blendMode}
                    onChange={(m: HeroBlendMode) =>
                      setDraft((prev) => (prev ? { ...prev, blendMode: m } : null))
                    }
                    trackBg="rgba(255,255,255,0.08)"
                    trackBorder="rgba(255,255,255,0.16)"
                    pillBg={palette.secondary}
                    activeColor={palette.onSecondary}
                    inactiveColor="rgba(255,255,255,0.72)"
                    fontFamily={SANS_BOLD}
                    fontSize={11.5}
                    height={38}
                    radius={12}
                  />
                </View>

                {/* Aura Palette */}
                <View style={styles.section}>
                  <Text style={styles.sectionLbl}>Tông hào quang tự động</Text>
                  <ScrollView
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    contentContainerStyle={{ gap: 7 }}
                  >
                    {HERO_AURA_OPTIONS.map((opt) => {
                      const active = draft.auraPreset === opt.id;
                      return (
                        <Pressable
                          key={opt.id}
                          onPress={() => handleSelectAura(opt.id)}
                          style={[
                            styles.chip,
                            active && {
                              backgroundColor: `${palette.primary}44`,
                              borderColor: palette.secondary,
                            },
                          ]}
                        >
                          <View style={[styles.chipDot, { backgroundColor: opt.dot }]} />
                          <Text style={[styles.chipTxt, active && { color: '#FFFFFF' }]}>
                            {opt.label}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </ScrollView>
                </View>

                {/* Motion Style */}
                <View style={styles.section}>
                  <Text style={styles.sectionLbl}>Hiệu ứng chuyển động</Text>
                  <ScrollView
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    contentContainerStyle={{ gap: 7 }}
                  >
                    {HERO_MOTION_OPTIONS.map((opt) => {
                      const active = draft.motionStyle === opt.id;
                      return (
                        <Pressable
                          key={opt.id}
                          onPress={() => {
                            Haptics.selectionAsync();
                            playSound('tap');
                            setDraft((prev) =>
                              prev
                                ? {
                                    ...prev,
                                    motionStyle: opt.id as HeroMotionStyle,
                                    showRuneRing: opt.id === 'runes' ? true : prev.showRuneRing,
                                  }
                                : null
                            );
                          }}
                          style={[
                            styles.chip,
                            active && {
                              backgroundColor: palette.secondary,
                              borderColor: palette.secondary,
                            },
                          ]}
                        >
                          <Text
                            style={[
                              styles.chipTxt,
                              active && { color: palette.onSecondary, fontFamily: SANS_BOLD },
                            ]}
                          >
                            {opt.label}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </ScrollView>
                </View>

                {/* Intensity */}
                <View style={styles.section}>
                  <Text style={styles.sectionLbl}>Cường độ hiệu ứng</Text>
                  <SlidingSegmented
                    options={HERO_INTENSITY_OPTIONS}
                    value={draft.intensity}
                    onChange={(next: HeroIntensity) =>
                      setDraft((prev) => (prev ? { ...prev, intensity: next } : null))
                    }
                    trackBg="rgba(255,255,255,0.08)"
                    trackBorder="rgba(255,255,255,0.16)"
                    pillBg={palette.primary}
                    activeColor={palette.onPrimary}
                    inactiveColor="rgba(255,255,255,0.72)"
                    fontFamily={SANS_BOLD}
                    fontSize={11.5}
                    height={36}
                    radius={12}
                  />
                </View>

                {/* Framing Scale & Focus Y */}
                <View style={{ flexDirection: 'row', gap: 10 }}>
                  <View style={[styles.section, { flex: 1.15 }]}>
                    <Text style={styles.sectionLbl}>Thu phóng</Text>
                    <View style={styles.miniRow}>
                      {SCALE_PRESETS.map((sp) => {
                        const active = Math.abs(draft.scale - sp.value) < 0.04;
                        return (
                          <Pressable
                            key={sp.key}
                            onPress={() => {
                              Haptics.selectionAsync();
                              setDraft((prev) => (prev ? { ...prev, scale: sp.value } : null));
                            }}
                            style={[
                              styles.miniChip,
                              active && {
                                backgroundColor: palette.secondary,
                                borderColor: palette.secondary,
                              },
                            ]}
                          >
                            <Text
                              style={[
                                styles.miniChipTxt,
                                active && { color: palette.onSecondary },
                              ]}
                            >
                              {sp.label}
                            </Text>
                          </Pressable>
                        );
                      })}
                    </View>
                  </View>

                  <View style={[styles.section, { flex: 0.85 }]}>
                    <Text style={styles.sectionLbl}>Vị trí dọc</Text>
                    <View style={styles.miniRow}>
                      {FOCUS_PRESETS.map((fp) => {
                        const active = Math.abs(draft.focusY - fp.value) < 4;
                        return (
                          <Pressable
                            key={fp.key}
                            onPress={() => {
                              Haptics.selectionAsync();
                              setDraft((prev) => (prev ? { ...prev, focusY: fp.value } : null));
                            }}
                            style={[
                              styles.miniChip,
                              active && {
                                backgroundColor: palette.secondary,
                                borderColor: palette.secondary,
                              },
                            ]}
                          >
                            <Text
                              style={[
                                styles.miniChipTxt,
                                active && { color: palette.onSecondary },
                              ]}
                            >
                              {fp.label}
                            </Text>
                          </Pressable>
                        );
                      })}
                    </View>
                  </View>
                </View>

                {/* Switches */}
                <View style={styles.toggleCard}>
                  <View style={styles.toggleRow}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.toggleTitle}>Vòng cổ ngữ xoay sau lưng</Text>
                      <Text style={styles.toggleSub}>Tạo hào quang kiểu Shadow Monarch</Text>
                    </View>
                    <Switch
                      value={draft.showRuneRing}
                      onValueChange={(v) =>
                        setDraft((prev) => (prev ? { ...prev, showRuneRing: v } : null))
                      }
                      trackColor={{ false: 'rgba(255,255,255,0.16)', true: palette.primary }}
                    />
                  </View>
                  <View style={styles.hairline} />
                  <View style={styles.toggleRow}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.toggleTitle}>Tia chớp sấm ngắt quãng</Text>
                      <Text style={styles.toggleSub}>Phù hợp tông mưa Gotham / Noir</Text>
                    </View>
                    <Switch
                      value={draft.showLightning}
                      onValueChange={(v) =>
                        setDraft((prev) => (prev ? { ...prev, showLightning: v } : null))
                      }
                      trackColor={{ false: 'rgba(255,255,255,0.16)', true: palette.primary }}
                    />
                  </View>
                  <View style={styles.hairline} />
                  <View style={styles.toggleRow}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.toggleTitle}>Áp dụng cả 3 slot (#8–#10)</Text>
                      <Text style={styles.toggleSub}>Tắt để mỗi layout giữ 1 nhân vật riêng</Text>
                    </View>
                    <Switch
                      value={applyToAll}
                      onValueChange={setApplyToAll}
                      trackColor={{ false: 'rgba(255,255,255,0.16)', true: palette.secondary }}
                    />
                  </View>
                </View>

                {/* Custom Tagline */}
                <View style={styles.section}>
                  <Text style={styles.sectionLbl}>Dòng mô tả riêng (tuỳ chọn)</Text>
                  <TextInput
                    value={draft.tagline ?? ''}
                    onChangeText={(v) =>
                      setDraft((prev) => (prev ? { ...prev, tagline: v } : null))
                    }
                    placeholder="VD: MAIN CHARACTER ARC · 2026"
                    placeholderTextColor="rgba(255,255,255,0.38)"
                    maxLength={42}
                    style={styles.input}
                  />
                </View>

                {/* Reset Button */}
                <Pressable onPress={handleResetDefault} style={styles.resetBtn}>
                  <Ionicons name="refresh-outline" size={15} color="#FCA5A5" />
                  <Text style={styles.resetTxt}>Dùng lại nhân vật mặc định ({layoutLabel})</Text>
                </Pressable>
              </View>
            ) : (
              <View style={styles.emptyGuide}>
                <Ionicons name="person-add-outline" size={26} color={palette.secondary} />
                <Text style={styles.emptyTitle}>Thêm ảnh bất kỳ để tự tạo hiệu ứng</Text>
                <Text style={styles.emptySub}>
                  Vault tự động phủ hào quang, hòa nền thông minh, tàn lửa/mưa rơi và vòng cổ ngữ 60fps ngay khi bạn chọn ảnh — hoàn toàn offline trên máy.
                </Text>
              </View>
            )}
          </ScrollView>

          {/* Footer Save Bar */}
          <View style={styles.footer}>
            <Pressable onPress={onClose} style={styles.cancelBtn}>
              <Text style={styles.cancelTxt}>Hủy</Text>
            </Pressable>
            <Pressable
              onPress={handleSave}
              style={[
                styles.saveBtn,
                { backgroundColor: palette.primary, borderColor: palette.secondary },
              ]}
            >
              <Ionicons name="checkmark-circle" size={17} color={palette.onPrimary} />
              <Text style={[styles.saveTxt, { color: palette.onPrimary }]}>
                {draft ? 'Lưu hiệu ứng Hero' : 'Giữ bản mặc định'}
              </Text>
            </Pressable>
          </View>
        </SafeAreaView>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#090A12' },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255,255,255,0.1)',
    gap: 12,
  },
  eyebrow: { fontFamily: MONO, fontSize: 9.5, letterSpacing: 1.2 },
  title: { fontFamily: DISPLAY, fontSize: 20, color: '#FFFFFF', marginTop: 1 },
  closeBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: 'rgba(255,255,255,0.1)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.18)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  scrollContent: { padding: 16, gap: 14, paddingBottom: 32 },

  previewCard: {
    minHeight: 212,
    borderRadius: 22,
    borderWidth: 1.5,
    overflow: 'hidden',
    position: 'relative',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.45,
    shadowRadius: 20,
    elevation: 10,
  },
  previewHud: {
    padding: 16,
    width: '60%',
    gap: 6,
    zIndex: 5,
  },
  livePill: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    borderWidth: 1,
    borderRadius: 999,
    backgroundColor: 'rgba(0,0,0,0.58)',
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  liveDot: { width: 6, height: 6, borderRadius: 3 },
  liveTxt: { fontFamily: MONO, fontSize: 8.5, letterSpacing: 0.8 },
  previewName: { fontFamily: DISPLAY, fontSize: 16, color: '#FFFFFF', marginTop: 4 },
  previewLvLbl: { fontFamily: MONO, fontSize: 12, marginBottom: 7 },
  previewLv: { fontFamily: DISPLAY_BLACK, fontSize: 48, lineHeight: 52, color: '#FFFFFF' },
  xpRow: { flexDirection: 'row', gap: 3 },
  xpSeg: { flex: 1, height: 6, borderRadius: 2 },
  previewTag: { fontFamily: MONO, fontSize: 8.5, letterSpacing: 0.7, marginTop: 6 },

  pickBtnPrimary: {
    flex: 1,
    height: 44,
    borderRadius: 14,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
  },
  pickBtnSec: {
    paddingHorizontal: 16,
    height: 44,
    borderRadius: 14,
    backgroundColor: 'rgba(255,255,255,0.1)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.2)',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  pickBtnTxt: { fontFamily: SANS_BOLD, fontSize: 13 },

  tipBox: {
    flexDirection: 'row',
    gap: 8,
    alignItems: 'flex-start',
    padding: 11,
    borderRadius: 14,
    backgroundColor: 'rgba(255,255,255,0.06)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.12)',
  },
  tipTxt: { flex: 1, fontFamily: SANS, fontSize: 11.5, lineHeight: 16.5, color: 'rgba(255,255,255,0.72)' },

  section: { gap: 7 },
  sectionLbl: { fontFamily: MONO, fontSize: 10, color: 'rgba(255,255,255,0.68)', letterSpacing: 0.8 },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderRadius: 999,
    backgroundColor: 'rgba(255,255,255,0.08)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.16)',
  },
  chipDot: { width: 8, height: 8, borderRadius: 4 },
  chipTxt: { fontFamily: SANS, fontSize: 12, color: 'rgba(255,255,255,0.85)' },

  miniRow: { flexDirection: 'row', gap: 5 },
  miniChip: {
    flex: 1,
    height: 36,
    borderRadius: 10,
    backgroundColor: 'rgba(255,255,255,0.08)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.16)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  miniChipTxt: { fontFamily: MONO, fontSize: 9.5, color: 'rgba(255,255,255,0.82)' },

  toggleCard: {
    borderRadius: 16,
    backgroundColor: 'rgba(255,255,255,0.06)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.14)',
    paddingHorizontal: 14,
  },
  toggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 11,
  },
  toggleTitle: { fontFamily: SANS_BOLD, fontSize: 13, color: '#FFFFFF' },
  toggleSub: { fontFamily: SANS, fontSize: 11, color: 'rgba(255,255,255,0.6)', marginTop: 1 },
  hairline: { height: 1, backgroundColor: 'rgba(255,255,255,0.1)' },

  input: {
    height: 44,
    borderRadius: 12,
    backgroundColor: 'rgba(255,255,255,0.08)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.18)',
    paddingHorizontal: 12,
    fontFamily: SANS,
    fontSize: 13,
    color: '#FFFFFF',
  },

  resetBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    height: 42,
    borderRadius: 12,
    backgroundColor: 'rgba(239,68,68,0.12)',
    borderWidth: 1,
    borderColor: 'rgba(239,68,68,0.34)',
  },
  resetTxt: { fontFamily: SANS_BOLD, fontSize: 12, color: '#FCA5A5' },

  emptyGuide: {
    alignItems: 'center',
    gap: 8,
    paddingVertical: 26,
    paddingHorizontal: 18,
    borderRadius: 18,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: 'rgba(255,255,255,0.2)',
    backgroundColor: 'rgba(255,255,255,0.04)',
  },
  emptyTitle: { fontFamily: DISPLAY, fontSize: 15, color: '#FFFFFF', textAlign: 'center' },
  emptySub: {
    fontFamily: SANS,
    fontSize: 12,
    lineHeight: 17.5,
    color: 'rgba(255,255,255,0.68)',
    textAlign: 'center',
  },

  footer: {
    flexDirection: 'row',
    gap: 10,
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderTopWidth: 1,
    borderTopColor: 'rgba(255,255,255,0.1)',
    backgroundColor: '#090A12',
  },
  cancelBtn: {
    paddingHorizontal: 20,
    height: 46,
    borderRadius: 14,
    backgroundColor: 'rgba(255,255,255,0.08)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.18)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  cancelTxt: { fontFamily: SANS_BOLD, fontSize: 13, color: '#FFFFFF' },
  saveBtn: {
    flex: 1,
    height: 46,
    borderRadius: 14,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
  },
  saveTxt: { fontFamily: SANS_BOLD, fontSize: 13.5 },
});
