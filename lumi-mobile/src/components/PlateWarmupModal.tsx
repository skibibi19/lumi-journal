import React, { useEffect, useState } from 'react';
import {
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import * as Haptics from 'expo-haptics';
import { Ionicons } from '@expo/vector-icons';
import {
  PLATE_VISUAL,
  calcPlatesPerSide,
  generateWarmupSets,
  type WarmupSetSpec,
} from '../lib/gymHelpers';
import { useLayout } from '../lib/layoutContext';
import { playSound } from '../lib/soundEngine';
import { DISPLAY, MONO, SANS, SANS_BOLD } from '../theme';

interface PlateWarmupModalProps {
  visible: boolean;
  exerciseName: string;
  initialWeightKg: number;
  onClose: () => void;
  onApplyWeight: (weightKg: number) => void;
  onInsertWarmups: (warmups: WarmupSetSpec[]) => void;
}

export const PlateWarmupModal: React.FC<PlateWarmupModalProps> = ({
  visible,
  exerciseName,
  initialWeightKg,
  onClose,
  onApplyWeight,
  onInsertWarmups,
}) => {
  const lp = useLayout();
  const [weight, setWeight] = useState(initialWeightKg > 0 ? initialWeightKg : 60);
  const [barKg, setBarKg] = useState<20 | 15>(20);

  useEffect(() => {
    if (visible) {
      setWeight(initialWeightKg > 0 ? initialWeightKg : 60);
    }
  }, [visible, initialWeightKg]);

  const loadout = calcPlatesPerSide(weight, barKg);
  const warmups = generateWarmupSets(weight, barKg);

  const bump = (delta: number) => {
    Haptics.selectionAsync();
    playSound('tap');
    setWeight((prev) => Math.max(barKg, Number((prev + delta).toFixed(2))));
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onClose}
    >
      <Pressable style={styles.backdrop} onPress={onClose}>
        <Pressable
          onPress={(e) => e.stopPropagation()}
          style={[
            styles.sheet,
            {
              backgroundColor: '#0E1017',
              borderColor: 'rgba(255,255,255,0.18)',
            },
            Platform.OS === 'web' && { maxWidth: 406 },
          ]}
        >
          <View style={styles.rowBetween}>
            <View style={{ flex: 1 }}>
              <Text style={[styles.eyebrow, { color: lp.accent2 }]}>
                PLATE CALCULATOR & KHỞI ĐỘNG
              </Text>
              <Text style={styles.title} numberOfLines={1}>
                {exerciseName || 'Tính đĩa tạ'}
              </Text>
            </View>
            <Pressable
              onPress={() => {
                Haptics.selectionAsync();
                setBarKg((b) => (b === 20 ? 15 : 20));
              }}
              style={styles.barToggle}
            >
              <Text style={styles.barToggleTxt}>Đòn {barKg}kg</Text>
            </Pressable>
            <Pressable onPress={onClose} hitSlop={8} style={styles.closeBtn}>
              <Ionicons name="close" size={18} color="#FFFFFF" />
            </Pressable>
          </View>

          {/* Weight Display + Stepper */}
          <View style={styles.weightRow}>
            <Pressable onPress={() => bump(-5)} style={styles.stepBtn}>
              <Text style={styles.stepTxt}>-5</Text>
            </Pressable>
            <Pressable onPress={() => bump(-2.5)} style={styles.stepBtn}>
              <Text style={styles.stepTxt}>-2.5</Text>
            </Pressable>
            <View style={{ flex: 1, alignItems: 'center' }}>
              <Text style={styles.bigKg}>{weight} kg</Text>
              <Text style={styles.subKg}>
                {loadout.isBarOnly
                  ? `Chỉ thanh đòn ${barKg}kg`
                  : `${loadout.perSideKg} kg / mỗi bên`}
              </Text>
            </View>
            <Pressable onPress={() => bump(2.5)} style={styles.stepBtn}>
              <Text style={styles.stepTxt}>+2.5</Text>
            </Pressable>
            <Pressable onPress={() => bump(5)} style={styles.stepBtn}>
              <Text style={styles.stepTxt}>+5</Text>
            </Pressable>
          </View>

          {/* Visual Barbell Sleeve Diagram */}
          <View style={styles.barDiagram}>
            <View style={styles.barShaft}>
              <Text style={styles.shaftTxt}>{barKg}KG</Text>
            </View>
            <View style={styles.barCollar} />
            {loadout.platesPerSide.length === 0 ? (
              <Text style={styles.noPlateTxt}>Chưa lắp đĩa tạ</Text>
            ) : (
              <View style={styles.plateStack}>
                {loadout.platesPerSide.map((p, idx) => {
                  const vis = PLATE_VISUAL[p] ?? {
                    color: '#64748B',
                    textColor: '#FFFFFF',
                    height: 36,
                  };
                  return (
                    <View
                      key={`${p}-${idx}`}
                      style={[
                        styles.plateRect,
                        {
                          height: vis.height,
                          backgroundColor: vis.color,
                        },
                      ]}
                    >
                      <Text style={[styles.plateTxt, { color: vis.textColor }]}>
                        {p}
                      </Text>
                    </View>
                  );
                })}
              </View>
            )}
            <View style={styles.sleeveTip} />
          </View>

          {loadout.platesPerSide.length > 0 && (
            <Text style={styles.summaryTxt}>
              Mỗi bên đòn: {loadout.platesPerSide.map((p) => `${p}kg`).join(' + ')}
              {loadout.remainderPerSideKg > 0
                ? ` (lẻ ${loadout.remainderPerSideKg}kg/bên)`
                : ''}
            </Text>
          )}

          {/* Auto Warm-up Ramp Section */}
          {warmups.length > 0 && (
            <View style={styles.warmupBox}>
              <View style={styles.rowBetween}>
                <Text style={styles.warmupLbl}>
                  THÁP KHỞI ĐỘNG CHUẨN ({warmups.length} HIỆP)
                </Text>
                <Text style={styles.warmupSub}>Chống mỏi thần kinh</Text>
              </View>
              <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap' }}>
                {warmups.map((w, idx) => (
                  <View key={idx} style={styles.warmupChip}>
                    <Text style={styles.warmupPct}>{w.pctLabel}</Text>
                    <Text style={styles.warmupVal}>
                      {w.weightKg}kg × {w.reps}
                    </Text>
                  </View>
                ))}
              </View>
              <Pressable
                onPress={() => {
                  Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
                  playSound('success');
                  onInsertWarmups(warmups);
                  onClose();
                }}
                style={[styles.warmupBtn, { borderColor: lp.accent2 }]}
              >
                <Ionicons name="flame-outline" size={15} color="#D4FF00" />
                <Text style={styles.warmupBtnTxt}>
                  + Chèn {warmups.length} hiệp khởi động lên đầu bài
                </Text>
              </Pressable>
            </View>
          )}

          <Pressable
            onPress={() => {
              Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
              playSound('tap');
              onApplyWeight(weight);
              onClose();
            }}
            style={[styles.applyBtn, { backgroundColor: lp.accent }]}
          >
            <Ionicons name="checkmark" size={17} color={lp.onAccent} />
            <Text style={[styles.applyTxt, { color: lp.onAccent }]}>
              Áp dụng {weight}kg cho các hiệp chính
            </Text>
          </Pressable>
        </Pressable>
      </Pressable>
    </Modal>
  );
};

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.68)',
    alignItems: 'center',
    justifyContent: 'flex-end',
    padding: 14,
  },
  sheet: {
    width: '100%',
    borderRadius: 24,
    borderWidth: 1,
    padding: 16,
    gap: 13,
  },
  rowBetween: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  eyebrow: { fontFamily: MONO, fontSize: 9.5, letterSpacing: 0.9 },
  title: { fontFamily: DISPLAY, fontSize: 18, color: '#FFFFFF', marginTop: 1 },
  barToggle: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: 'rgba(255,255,255,0.1)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.2)',
  },
  barToggleTxt: { fontFamily: MONO, fontSize: 10, color: '#FFFFFF' },
  closeBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: 'rgba(255,255,255,0.1)',
    alignItems: 'center',
    justifyContent: 'center',
  },

  weightRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  stepBtn: {
    paddingHorizontal: 11,
    paddingVertical: 9,
    borderRadius: 12,
    backgroundColor: 'rgba(255,255,255,0.1)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.16)',
  },
  stepTxt: { fontFamily: MONO, fontSize: 11, color: '#FFFFFF' },
  bigKg: { fontFamily: DISPLAY, fontSize: 28, color: '#FFFFFF', fontVariant: ['tabular-nums'] },
  subKg: { fontFamily: MONO, fontSize: 10, color: 'rgba(255,255,255,0.65)' },

  barDiagram: {
    height: 82,
    borderRadius: 16,
    backgroundColor: 'rgba(255,255,255,0.05)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.1)',
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
  },
  barShaft: {
    width: 48,
    height: 12,
    backgroundColor: '#94A3B8',
    borderTopLeftRadius: 4,
    borderBottomLeftRadius: 4,
    alignItems: 'center',
    justifyContent: 'center',
  },
  shaftTxt: { fontFamily: MONO, fontSize: 7.5, color: '#0F172A' },
  barCollar: {
    width: 8,
    height: 26,
    backgroundColor: '#CBD5E1',
    borderRadius: 2,
    marginRight: 3,
  },
  plateStack: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
  },
  plateRect: {
    minWidth: 22,
    paddingHorizontal: 4,
    borderRadius: 4,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: 'rgba(0,0,0,0.35)',
  },
  plateTxt: { fontFamily: MONO, fontSize: 8.5 },
  noPlateTxt: { fontFamily: MONO, fontSize: 10.5, color: 'rgba(255,255,255,0.5)', marginHorizontal: 10 },
  sleeveTip: {
    flex: 1,
    maxWidth: 44,
    height: 16,
    backgroundColor: '#64748B',
    borderTopRightRadius: 4,
    borderBottomRightRadius: 4,
    marginLeft: 3,
  },
  summaryTxt: {
    fontFamily: SANS,
    fontSize: 12,
    color: 'rgba(255,255,255,0.76)',
    textAlign: 'center',
  },

  warmupBox: {
    borderRadius: 16,
    backgroundColor: 'rgba(255,255,255,0.06)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.12)',
    padding: 12,
    gap: 9,
  },
  warmupLbl: { fontFamily: MONO, fontSize: 9.5, color: '#D4FF00', letterSpacing: 0.6 },
  warmupSub: { fontFamily: SANS, fontSize: 10.5, color: 'rgba(255,255,255,0.55)' },
  warmupChip: {
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: 10,
    backgroundColor: 'rgba(255,255,255,0.09)',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  warmupPct: { fontFamily: MONO, fontSize: 9, color: 'rgba(255,255,255,0.55)' },
  warmupVal: { fontFamily: MONO, fontSize: 10.5, color: '#FFFFFF' },
  warmupBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 9,
    borderRadius: 12,
    borderWidth: 1,
    backgroundColor: 'rgba(212,255,0,0.1)',
  },
  warmupBtnTxt: { fontFamily: SANS_BOLD, fontSize: 12, color: '#D4FF00' },

  applyBtn: {
    height: 45,
    borderRadius: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  applyTxt: { fontFamily: SANS_BOLD, fontSize: 13.5 },
});
