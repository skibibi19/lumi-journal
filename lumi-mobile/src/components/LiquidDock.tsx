import React from 'react';
import {
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import * as Haptics from 'expo-haptics';
import { Ionicons } from '@expo/vector-icons';
import type { ActiveTab, EntryType, LayoutMode } from '../types';
import { DISPLAY, MONO, SANS_BOLD } from '../theme';
import { GlassCard } from './LiquidGlass';

interface LiquidDockProps {
  layoutMode: LayoutMode;
  activeTab: ActiveTab;
  onSwitchTab: (tab: ActiveTab) => void;
  onOpenCapture: (type: EntryType) => void;
  position?: 'bottom' | 'top';
}

/**
 * 7 Distinct Liquid Glass Navigation Bars matching the finalized #1 -> #7 showcase.
 * - `receipt` renders at `position="top"` (smoked-glass stamp bar).
 * - All others float gracefully at `position="bottom"`.
 */
export const LiquidDock: React.FC<LiquidDockProps> = ({
  layoutMode,
  activeTab,
  onSwitchTab,
  onOpenCapture,
  position = 'bottom',
}) => {
  const triggerCapture = (type: EntryType = 'meal') => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    onOpenCapture(type);
  };

  if (layoutMode === 'receipt') {
    if (position !== 'top') return null;
    const tabs: Array<{ id: ActiveTab; label: string }> = [
      { id: 'today', label: 'BILL' },
      { id: 'moments', label: 'ẢNH' },
      { id: 'diary', label: 'GYM' },
      { id: 'ai', label: 'AI' },
    ];
    return (
      <View style={styles.receiptTopWrap}>
        <GlassCard variant="pill-dark" radius={999} contentStyle={styles.receiptBar}>
          {tabs.map((t) => {
            const active = activeTab === t.id;
            return (
              <Pressable
                key={t.id}
                onPress={() => onSwitchTab(t.id)}
                style={[styles.rcTab, active && styles.rcTabActive]}
              >
                <Text style={[styles.rcTabTxt, active && { color: '#141816' }]}>
                  {t.label}
                </Text>
              </Pressable>
            );
          })}
          <Pressable onPress={() => triggerCapture('meal')} style={styles.rcPlus}>
            <Ionicons name="add" size={18} color="#0C1F12" />
          </Pressable>
        </GlassCard>
      </View>
    );
  }

  if (position === 'top') return null;

  const bottomOffset = Platform.OS === 'ios' ? 20 : 12;

  // #2 Kinfolk Ledger — Frosted light pill with crisp underline indicator
  if (layoutMode === 'kinfolk') {
    return (
      <View style={[styles.floatWrap, { bottom: bottomOffset }]}>
        <GlassCard variant="pill-light" radius={999} contentStyle={styles.kinfolkBar}>
          <Pressable onPress={() => onSwitchTab('today')} style={styles.kfItem}>
            <Text style={[styles.kfTxt, activeTab === 'today' && styles.kfActive]}>Hôm nay</Text>
            {activeTab === 'today' && <View style={styles.kfLine} />}
          </Pressable>
          <Pressable onPress={() => onSwitchTab('moments')} style={styles.kfItem}>
            <Text style={[styles.kfTxt, activeTab === 'moments' && styles.kfActive]}>Ảnh</Text>
            {activeTab === 'moments' && <View style={styles.kfLine} />}
          </Pressable>
          <Pressable onPress={() => triggerCapture('meal')} style={styles.kfPlus}>
            <Ionicons name="add" size={18} color="#FAF9F6" />
          </Pressable>
          <Pressable onPress={() => onSwitchTab('diary')} style={styles.kfItem}>
            <Text style={[styles.kfTxt, activeTab === 'diary' && styles.kfActive]}>Nhật ký</Text>
            {activeTab === 'diary' && <View style={styles.kfLine} />}
          </Pressable>
          <Pressable onPress={() => onSwitchTab('ai')} style={styles.kfItem}>
            <Text style={[styles.kfTxt, activeTab === 'ai' && styles.kfActive]}>AI</Text>
            {activeTab === 'ai' && <View style={styles.kfLine} />}
          </Pressable>
        </GlassCard>
      </View>
    );
  }

  // #3 Apple Glass — Signature iOS 26 Liquid Glass Pill Nav
  if (layoutMode === 'apple') {
    return (
      <View style={[styles.floatWrap, { bottom: bottomOffset }]}>
        <GlassCard variant="pill-light" radius={999} contentStyle={styles.appleBar}>
          <Pressable
            onPress={() => onSwitchTab('today')}
            style={[styles.apTab, activeTab === 'today' && styles.apTabActive]}
          >
            <Text style={[styles.apTxt, activeTab === 'today' && styles.apTxtActive]}>Ngày</Text>
          </Pressable>
          <Pressable
            onPress={() => onSwitchTab('moments')}
            style={[styles.apTab, activeTab === 'moments' && styles.apTabActive]}
          >
            <Text style={[styles.apTxt, activeTab === 'moments' && styles.apTxtActive]}>Ảnh</Text>
          </Pressable>
          <Pressable onPress={() => triggerCapture('meal')}>
            <LinearGradient colors={['#389BFF', '#007AFF']} style={styles.apPlus}>
              <Ionicons name="add" size={24} color="#FFFFFF" />
            </LinearGradient>
          </Pressable>
          <Pressable
            onPress={() => onSwitchTab('diary')}
            style={[styles.apTab, activeTab === 'diary' && styles.apTabActive]}
          >
            <Text style={[styles.apTxt, activeTab === 'diary' && styles.apTxtActive]}>Sổ</Text>
          </Pressable>
          <Pressable
            onPress={() => onSwitchTab('ai')}
            style={[styles.apTab, activeTab === 'ai' && styles.apTabActive]}
          >
            <Text style={[styles.apTxt, activeTab === 'ai' && styles.apTxtActive]}>AI</Text>
          </Pressable>
        </GlassCard>
      </View>
    );
  }

  // #4 Metro Block — Bold Word Nav inside Floating Smoked Glass
  if (layoutMode === 'metro') {
    const items: Array<{ id: ActiveTab; label: string }> = [
      { id: 'today', label: 'Hôm nay' },
      { id: 'moments', label: 'Ảnh' },
      { id: 'diary', label: 'Sổ' },
      { id: 'ai', label: 'AI' },
    ];
    return (
      <View style={[styles.floatWrap, { bottom: bottomOffset }]}>
        <GlassCard variant="pill-dark" radius={999} contentStyle={styles.metroBar}>
          {items.map((it) => {
            const active = activeTab === it.id;
            return (
              <Pressable key={it.id} onPress={() => onSwitchTab(it.id)} style={{ paddingVertical: 6 }}>
                <Text style={[styles.metroTxt, active && { color: '#FFFFFF' }]}>
                  {it.label}
                </Text>
              </Pressable>
            );
          })}
          <Pressable onPress={() => triggerCapture('meal')} style={styles.metroPlus}>
            <Ionicons name="add" size={20} color="#003CC7" />
          </Pressable>
        </GlassCard>
      </View>
    );
  }

  // #5 35mm Darkroom — Floating Leica Smoked Glass Shutter Rail
  if (layoutMode === 'darkroom') {
    return (
      <View style={[styles.floatWrap, { bottom: bottomOffset }]}>
        <GlassCard variant="pill-dark" radius={999} contentStyle={styles.darkroomBar}>
          <Pressable onPress={() => onSwitchTab('today')} style={styles.drItem}>
            <Text style={[styles.drTxt, activeTab === 'today' && { color: '#FFFFFF' }]}>Phim</Text>
          </Pressable>
          <Pressable onPress={() => onSwitchTab('diary')} style={styles.drItem}>
            <Text style={[styles.drTxt, activeTab === 'diary' && { color: '#FFFFFF' }]}>Sổ</Text>
          </Pressable>
          <Pressable onPress={() => triggerCapture('moment')} style={styles.shutterOuter}>
            <LinearGradient colors={['#FF6673', '#DC2638']} style={styles.shutterInner} />
          </Pressable>
          <Pressable onPress={() => onSwitchTab('progress')} style={styles.drItem}>
            <Text style={[styles.drTxt, activeTab === 'progress' && { color: '#FFFFFF' }]}>Stat</Text>
          </Pressable>
          <Pressable onPress={() => onSwitchTab('ai')} style={styles.drItem}>
            <Text style={[styles.drTxt, activeTab === 'ai' && { color: '#FFFFFF' }]}>AI</Text>
          </Pressable>
        </GlassCard>
      </View>
    );
  }

  // #6 Transit Timeline — Soft glass route pill nav
  if (layoutMode === 'transit') {
    return (
      <View style={[styles.floatWrap, { bottom: bottomOffset }]}>
        <GlassCard variant="pill-light" radius={999} contentStyle={styles.transitBar}>
          <Pressable
            onPress={() => onSwitchTab('today')}
            style={[styles.trPill, activeTab === 'today' && styles.trPillActive]}
          >
            <Text style={[styles.trTxt, activeTab === 'today' && { color: '#FFFFFF' }]}>Tuyến</Text>
          </Pressable>
          <Pressable
            onPress={() => onSwitchTab('moments')}
            style={[styles.trPill, activeTab === 'moments' && styles.trPillActive]}
          >
            <Text style={[styles.trTxt, activeTab === 'moments' && { color: '#FFFFFF' }]}>Ảnh</Text>
          </Pressable>
          <Pressable onPress={() => triggerCapture('meal')}>
            <LinearGradient colors={['#FF743B', '#F04A00']} style={styles.trPlus}>
              <Ionicons name="add" size={21} color="#FFFFFF" />
            </LinearGradient>
          </Pressable>
          <Pressable
            onPress={() => onSwitchTab('diary')}
            style={[styles.trPill, activeTab === 'diary' && styles.trPillActive]}
          >
            <Text style={[styles.trTxt, activeTab === 'diary' && { color: '#FFFFFF' }]}>Tạ</Text>
          </Pressable>
          <Pressable
            onPress={() => onSwitchTab('ai')}
            style={[styles.trPill, activeTab === 'ai' && styles.trPillActive]}
          >
            <Text style={[styles.trTxt, activeTab === 'ai' && { color: '#FFFFFF' }]}>AI</Text>
          </Pressable>
        </GlassCard>
      </View>
    );
  }

  // #1 Field Instrument — Floating smoked-glass key dock
  return (
    <View style={[styles.floatWrap, { bottom: bottomOffset }]}>
      <GlassCard variant="pill-dark" radius={28} contentStyle={styles.fieldBar}>
        <Pressable
          onPress={() => onSwitchTab('today')}
          style={[styles.fiTab, activeTab === 'today' && styles.fiTabActive]}
        >
          <Text style={[styles.fiTxt, activeTab === 'today' && { color: '#111111' }]}>LOG</Text>
        </Pressable>
        <Pressable
          onPress={() => onSwitchTab('moments')}
          style={[styles.fiTab, activeTab === 'moments' && styles.fiTabActive]}
        >
          <Text style={[styles.fiTxt, activeTab === 'moments' && { color: '#111111' }]}>CAM</Text>
        </Pressable>
        <Pressable onPress={() => triggerCapture('meal')}>
          <LinearGradient colors={['#FF6E33', '#FF4D00']} style={styles.fiPlus}>
            <Ionicons name="add" size={24} color="#111111" />
          </LinearGradient>
        </Pressable>
        <Pressable
          onPress={() => onSwitchTab('diary')}
          style={[styles.fiTab, activeTab === 'diary' && styles.fiTabActive]}
        >
          <Text style={[styles.fiTxt, activeTab === 'diary' && { color: '#111111' }]}>JRN</Text>
        </Pressable>
        <Pressable
          onPress={() => onSwitchTab('ai')}
          style={[styles.fiTab, activeTab === 'ai' && styles.fiTabAi]}
        >
          <Text style={[styles.fiTxt, activeTab === 'ai' && { color: '#FFFFFF' }]}>AI</Text>
        </Pressable>
      </GlassCard>
    </View>
  );
};

const styles = StyleSheet.create({
  floatWrap: {
    position: 'absolute',
    left: 14,
    right: 14,
    zIndex: 35,
  },
  receiptTopWrap: {
    paddingHorizontal: 14,
    paddingTop: 6,
    paddingBottom: 6,
    zIndex: 25,
  },
  receiptBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 10,
    paddingVertical: 7,
  },
  rcTab: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
  },
  rcTabActive: {
    backgroundColor: '#FFFFFF',
  },
  rcTabTxt: {
    fontFamily: MONO,
    fontSize: 10.5,
    color: 'rgba(255,255,255,0.68)',
    letterSpacing: 0.6,
  },
  rcPlus: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: '#4ADE80',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#4ADE80',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.55,
    shadowRadius: 8,
  },

  fieldBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    padding: 7,
  },
  fiTab: {
    flex: 1,
    paddingVertical: 11,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  fiTabActive: {
    backgroundColor: '#D4FF00',
    shadowColor: '#D4FF00',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.45,
    shadowRadius: 10,
  },
  fiTabAi: {
    backgroundColor: '#2E6BFF',
  },
  fiTxt: {
    fontFamily: MONO,
    fontSize: 10.5,
    color: '#D8D8D2',
    letterSpacing: 0.7,
  },
  fiPlus: {
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#FF4D00',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.45,
    shadowRadius: 10,
  },

  kinfolkBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 18,
    paddingVertical: 10,
  },
  kfItem: { alignItems: 'center', gap: 3, minWidth: 46 },
  kfTxt: { fontFamily: SANS_BOLD, fontSize: 12, color: '#8E887E' },
  kfActive: { color: '#1D1B18' },
  kfLine: { width: 22, height: 2, backgroundColor: '#1D1B18', borderRadius: 1 },
  kfPlus: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: '#1D1B18',
    alignItems: 'center',
    justifyContent: 'center',
  },

  appleBar: {
    height: 58,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
    paddingHorizontal: 8,
  },
  apTab: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: 999 },
  apTabActive: {
    backgroundColor: 'rgba(255,255,255,0.92)',
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 6,
  },
  apTxt: { fontFamily: SANS_BOLD, fontSize: 12, color: '#6C7280' },
  apTxtActive: { color: '#007AFF' },
  apPlus: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#007AFF',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.35,
    shadowRadius: 10,
  },

  metroBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 18,
    paddingVertical: 10,
  },
  metroTxt: {
    fontFamily: DISPLAY,
    fontSize: 15,
    color: 'rgba(255,255,255,0.45)',
  },
  metroPlus: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },

  darkroomBar: {
    height: 62,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 22,
  },
  drItem: { minWidth: 36, alignItems: 'center', paddingVertical: 6 },
  drTxt: { fontFamily: SANS_BOLD, fontSize: 12, color: 'rgba(255,255,255,0.52)' },
  shutterOuter: {
    width: 50,
    height: 50,
    borderRadius: 25,
    borderWidth: 2,
    borderColor: 'rgba(255,255,255,0.9)',
    padding: 3,
    shadowColor: '#E63946',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.55,
    shadowRadius: 12,
  },
  shutterInner: { flex: 1, borderRadius: 999 },

  transitBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 10,
    paddingVertical: 7,
  },
  trPill: { paddingHorizontal: 13, paddingVertical: 8, borderRadius: 999 },
  trPillActive: { backgroundColor: '#14171A' },
  trTxt: { fontFamily: SANS_BOLD, fontSize: 12, color: '#5E6770' },
  trPlus: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
