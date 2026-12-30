import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Animated,
  PanResponder,
  StyleSheet,
  Text,
  View,
  type LayoutChangeEvent,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import * as Haptics from 'expo-haptics';
import { Ionicons } from '@expo/vector-icons';
import { playSound } from '../lib/soundEngine';

export interface SegmentedOption<T extends string | number> {
  key: T;
  label?: string;
  icon?: keyof typeof Ionicons.glyphMap;
  accessibilityLabel?: string;
}

interface SlidingSegmentedProps<T extends string | number> {
  options: ReadonlyArray<SegmentedOption<T>>;
  value: T;
  onChange: (next: T) => void;
  trackBg: string;
  trackBorder?: string;
  pillBg: string;
  pillBorder?: string;
  activeColor: string;
  inactiveColor: string;
  fontFamily: string;
  fontSize?: number;
  height?: number;
  padding?: number;
  radius?: number;
  iconSize?: number;
  minOptionWidth?: number;
  style?: StyleProp<ViewStyle>;
  /** Set false if parent already plays a cue. */
  sound?: boolean;
}

/**
 * iOS 26 Liquid Glass Sliding Capsule Segmented Control.
 * - Tap any slot: GPU-driven spring glide + mid-flight elastic horizontal stretch.
 * - Press & drag horizontally: magnetic scrubbing lens follows your finger 1:1,
 *   lifts slightly with soft rim glow, triggers haptic + layout sound ticks on
 *   each segment boundary, and springs smoothly onto the target slot on release.
 */
export function SlidingSegmented<T extends string | number>({
  options,
  value,
  onChange,
  trackBg,
  trackBorder = 'rgba(0,0,0,0.1)',
  pillBg,
  pillBorder,
  activeColor,
  inactiveColor,
  fontFamily,
  fontSize = 10.5,
  height = 36,
  padding = 3,
  radius = 999,
  iconSize = 14,
  minOptionWidth,
  style,
  sound = true,
}: SlidingSegmentedProps<T>) {
  const count = Math.max(1, options.length);
  const selectedIdx = Math.max(
    0,
    options.findIndex((o) => o.key === value)
  );

  const [trackWidth, setTrackWidth] = useState(0);
  const innerWidth = Math.max(0, trackWidth - padding * 2);
  const slotWidth = innerWidth / count;

  const translateX = useRef(new Animated.Value(0)).current;
  const stretchX = useRef(new Animated.Value(1)).current;
  const liftScale = useRef(new Animated.Value(1)).current;
  const lastIdxRef = useRef(selectedIdx);
  const slotWidthRef = useRef(slotWidth);
  slotWidthRef.current = slotWidth;
  const valueRef = useRef(value);
  valueRef.current = value;
  const optionsRef = useRef(options);
  optionsRef.current = options;
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;

  const animateToIndex = (idx: number, withStretch: boolean) => {
    const sw = slotWidthRef.current;
    if (sw <= 0) return;
    Animated.spring(translateX, {
      toValue: idx * sw,
      useNativeDriver: true,
      tension: 195,
      friction: 17,
    }).start();

    if (withStretch) {
      stretchX.stopAnimation();
      Animated.sequence([
        Animated.timing(stretchX, {
          toValue: 1.11,
          duration: 95,
          useNativeDriver: true,
        }),
        Animated.spring(stretchX, {
          toValue: 1,
          useNativeDriver: true,
          tension: 210,
          friction: 11,
        }),
      ]).start();
    }
  };

  useEffect(() => {
    if (slotWidth <= 0) return;
    const moved = lastIdxRef.current !== selectedIdx;
    lastIdxRef.current = selectedIdx;
    if (moved) {
      animateToIndex(selectedIdx, true);
    } else {
      translateX.setValue(selectedIdx * slotWidth);
    }
  }, [selectedIdx, slotWidth]);

  const dragStartXRef = useRef(0);
  const dragHoverRef = useRef(selectedIdx);
  const didScrubRef = useRef(false);

  const panResponder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onMoveShouldSetPanResponder: () => true,
        onPanResponderTerminationRequest: () => false,
        onPanResponderGrant: (evt) => {
          const sw = slotWidthRef.current;
          if (sw <= 0) return;
          didScrubRef.current = false;
          const localX = evt.nativeEvent.locationX - padding;
          const tappedIdx = Math.max(
            0,
            Math.min(optionsRef.current.length - 1, Math.floor(localX / sw))
          );
          dragStartXRef.current = lastIdxRef.current * sw;
          dragHoverRef.current = tappedIdx;

          Animated.spring(liftScale, {
            toValue: 1.055,
            useNativeDriver: true,
            tension: 280,
            friction: 16,
          }).start();
        },
        onPanResponderMove: (_, gs) => {
          const sw = slotWidthRef.current;
          const n = optionsRef.current.length;
          if (sw <= 0 || n <= 1) return;
          if (Math.abs(gs.dx) > 4) {
            didScrubRef.current = true;
          }
          const maxX = (n - 1) * sw;
          const rawX = dragStartXRef.current + gs.dx;
          // Gentle rubber-band overscroll at track edges
          let clampedX = rawX;
          if (rawX < 0) clampedX = rawX * 0.18;
          if (rawX > maxX) clampedX = maxX + (rawX - maxX) * 0.18;
          translateX.setValue(clampedX);

          // Velocity-driven elastic liquid stretch
          const velStretch = 1 + Math.min(0.14, Math.abs(gs.vx) * 0.08);
          stretchX.setValue(velStretch);

          const hoverIdx = Math.max(
            0,
            Math.min(n - 1, Math.round(clampedX / sw))
          );
          if (hoverIdx !== dragHoverRef.current) {
            dragHoverRef.current = hoverIdx;
            Haptics.selectionAsync();
            if (sound) playSound('tap');
            const opt = optionsRef.current[hoverIdx];
            if (opt && opt.key !== valueRef.current) {
              onChangeRef.current(opt.key);
            }
          }
        },
        onPanResponderRelease: (evt) => {
          const sw = slotWidthRef.current;
          const n = optionsRef.current.length;
          Animated.spring(liftScale, {
            toValue: 1,
            useNativeDriver: true,
            tension: 240,
            friction: 14,
          }).start();
          Animated.spring(stretchX, {
            toValue: 1,
            useNativeDriver: true,
            tension: 220,
            friction: 12,
          }).start();

          if (sw <= 0) return;
          let targetIdx = dragHoverRef.current;
          if (!didScrubRef.current) {
            const localX = evt.nativeEvent.locationX - padding;
            targetIdx = Math.max(0, Math.min(n - 1, Math.floor(localX / sw)));
          }
          const opt = optionsRef.current[targetIdx];
          if (opt && opt.key !== valueRef.current) {
            Haptics.selectionAsync();
            if (sound) playSound('switch');
            lastIdxRef.current = targetIdx;
            animateToIndex(targetIdx, !didScrubRef.current);
            onChangeRef.current(opt.key);
          } else {
            lastIdxRef.current = targetIdx;
            animateToIndex(targetIdx, false);
          }
        },
        onPanResponderTerminate: () => {
          Animated.spring(liftScale, {
            toValue: 1,
            useNativeDriver: true,
            tension: 240,
            friction: 14,
          }).start();
          Animated.spring(stretchX, {
            toValue: 1,
            useNativeDriver: true,
            tension: 220,
            friction: 12,
          }).start();
          animateToIndex(lastIdxRef.current, false);
        },
      }),
    [padding, sound, translateX, stretchX, liftScale]
  );

  const handleLayout = (e: LayoutChangeEvent) => {
    const w = e.nativeEvent.layout.width;
    if (Math.abs(w - trackWidth) > 0.5) {
      setTrackWidth(w);
    }
  };

  return (
    <View
      onLayout={handleLayout}
      style={[
        styles.track,
        {
          backgroundColor: trackBg,
          borderColor: trackBorder,
          borderRadius: radius,
          height,
          padding,
          minWidth: minOptionWidth ? minOptionWidth * count + padding * 2 : undefined,
        },
        style,
      ]}
      {...panResponder.panHandlers}
    >
      {/* Liquid Glass Sliding Capsule */}
      {slotWidth > 0 && (
        <Animated.View
          pointerEvents="none"
          style={[
            styles.capsule,
            {
              top: padding,
              bottom: padding,
              left: padding,
              width: slotWidth,
              borderRadius: Math.max(8, radius - padding),
              backgroundColor: pillBg,
              borderColor: pillBorder ?? 'rgba(255,255,255,0.42)',
              borderWidth: pillBorder ? 1 : 0.8,
              transform: [
                { translateX },
                { scaleX: stretchX },
                { scaleY: liftScale },
              ],
            },
          ]}
        >
          {/* Specular top rim highlight */}
          <View
            style={[
              styles.specular,
              { borderRadius: Math.max(6, radius - padding) },
            ]}
          />
        </Animated.View>
      )}

      {/* Segment Labels / Icons */}
      {options.map((opt, idx) => {
        const active = idx === selectedIdx;
        return (
          <View
            key={String(opt.key)}
            pointerEvents="none"
            style={styles.slot}
            accessibilityLabel={opt.accessibilityLabel ?? opt.label}
          >
            {opt.icon ? (
              <Ionicons
                name={opt.icon}
                size={iconSize}
                color={active ? activeColor : inactiveColor}
              />
            ) : null}
            {opt.label ? (
              <Text
                numberOfLines={1}
                style={{
                  fontFamily,
                  fontSize,
                  color: active ? activeColor : inactiveColor,
                  letterSpacing: 0.3,
                }}
              >
                {opt.label}
              </Text>
            ) : null}
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  track: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    position: 'relative',
    overflow: 'hidden',
  },
  capsule: {
    position: 'absolute',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.16,
    shadowRadius: 6,
    elevation: 3,
    overflow: 'hidden',
  },
  specular: {
    position: 'absolute',
    top: 1,
    left: 6,
    right: 6,
    height: 1.2,
    backgroundColor: 'rgba(255,255,255,0.52)',
  },
  slot: {
    flex: 1,
    alignSelf: 'stretch',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    zIndex: 2,
  },
});
