import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Animated,
  PanResponder,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
  type LayoutChangeEvent,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import * as Haptics from 'expo-haptics';
import { Ionicons } from '@expo/vector-icons';
import type { ActiveTab, EntryType, LayoutMode } from '../types';
import { DISPLAY, MONO, SANS_BOLD } from '../theme';
import { playSound } from '../lib/soundEngine';
import { GlassCard } from './LiquidGlass';

interface LiquidDockProps {
  layoutMode: LayoutMode;
  activeTab: ActiveTab;
  onSwitchTab: (tab: ActiveTab) => void;
  onOpenCapture: (type: EntryType) => void;
  onOpenOmni?: () => void;
  position?: 'bottom' | 'top';
}

interface TabDef {
  id: ActiveTab;
  label: string;
}

interface SlotRect {
  x: number;
  w: number;
}

interface SlidingDockRailProps {
  tabs: TabDef[];
  activeTab: ActiveTab;
  onSwitchTab: (tab: ActiveTab) => void;
  centerButton?: React.ReactNode;
  centerAfterIndex?: number; // insert centerButton after this tab index (e.g. 1 => 2 left, +, 2 right)
  variant:
    | 'field'
    | 'kinfolk'
    | 'apple'
    | 'metro'
    | 'darkroom'
    | 'transit'
    | 'receipt'
    | 'jujutsu'
    | 'clover'
    | 'slayer';
  containerStyle?: object;
}

/**
 * Shared iOS 26 Liquid Glass Scrubbing Lens Dock.
 * - Tap any tab: capsule glides elastically with slight velocity squash-and-stretch.
 * - Hold & drag horizontally across the dock: lens lifts, follows your finger 1:1
 *   across tabs (smoothly jumping the center shutter), ticks haptics + active layout's
 *   custom sound pack at each boundary, and snaps magnetically on release!
 */
const SlidingDockRail: React.FC<SlidingDockRailProps> = ({
  tabs,
  activeTab,
  onSwitchTab,
  centerButton,
  centerAfterIndex,
  variant,
  containerStyle,
}) => {
  const [rects, setRects] = useState<Partial<Record<ActiveTab, SlotRect>>>({});
  const rectsRef = useRef<Partial<Record<ActiveTab, SlotRect>>>({});
  rectsRef.current = rects;

  const tabsRef = useRef(tabs);
  tabsRef.current = tabs;
  const activeTabRef = useRef(activeTab);
  activeTabRef.current = activeTab;
  const onSwitchRef = useRef(onSwitchTab);
  onSwitchRef.current = onSwitchTab;

  const activeIdx = tabs.findIndex((t) => t.id === activeTab);
  const pillX = useRef(new Animated.Value(0)).current;
  const pillW = useRef(new Animated.Value(60)).current;
  const stretchX = useRef(new Animated.Value(1)).current;
  const liftY = useRef(new Animated.Value(1)).current;
  const hasInitRef = useRef(false);
  const lastTargetRef = useRef<ActiveTab>(activeTab);
  const draggingRef = useRef(false);
  const dragHoverRef = useRef<ActiveTab>(activeTab);
  const dragOriginXRef = useRef(0);
  const barWidthRef = useRef(0);

  const glideToTab = useCallback(
    (tabId: ActiveTab, withStretch = true) => {
      const r = rectsRef.current[tabId];
      if (!r) return;
      if (!hasInitRef.current) {
        hasInitRef.current = true;
        pillX.setValue(r.x);
        pillW.setValue(r.w);
        return;
      }
      Animated.parallel([
        Animated.spring(pillX, {
          toValue: r.x,
          useNativeDriver: false,
          tension: 210,
          friction: 18,
        }),
        Animated.spring(pillW, {
          toValue: r.w,
          useNativeDriver: false,
          tension: 210,
          friction: 18,
        }),
      ]).start();

      if (withStretch) {
        stretchX.stopAnimation();
        Animated.sequence([
          Animated.timing(stretchX, {
            toValue: 1.1,
            duration: 90,
            useNativeDriver: false,
          }),
          Animated.spring(stretchX, {
            toValue: 1,
            useNativeDriver: false,
            tension: 230,
            friction: 12,
          }),
        ]).start();
      }
    },
    [pillX, pillW, stretchX]
  );

  useEffect(() => {
    const r = rects[activeTab];
    if (!r) return;
    const changed = lastTargetRef.current !== activeTab;
    lastTargetRef.current = activeTab;
    if (!draggingRef.current) {
      glideToTab(activeTab, changed);
    }
  }, [activeTab, rects, glideToTab]);

  // Reset initial position whenever layout architecture swaps
  useEffect(() => {
    hasInitRef.current = false;
  }, [variant]);

  const nearestTabForCenterX = (centerX: number): ActiveTab => {
    let bestId = tabsRef.current[0].id;
    let bestDist = Infinity;
    for (const t of tabsRef.current) {
      const r = rectsRef.current[t.id];
      if (!r) continue;
      const dist = Math.abs(r.x + r.w * 0.5 - centerX);
      if (dist < bestDist) {
        bestDist = dist;
        bestId = t.id;
      }
    }
    return bestId;
  };

  const panResponder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => false,
        onMoveShouldSetPanResponder: (_, gs) =>
          Math.abs(gs.dx) > 7 && Math.abs(gs.dx) > Math.abs(gs.dy) * 1.25,
        onPanResponderTerminationRequest: () => false,
        onPanResponderGrant: () => {
          draggingRef.current = true;
          dragHoverRef.current = activeTabRef.current;
          const r = rectsRef.current[activeTabRef.current];
          dragOriginXRef.current = r ? r.x : 0;
          Animated.spring(liftY, {
            toValue: 1.07,
            useNativeDriver: false,
            tension: 300,
            friction: 15,
          }).start();
        },
        onPanResponderMove: (_, gs) => {
          const curRect = rectsRef.current[dragHoverRef.current] ?? rectsRef.current[activeTabRef.current];
          if (!curRect) return;
          const maxRight = Math.max(curRect.w, barWidthRef.current - curRect.w - 4);
          let nextX = dragOriginXRef.current + gs.dx;
          if (nextX < 2) nextX = 2 + (nextX - 2) * 0.16;
          if (nextX > maxRight) nextX = maxRight + (nextX - maxRight) * 0.16;

          pillX.setValue(nextX);
          const vStretch = 1 + Math.min(0.16, Math.abs(gs.vx) * 0.09);
          stretchX.setValue(vStretch);

          const target = nearestTabForCenterX(nextX + curRect.w * 0.5);
          if (target !== dragHoverRef.current) {
            dragHoverRef.current = target;
            const tr = rectsRef.current[target];
            if (tr) {
              Animated.spring(pillW, {
                toValue: tr.w,
                useNativeDriver: false,
                tension: 280,
                friction: 20,
              }).start();
            }
            Haptics.selectionAsync();
            playSound('tap');
            if (target !== activeTabRef.current) {
              onSwitchRef.current(target);
            }
          }
        },
        onPanResponderRelease: () => {
          draggingRef.current = false;
          Animated.parallel([
            Animated.spring(liftY, {
              toValue: 1,
              useNativeDriver: false,
              tension: 250,
              friction: 14,
            }),
            Animated.spring(stretchX, {
              toValue: 1,
              useNativeDriver: false,
              tension: 230,
              friction: 12,
            }),
          ]).start();
          const finalTab = dragHoverRef.current;
          glideToTab(finalTab, false);
          if (finalTab !== activeTabRef.current) {
            playSound('switch');
            onSwitchRef.current(finalTab);
          }
        },
        onPanResponderTerminate: () => {
          draggingRef.current = false;
          Animated.parallel([
            Animated.spring(liftY, { toValue: 1, useNativeDriver: false }),
            Animated.spring(stretchX, { toValue: 1, useNativeDriver: false }),
          ]).start();
          glideToTab(activeTabRef.current, false);
        },
      }),
    [glideToTab, liftY, pillW, pillX, stretchX]
  );

  const measureSlot = (id: ActiveTab) => (e: LayoutChangeEvent) => {
    const { x, width } = e.nativeEvent.layout;
    setRects((prev) => {
      const cur = prev[id];
      if (cur && Math.abs(cur.x - x) < 0.8 && Math.abs(cur.w - width) < 0.8) {
        return prev;
      }
      return { ...prev, [id]: { x, w: width } };
    });
  };

  const hasActivePill = activeIdx >= 0 && Boolean(rects[activeTab]);

  // Architecture-specific capsule styling
  const capsuleLook = (() => {
    switch (variant) {
      case 'field':
        return {
          bg: activeTab === 'ai' ? '#2E6BFF' : '#D4FF00',
          border: 'rgba(255,255,255,0.28)',
          radius: 20,
          insetY: 7,
          glowColor: activeTab === 'ai' ? '#2E6BFF' : '#D4FF00',
          glowOpacity: 0.45,
          isUnderline: false,
        };
      case 'kinfolk':
        return {
          bg: 'rgba(29,27,24,0.08)',
          border: 'rgba(29,27,24,0.12)',
          radius: 999,
          insetY: 7,
          glowColor: '#1D1B18',
          glowOpacity: 0.08,
          isUnderline: true,
        };
      case 'apple':
        return {
          bg: 'rgba(255,255,255,0.95)',
          border: 'rgba(255,255,255,0.95)',
          radius: 999,
          insetY: 8,
          glowColor: '#007AFF',
          glowOpacity: 0.16,
          isUnderline: false,
        };
      case 'metro':
        return {
          bg: 'rgba(255,255,255,0.18)',
          border: 'rgba(255,255,255,0.34)',
          radius: 999,
          insetY: 7,
          glowColor: '#FFFFFF',
          glowOpacity: 0.18,
          isUnderline: false,
        };
      case 'darkroom':
        return {
          bg: 'rgba(255,255,255,0.14)',
          border: 'rgba(255,209,102,0.42)',
          radius: 999,
          insetY: 11,
          glowColor: '#FFD166',
          glowOpacity: 0.2,
          isUnderline: false,
        };
      case 'transit':
        return {
          bg: '#14171A',
          border: 'rgba(255,255,255,0.22)',
          radius: 999,
          insetY: 7,
          glowColor: '#14171A',
          glowOpacity: 0.24,
          isUnderline: false,
        };
      case 'receipt':
        return {
          bg: '#FFFFFF',
          border: 'rgba(255,255,255,0.95)',
          radius: 999,
          insetY: 7,
          glowColor: '#FFFFFF',
          glowOpacity: 0.22,
          isUnderline: false,
        };
      case 'jujutsu':
        return {
          bg: 'rgba(109,74,255,0.34)',
          border: '#00E5FF',
          radius: 16,
          insetY: 7,
          glowColor: '#6D4AFF',
          glowOpacity: 0.55,
          isUnderline: false,
        };
      case 'clover':
        return {
          bg: 'rgba(91,62,255,0.34)',
          border: '#38BDF8',
          radius: 16,
          insetY: 7,
          glowColor: '#5B3EFF',
          glowOpacity: 0.55,
          isUnderline: false,
        };
      case 'slayer':
        return {
          bg: 'rgba(185,28,28,0.38)',
          border: '#FF4D4D',
          radius: 16,
          insetY: 7,
          glowColor: '#DC2626',
          glowOpacity: 0.58,
          isUnderline: false,
        };
    }
  })();

  const renderLabel = (tab: TabDef, active: boolean) => {
    switch (variant) {
      case 'field':
        return (
          <Text
            style={[
              styles.fiTxt,
              active && { color: tab.id === 'ai' ? '#FFFFFF' : '#111111' },
            ]}
          >
            {tab.label}
          </Text>
        );
      case 'kinfolk':
        return (
          <Text style={[styles.kfTxt, active && styles.kfActive]}>
            {tab.label}
          </Text>
        );
      case 'apple':
        return (
          <Text style={[styles.apTxt, active && styles.apTxtActive]}>
            {tab.label}
          </Text>
        );
      case 'metro':
        return (
          <Text style={[styles.metroTxt, active && { color: '#FFFFFF' }]}>
            {tab.label}
          </Text>
        );
      case 'darkroom':
        return (
          <Text style={[styles.drTxt, active && { color: '#FFFFFF' }]}>
            {tab.label}
          </Text>
        );
      case 'transit':
        return (
          <Text style={[styles.trTxt, active && { color: '#FFFFFF' }]}>
            {tab.label}
          </Text>
        );
      case 'receipt':
        return (
          <Text style={[styles.rcTabTxt, active && { color: '#141816' }]}>
            {tab.label}
          </Text>
        );
      case 'jujutsu':
        return (
          <Text style={[styles.animeTxt, active && { color: '#00E5FF' }]}>
            {tab.label}
          </Text>
        );
      case 'clover':
        return (
          <Text style={[styles.animeTxt, active && { color: '#38BDF8' }]}>
            {tab.label}
          </Text>
        );
      case 'slayer':
        return (
          <Text style={[styles.animeTxt, active && { color: '#FF4D4D' }]}>
            {tab.label}
          </Text>
        );
    }
  };

  const slotStyle =
    variant === 'field'
      ? styles.fiTab
      : variant === 'kinfolk'
        ? styles.kfItem
        : variant === 'apple'
          ? styles.apTab
          : variant === 'metro'
            ? styles.metroTab
            : variant === 'darkroom'
              ? styles.drItem
              : variant === 'transit'
                ? styles.trPill
                : variant === 'jujutsu' || variant === 'clover' || variant === 'slayer'
                  ? styles.animeTab
                  : styles.rcTab;

  const nodes: React.ReactNode[] = [];
  tabs.forEach((tab, idx) => {
    const active = activeTab === tab.id;
    nodes.push(
      <Pressable
        key={tab.id}
        onLayout={measureSlot(tab.id)}
        onPress={() => {
          if (tab.id !== activeTab) {
            playSound('switch');
            onSwitchTab(tab.id);
          } else {
            playSound('tap');
          }
        }}
        style={slotStyle}
      >
        {renderLabel(tab, active)}
      </Pressable>
    );
    if (centerButton && centerAfterIndex === idx) {
      nodes.push(<View key="center-shutter">{centerButton}</View>);
    }
  });
  if (centerButton && centerAfterIndex === undefined) {
    nodes.push(<View key="center-shutter">{centerButton}</View>);
  }

  return (
    <View
      onLayout={(e) => {
        barWidthRef.current = e.nativeEvent.layout.width;
      }}
      style={containerStyle}
      {...panResponder.panHandlers}
    >
      {/* Smooth Liquid Glass Sliding Capsule */}
      {hasActivePill && (
        <Animated.View
          pointerEvents="none"
          style={[
            styles.slidingCapsule,
            {
              top: capsuleLook.insetY,
              bottom: capsuleLook.insetY,
              left: pillX,
              width: pillW,
              borderRadius: capsuleLook.radius,
              backgroundColor: capsuleLook.bg,
              borderColor: capsuleLook.border,
              borderWidth: 1,
              shadowColor: capsuleLook.glowColor,
              shadowOpacity: capsuleLook.glowOpacity,
              transform: [{ scaleX: stretchX }, { scaleY: liftY }],
            },
          ]}
        >
          {/* Specular liquid glass top sheen */}
          <View
            style={[
              styles.capsuleSpecular,
              { borderRadius: capsuleLook.radius },
            ]}
          />
          {capsuleLook.isUnderline && (
            <View style={styles.kinfolkGlideLine} />
          )}
        </Animated.View>
      )}
      {nodes}
    </View>
  );
};

/**
 * 7 Distinct Liquid Glass Navigation Bars with continuous sliding lens & drag-scrubbing.
 * - `receipt` renders at `position="top"` (smoked-glass stamp bar).
 * - All others float gracefully at `position="bottom"`.
 */
export const LiquidDock: React.FC<LiquidDockProps> = ({
  layoutMode,
  activeTab,
  onSwitchTab,
  onOpenCapture,
  onOpenOmni,
  position = 'bottom',
}) => {
  const triggerCapture = (type: EntryType = 'meal') => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    playSound('capture');
    onOpenCapture(type);
  };

  const triggerOmni = () => {
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    playSound('switch');
    if (onOpenOmni) onOpenOmni();
    else onOpenCapture('meal');
  };

  if (layoutMode === 'receipt') {
    if (position !== 'top') return null;
    return (
      <View style={styles.receiptTopWrap}>
        <GlassCard variant="pill-dark" radius={999}>
          <SlidingDockRail
            variant="receipt"
            activeTab={activeTab}
            onSwitchTab={onSwitchTab}
            tabs={[
              { id: 'today', label: 'BILL' },
              { id: 'moments', label: 'ẢNH' },
              { id: 'diary', label: 'GYM' },
              { id: 'ai', label: 'AI' },
            ]}
            containerStyle={styles.receiptBar}
            centerButton={
              <Pressable onPress={() => triggerCapture('meal')} delayLongPress={320} onLongPress={triggerOmni} style={styles.rcPlus}>
                <Ionicons name="add" size={18} color="#0C1F12" />
              </Pressable>
            }
          />
        </GlassCard>
      </View>
    );
  }

  if (position === 'top') return null;

  const bottomOffset = Platform.OS === 'ios' ? 20 : 12;

  if (layoutMode === 'kinfolk') {
    return (
      <View style={[styles.floatWrap, { bottom: bottomOffset }]}>
        <GlassCard variant="pill-light" radius={999}>
          <SlidingDockRail
            variant="kinfolk"
            activeTab={activeTab}
            onSwitchTab={onSwitchTab}
            centerAfterIndex={1}
            tabs={[
              { id: 'today', label: 'Hôm nay' },
              { id: 'moments', label: 'Ảnh' },
              { id: 'diary', label: 'Nhật ký' },
              { id: 'ai', label: 'AI' },
            ]}
            containerStyle={styles.kinfolkBar}
            centerButton={
              <Pressable onPress={() => triggerCapture('meal')} delayLongPress={320} onLongPress={triggerOmni} style={styles.kfPlus}>
                <Ionicons name="add" size={18} color="#FAF9F6" />
              </Pressable>
            }
          />
        </GlassCard>
      </View>
    );
  }

  if (layoutMode === 'apple') {
    return (
      <View style={[styles.floatWrap, { bottom: bottomOffset }]}>
        <GlassCard variant="pill-light" radius={999}>
          <SlidingDockRail
            variant="apple"
            activeTab={activeTab}
            onSwitchTab={onSwitchTab}
            centerAfterIndex={1}
            tabs={[
              { id: 'today', label: 'Ngày' },
              { id: 'moments', label: 'Ảnh' },
              { id: 'diary', label: 'Sổ' },
              { id: 'ai', label: 'AI' },
            ]}
            containerStyle={styles.appleBar}
            centerButton={
              <Pressable onPress={() => triggerCapture('meal')} delayLongPress={320} onLongPress={triggerOmni}>
                <LinearGradient colors={['#389BFF', '#007AFF']} style={styles.apPlus}>
                  <Ionicons name="add" size={24} color="#FFFFFF" />
                </LinearGradient>
              </Pressable>
            }
          />
        </GlassCard>
      </View>
    );
  }

  if (layoutMode === 'metro') {
    return (
      <View style={[styles.floatWrap, { bottom: bottomOffset }]}>
        <GlassCard variant="pill-dark" radius={999}>
          <SlidingDockRail
            variant="metro"
            activeTab={activeTab}
            onSwitchTab={onSwitchTab}
            tabs={[
              { id: 'today', label: 'Hôm nay' },
              { id: 'moments', label: 'Ảnh' },
              { id: 'diary', label: 'Sổ' },
              { id: 'ai', label: 'AI' },
            ]}
            containerStyle={styles.metroBar}
            centerButton={
              <Pressable onPress={() => triggerCapture('meal')} delayLongPress={320} onLongPress={triggerOmni} style={styles.metroPlus}>
                <Ionicons name="add" size={20} color="#003CC7" />
              </Pressable>
            }
          />
        </GlassCard>
      </View>
    );
  }

  if (layoutMode === 'darkroom') {
    return (
      <View style={[styles.floatWrap, { bottom: bottomOffset }]}>
        <GlassCard variant="pill-dark" radius={999}>
          <SlidingDockRail
            variant="darkroom"
            activeTab={activeTab}
            onSwitchTab={onSwitchTab}
            centerAfterIndex={1}
            tabs={[
              { id: 'today', label: 'Phim' },
              { id: 'diary', label: 'Sổ' },
              { id: 'progress', label: 'Stat' },
              { id: 'ai', label: 'AI' },
            ]}
            containerStyle={styles.darkroomBar}
            centerButton={
              <Pressable onPress={() => triggerCapture('moment')} delayLongPress={320} onLongPress={triggerOmni} style={styles.shutterOuter}>
                <LinearGradient colors={['#FF6673', '#DC2638']} style={styles.shutterInner} />
              </Pressable>
            }
          />
        </GlassCard>
      </View>
    );
  }

  if (layoutMode === 'transit') {
    return (
      <View style={[styles.floatWrap, { bottom: bottomOffset }]}>
        <GlassCard variant="pill-light" radius={999}>
          <SlidingDockRail
            variant="transit"
            activeTab={activeTab}
            onSwitchTab={onSwitchTab}
            centerAfterIndex={1}
            tabs={[
              { id: 'today', label: 'Tuyến' },
              { id: 'moments', label: 'Ảnh' },
              { id: 'diary', label: 'Tạ' },
              { id: 'ai', label: 'AI' },
            ]}
            containerStyle={styles.transitBar}
            centerButton={
              <Pressable onPress={() => triggerCapture('meal')} delayLongPress={320} onLongPress={triggerOmni}>
                <LinearGradient colors={['#FF743B', '#F04A00']} style={styles.trPlus}>
                  <Ionicons name="add" size={21} color="#FFFFFF" />
                </LinearGradient>
              </Pressable>
            }
          />
        </GlassCard>
      </View>
    );
  }

  if (layoutMode === 'jujutsu' || layoutMode === 'clover' || layoutMode === 'slayer') {
    const plusColors: [string, string] =
      layoutMode === 'jujutsu'
        ? ['#6D4AFF', '#C4B5FD']
        : layoutMode === 'clover'
          ? ['#5B3EFF', '#38BDF8']
          : ['#B91C1C', '#FF4D4D'];
    const labels =
      layoutMode === 'jujutsu'
        ? { today: 'TOJI', moments: 'CAM', diary: 'SỔ', ai: 'AI' }
        : layoutMode === 'clover'
          ? { today: 'SYS', moments: 'ẢNH', diary: 'SỔ', ai: 'AI' }
          : { today: 'BAT', moments: 'ẢNH', diary: 'TẬP', ai: 'AI' };
    return (
      <View style={[styles.floatWrap, { bottom: bottomOffset }]}>
        <GlassCard variant="pill-dark" radius={24}>
          <SlidingDockRail
            variant={layoutMode}
            activeTab={activeTab}
            onSwitchTab={onSwitchTab}
            centerAfterIndex={1}
            tabs={[
              { id: 'today', label: labels.today },
              { id: 'moments', label: labels.moments },
              { id: 'diary', label: labels.diary },
              { id: 'ai', label: labels.ai },
            ]}
            containerStyle={styles.fieldBar}
            centerButton={
              <Pressable onPress={() => triggerCapture('meal')} delayLongPress={320} onLongPress={triggerOmni}>
                <LinearGradient
                  colors={plusColors}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 1 }}
                  style={styles.animePlus}
                >
                  <Ionicons name="add" size={23} color="#FFFFFF" />
                </LinearGradient>
              </Pressable>
            }
          />
        </GlassCard>
      </View>
    );
  }

  // #1 Field Instrument
  return (
    <View style={[styles.floatWrap, { bottom: bottomOffset }]}>
      <GlassCard variant="pill-dark" radius={28}>
        <SlidingDockRail
          variant="field"
          activeTab={activeTab}
          onSwitchTab={onSwitchTab}
          centerAfterIndex={1}
          tabs={[
            { id: 'today', label: 'LOG' },
            { id: 'moments', label: 'CAM' },
            { id: 'diary', label: 'JRN' },
            { id: 'ai', label: 'AI' },
          ]}
          containerStyle={styles.fieldBar}
          centerButton={
            <Pressable onPress={() => triggerCapture('meal')} delayLongPress={320} onLongPress={triggerOmni}>
              <LinearGradient colors={['#FF6E33', '#FF4D00']} style={styles.fiPlus}>
                <Ionicons name="add" size={24} color="#111111" />
              </LinearGradient>
            </Pressable>
          }
        />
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
  slidingCapsule: {
    position: 'absolute',
    shadowOffset: { width: 0, height: 3 },
    shadowRadius: 10,
    elevation: 4,
    overflow: 'hidden',
  },
  capsuleSpecular: {
    position: 'absolute',
    top: 1,
    left: 10,
    right: 10,
    height: 1.4,
    backgroundColor: 'rgba(255,255,255,0.48)',
  },
  kinfolkGlideLine: {
    position: 'absolute',
    bottom: 4,
    left: '26%',
    right: '26%',
    height: 2,
    borderRadius: 1,
    backgroundColor: '#1D1B18',
  },

  receiptBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 10,
    paddingVertical: 7,
    position: 'relative',
  },
  rcTab: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 999,
    zIndex: 2,
  },
  rcTabTxt: {
    fontFamily: MONO,
    fontSize: 10.5,
    color: 'rgba(255,255,255,0.72)',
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
    zIndex: 3,
  },

  fieldBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    padding: 7,
    position: 'relative',
  },
  fiTab: {
    flex: 1,
    paddingVertical: 13,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 2,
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
    zIndex: 3,
  },

  kinfolkBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 9,
    position: 'relative',
  },
  kfItem: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 10,
    paddingVertical: 9,
    minWidth: 50,
    zIndex: 2,
  },
  kfTxt: { fontFamily: SANS_BOLD, fontSize: 12, color: '#7D776D' },
  kfActive: { color: '#1D1B18' },
  kfPlus: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: '#1D1B18',
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 3,
  },

  appleBar: {
    height: 58,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
    paddingHorizontal: 8,
    position: 'relative',
  },
  apTab: {
    paddingHorizontal: 15,
    paddingVertical: 10,
    borderRadius: 999,
    zIndex: 2,
  },
  apTxt: { fontFamily: SANS_BOLD, fontSize: 12, color: '#5E6472' },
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
    zIndex: 3,
  },

  metroBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
    paddingVertical: 9,
    position: 'relative',
  },
  metroTab: {
    paddingHorizontal: 11,
    paddingVertical: 9,
    borderRadius: 999,
    zIndex: 2,
  },
  metroTxt: {
    fontFamily: DISPLAY,
    fontSize: 14.5,
    color: 'rgba(255,255,255,0.52)',
  },
  metroPlus: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 3,
  },

  darkroomBar: {
    height: 62,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    position: 'relative',
  },
  drItem: {
    minWidth: 46,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 10,
    paddingVertical: 9,
    zIndex: 2,
  },
  drTxt: { fontFamily: SANS_BOLD, fontSize: 12, color: 'rgba(255,255,255,0.56)' },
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
    zIndex: 3,
  },
  shutterInner: { flex: 1, borderRadius: 999 },

  transitBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 10,
    paddingVertical: 7,
    position: 'relative',
  },
  trPill: {
    paddingHorizontal: 13,
    paddingVertical: 9,
    borderRadius: 999,
    zIndex: 2,
  },
  trTxt: { fontFamily: SANS_BOLD, fontSize: 12, color: '#5E6770' },
  trPlus: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 3,
  },
  animeTab: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 2,
  },
  animeTxt: {
    fontFamily: MONO,
    fontSize: 10.5,
    color: 'rgba(255,255,255,0.68)',
    letterSpacing: 0.8,
  },
  animePlus: {
    width: 44,
    height: 44,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.42)',
    zIndex: 3,
  },
});
