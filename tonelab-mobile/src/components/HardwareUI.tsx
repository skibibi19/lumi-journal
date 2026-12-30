import React, { useEffect, useRef } from 'react';
import {
  Animated,
  Easing,
  Pressable,
  StyleSheet,
  Text,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import * as Haptics from 'expo-haptics';
import { Ionicons } from '@expo/vector-icons';
import { BORDER, COLORS, FONTS } from '../theme';
import type { TabId } from '../types';

export function triggerHaptic(kind: 'tap' | 'light' | 'success' | 'warning' = 'light', enabled = true) {
  if (!enabled) return;
  try {
    if (kind === 'success') Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    else if (kind === 'warning') Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
    else if (kind === 'tap') Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    else Haptics.selectionAsync();
  } catch {
    // ignore on web
  }
}

export function HardwarePress({
  children,
  onPress,
  style,
  innerStyle,
  shadowOffset = BORDER.shadowOffset,
  shadowColor = COLORS.ink,
  disabled = false,
  haptic = 'light',
}: {
  children: React.ReactNode;
  onPress?: () => void;
  style?: StyleProp<ViewStyle>;
  innerStyle?: StyleProp<ViewStyle>;
  shadowOffset?: number;
  shadowColor?: string;
  disabled?: boolean;
  haptic?: 'tap' | 'light' | 'success' | 'none';
}) {
  const anim = useRef(new Animated.Value(0)).current;

  const pressIn = () => {
    if (disabled) return;
    Animated.timing(anim, {
      toValue: 1,
      duration: 55,
      easing: Easing.out(Easing.quad),
      useNativeDriver: true,
    }).start();
  };

  const pressOut = () => {
    Animated.spring(anim, {
      toValue: 0,
      speed: 70,
      bounciness: 3,
      useNativeDriver: true,
    }).start();
  };

  const translateX = anim.interpolate({ inputRange: [0, 1], outputRange: [0, shadowOffset - 0.5] });
  const translateY = anim.interpolate({ inputRange: [0, 1], outputRange: [0, shadowOffset - 0.5] });

  return (
    <Pressable
      disabled={disabled}
      onPress={() => {
        if (haptic !== 'none') triggerHaptic(haptic);
        onPress?.();
      }}
      onPressIn={pressIn}
      onPressOut={pressOut}
      style={[
        {
          position: 'relative',
          paddingRight: shadowOffset,
          paddingBottom: shadowOffset,
          opacity: disabled ? 0.45 : 1,
        },
        style,
      ]}
    >
      <View
        pointerEvents="none"
        style={{
          position: 'absolute',
          top: shadowOffset,
          left: shadowOffset,
          right: 0,
          bottom: 0,
          backgroundColor: shadowColor,
          borderRadius: BORDER.radius,
        }}
      />
      <Animated.View
        style={[
          styles.hardwareFace,
          innerStyle,
          { transform: [{ translateX }, { translateY }] },
        ]}
      >
        {children}
      </Animated.View>
    </Pressable>
  );
}

export function TapeLabel({
  text,
  tone = 'ink',
  style,
}: {
  text: string;
  tone?: 'ink' | 'signal' | 'volt' | 'cobalt' | 'paper';
  style?: StyleProp<ViewStyle>;
}) {
  const palette = {
    ink: { bg: COLORS.ink, fg: COLORS.bg },
    signal: { bg: COLORS.signal, fg: COLORS.white },
    volt: { bg: COLORS.volt, fg: COLORS.ink },
    cobalt: { bg: COLORS.cobalt, fg: COLORS.white },
    paper: { bg: COLORS.surfaceAlt, fg: COLORS.ink },
  }[tone];

  return (
    <View
      style={[
        {
          backgroundColor: palette.bg,
          paddingHorizontal: 7,
          paddingVertical: 3,
          borderRadius: BORDER.radiusTight,
          alignSelf: 'flex-start',
          borderWidth: tone === 'paper' ? 1 : 0,
          borderColor: COLORS.ink,
        },
        style,
      ]}
    >
      <Text
        style={{
          fontFamily: FONTS.monoBold,
          fontSize: 9.5,
          letterSpacing: 1.1,
          color: palette.fg,
          textTransform: 'uppercase',
        }}
      >
        {text}
      </Text>
    </View>
  );
}

export function LiveBlink({
  active,
  color = COLORS.signal,
  size = 8,
}: {
  active: boolean;
  color?: string;
  size?: number;
}) {
  const opacity = useRef(new Animated.Value(active ? 1 : 0.3)).current;

  useEffect(() => {
    if (!active) {
      opacity.setValue(0.3);
      return;
    }
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(opacity, { toValue: 1, duration: 80, useNativeDriver: true }),
        Animated.delay(380),
        Animated.timing(opacity, { toValue: 0.2, duration: 80, useNativeDriver: true }),
        Animated.delay(340),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [active, opacity]);

  return (
    <Animated.View
      style={{
        width: size,
        height: size,
        borderRadius: size / 2,
        backgroundColor: active ? color : COLORS.darkMuted,
        opacity,
      }}
    />
  );
}

export function VuMeter({
  value,
  segments = 16,
  height = 10,
  dark = false,
  activeColor = COLORS.volt,
  warnColor = COLORS.signal,
}: {
  value: number; // 0..1
  segments?: number;
  height?: number;
  dark?: boolean;
  activeColor?: string;
  warnColor?: string;
}) {
  const lit = Math.round(Math.max(0, Math.min(1, value)) * segments);
  return (
    <View style={{ flexDirection: 'row', gap: 3, alignItems: 'center' }}>
      {Array.from({ length: segments }).map((_, i) => {
        const isOn = i < lit;
        const color = isOn
          ? i >= segments - 3
            ? warnColor
            : activeColor
          : dark
          ? '#2D2D29'
          : '#D7D5CA';
        return (
          <View
            key={i}
            style={{
              flex: 1,
              height,
              borderRadius: 1,
              backgroundColor: color,
              borderWidth: dark ? 0 : 0.75,
              borderColor: dark ? 'transparent' : COLORS.ink,
            }}
          />
        );
      })}
    </View>
  );
}

export function PlateCard({
  children,
  style,
  dark = false,
  shadow = true,
  crosshairs = false,
}: {
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  dark?: boolean;
  shadow?: boolean;
  crosshairs?: boolean;
}) {
  return (
    <View style={{ position: 'relative', paddingRight: shadow ? 3 : 0, paddingBottom: shadow ? 3 : 0 }}>
      {shadow && (
        <View
          pointerEvents="none"
          style={{
            position: 'absolute',
            top: 3,
            left: 3,
            right: 0,
            bottom: 0,
            backgroundColor: COLORS.ink,
            borderRadius: BORDER.radius,
          }}
        />
      )}
      <View
        style={[
          {
            backgroundColor: dark ? COLORS.darkPlate : COLORS.surface,
            borderWidth: BORDER.width,
            borderColor: COLORS.ink,
            borderRadius: BORDER.radius,
            padding: 14,
            position: 'relative',
          },
          style,
        ]}
      >
        {crosshairs && (
          <>
            <Text style={[styles.crosshair, { top: 3, left: 5, color: dark ? '#4B4B44' : '#B6B3A8' }]}>+</Text>
            <Text style={[styles.crosshair, { top: 3, right: 5, color: dark ? '#4B4B44' : '#B6B3A8' }]}>+</Text>
            <Text style={[styles.crosshair, { bottom: 3, left: 5, color: dark ? '#4B4B44' : '#B6B3A8' }]}>+</Text>
            <Text style={[styles.crosshair, { bottom: 3, right: 5, color: dark ? '#4B4B44' : '#B6B3A8' }]}>+</Text>
          </>
        )}
        {children}
      </View>
    </View>
  );
}

export function ScreenHeader({
  code,
  title,
  right,
}: {
  code: string;
  title: string;
  right?: React.ReactNode;
}) {
  return (
    <View style={styles.headerRow}>
      <View style={{ flex: 1 }}>
        <TapeLabel text={code} tone="ink" />
        <Text style={styles.headerTitle} numberOfLines={1}>
          {title}
        </Text>
      </View>
      {right}
    </View>
  );
}

const DOCK_ITEMS: { id: TabId; label: string; icon: keyof typeof Ionicons.glyphMap }[] = [
  { id: 'tuner', label: 'DÒ NỐT', icon: 'radio-outline' },
  { id: 'theory', label: 'NHẠC LÝ', icon: 'musical-notes-outline' },
  { id: 'ear', label: 'CẢM ÂM', icon: 'ear-outline' },
  { id: 'songs', label: 'HỢP ÂM', icon: 'book-outline' },
  { id: 'lab', label: 'STUDIO', icon: 'options-outline' },
];

export function KeySwitchDock({
  activeTab,
  onSelect,
  bottomInset = 0,
}: {
  activeTab: TabId;
  onSelect: (tab: TabId) => void;
  bottomInset?: number;
}) {
  return (
    <View style={[styles.dockOuter, { paddingBottom: Math.max(bottomInset, 8) }]}>
      <View style={styles.dockRow}>
        {DOCK_ITEMS.map((item) => {
          const active = item.id === activeTab;
          return (
            <Pressable
              key={item.id}
              onPress={() => {
                triggerHaptic('light');
                onSelect(item.id);
              }}
              style={[
                styles.dockKey,
                active && styles.dockKeyActive,
              ]}
            >
              <View
                style={[
                  styles.dockLed,
                  { backgroundColor: active ? COLORS.volt : 'transparent' },
                ]}
              />
              <Ionicons
                name={item.icon}
                size={19}
                color={active ? COLORS.volt : COLORS.ink}
              />
              <Text style={[styles.dockLabel, active && { color: COLORS.bg }]}>
                {item.label}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  hardwareFace: {
    borderWidth: BORDER.width,
    borderColor: COLORS.ink,
    borderRadius: BORDER.radius,
    backgroundColor: COLORS.surface,
  },
  crosshair: {
    position: 'absolute',
    fontFamily: FONTS.monoBold,
    fontSize: 10,
    lineHeight: 11,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    gap: 12,
    marginBottom: 14,
  },
  headerTitle: {
    fontFamily: FONTS.displayBlack,
    fontSize: 28,
    color: COLORS.ink,
    letterSpacing: -0.6,
    marginTop: 5,
  },
  dockOuter: {
    backgroundColor: COLORS.surfaceAlt,
    borderTopWidth: BORDER.heavy,
    borderTopColor: COLORS.ink,
    paddingTop: 8,
    paddingHorizontal: 8,
  },
  dockRow: {
    flexDirection: 'row',
    gap: 6,
  },
  dockKey: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 7,
    paddingHorizontal: 2,
    borderWidth: BORDER.width,
    borderColor: COLORS.ink,
    borderRadius: BORDER.radiusTight,
    backgroundColor: COLORS.surface,
    gap: 3,
  },
  dockKeyActive: {
    backgroundColor: COLORS.ink,
  },
  dockLed: {
    width: 14,
    height: 3,
    borderRadius: 1,
    marginBottom: 1,
  },
  dockLabel: {
    fontFamily: FONTS.monoBold,
    fontSize: 8.5,
    letterSpacing: 0.4,
    color: COLORS.ink,
  },
});
