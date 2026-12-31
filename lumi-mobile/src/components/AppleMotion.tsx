import React, { useEffect, useRef, useState } from 'react';
import {
  AccessibilityInfo,
  Animated,
  Easing,
  LayoutAnimation,
  Platform,
  Pressable,
  Text,
  UIManager,
  View,
  type LayoutChangeEvent,
  type PressableProps,
  type StyleProp,
  type TextStyle,
  type ViewStyle,
} from 'react-native';

if (Platform.OS === 'android' && UIManager.setLayoutAnimationEnabledExperimental) {
  UIManager.setLayoutAnimationEnabledExperimental(true);
}

/** Smooth Apple-tuned entrance curve (fast response, velvety deceleration, zero bounce). */
export const SMOOTH_EASE = Easing.bezier(0.22, 1, 0.36, 1);

/** Asymmetric exit curve (~70% duration of enter so dismissals never block next tap). */
export const EXIT_EASE = Easing.bezier(0.32, 0, 0.67, 0);

/** Global cached reduce-motion flag kept live via AccessibilityInfo listener. */
let globalReduceMotion = false;
let listenerAttached = false;
const subscribers = new Set<(v: boolean) => void>();

function ensureReduceMotionListener() {
  if (listenerAttached) return;
  listenerAttached = true;
  AccessibilityInfo.isReduceMotionEnabled()
    .then((v) => {
      globalReduceMotion = Boolean(v);
      subscribers.forEach((fn) => fn(globalReduceMotion));
    })
    .catch(() => {});
  AccessibilityInfo.addEventListener('reduceMotionChanged', (v) => {
    globalReduceMotion = Boolean(v);
    subscribers.forEach((fn) => fn(globalReduceMotion));
  });
}

export function useReducedMotion(): boolean {
  const [reduced, setReduced] = useState(globalReduceMotion);
  useEffect(() => {
    ensureReduceMotionListener();
    setReduced(globalReduceMotion);
    subscribers.add(setReduced);
    return () => {
      subscribers.delete(setReduced);
    };
  }, []);
  return reduced;
}

/** Silky spring layout transition for filters & list reflows (NEVER call around Modal open/close!). */
export function animateLayout() {
  if (globalReduceMotion) return;
  LayoutAnimation.configureNext({
    duration: 240,
    create: {
      type: LayoutAnimation.Types.easeInEaseOut,
      property: LayoutAnimation.Properties.opacity,
    },
    update: {
      type: LayoutAnimation.Types.spring,
      springDamping: 0.86,
    },
    delete: {
      type: LayoutAnimation.Types.easeInEaseOut,
      property: LayoutAnimation.Properties.opacity,
    },
  });
}

interface SpringPressableProps extends PressableProps {
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  scaleTo?: number;
}

/** Smooth tactile press detent on native GPU thread. */
export const SpringPressable: React.FC<SpringPressableProps> = ({
  children,
  style,
  scaleTo = 0.96,
  onPressIn,
  onPressOut,
  ...rest
}) => {
  const scale = useRef(new Animated.Value(1)).current;

  const handleIn: PressableProps['onPressIn'] = (e) => {
    if (!globalReduceMotion) {
      Animated.timing(scale, {
        toValue: scaleTo,
        duration: 90,
        easing: Easing.out(Easing.quad),
        useNativeDriver: true,
      }).start();
    }
    onPressIn?.(e);
  };

  const handleOut: PressableProps['onPressOut'] = (e) => {
    if (!globalReduceMotion) {
      Animated.spring(scale, {
        toValue: 1,
        useNativeDriver: true,
        friction: 7,
        tension: 210,
      }).start();
    }
    onPressOut?.(e);
  };

  return (
    <Pressable onPressIn={handleIn} onPressOut={handleOut} {...rest}>
      <Animated.View style={[style, { transform: [{ scale }] }]}>
        {children}
      </Animated.View>
    </Pressable>
  );
};

interface FadeSlideInProps {
  children: React.ReactNode;
  delay?: number;
  offsetY?: number;
  style?: StyleProp<ViewStyle>;
}

/** Smooth gliding entrance with gentle scale settle (60/120fps native driver). */
export const FadeSlideIn: React.FC<FadeSlideInProps> = ({
  children,
  delay = 0,
  offsetY = 12,
  style,
}) => {
  const reduced = useReducedMotion();
  const progress = useRef(new Animated.Value(reduced ? 1 : 0)).current;

  useEffect(() => {
    if (reduced) {
      progress.setValue(1);
      return;
    }
    Animated.timing(progress, {
      toValue: 1,
      duration: 260,
      delay,
      easing: SMOOTH_EASE,
      useNativeDriver: true,
    }).start();
  }, [delay, progress, reduced]);

  const translateY = progress.interpolate({
    inputRange: [0, 1],
    outputRange: [offsetY, 0],
  });
  const scale = progress.interpolate({
    inputRange: [0, 1],
    outputRange: [0.985, 1],
  });

  return (
    <Animated.View
      style={[
        style,
        {
          opacity: progress,
          transform: [{ translateY }, { scale }],
        },
      ]}
    >
      {children}
    </Animated.View>
  );
};

interface DirectionalSlideViewProps {
  activeIndex: number;
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
}

/**
 * Spatial continuity switcher for segmented sub-views (e.g. STAT or Diary sub-tabs):
 * slides content ±20px in the exact spatial direction of the tab switch at 60/120fps.
 */
export const DirectionalSlideView: React.FC<DirectionalSlideViewProps> = ({
  activeIndex,
  children,
  style,
}) => {
  const reduced = useReducedMotion();
  const prevIdx = useRef(activeIndex);
  const anim = useRef(new Animated.Value(1)).current;
  const dirRef = useRef(1);

  useEffect(() => {
    if (prevIdx.current === activeIndex) return;
    dirRef.current = activeIndex > prevIdx.current ? 1 : -1;
    prevIdx.current = activeIndex;
    if (reduced) {
      anim.setValue(1);
      return;
    }
    anim.stopAnimation();
    anim.setValue(0);
    Animated.timing(anim, {
      toValue: 1,
      duration: 220,
      easing: SMOOTH_EASE,
      useNativeDriver: true,
    }).start();
  }, [activeIndex, anim, reduced]);

  return (
    <Animated.View
      style={[
        style,
        {
          opacity: anim.interpolate({
            inputRange: [0, 1],
            outputRange: [0.35, 1],
          }),
          transform: [
            {
              translateX: anim.interpolate({
                inputRange: [0, 1],
                outputRange: [dirRef.current * 20, 0],
              }),
            },
          ],
        },
      ]}
    >
      {children}
    </Animated.View>
  );
};

interface RollingNumberProps {
  value: number;
  format?: (v: number) => string;
  style?: StyleProp<TextStyle>;
}

/** Crisp 160ms vertical odometer-like flip when KPI numbers update. */
export const RollingNumber: React.FC<RollingNumberProps> = ({
  value,
  format,
  style,
}) => {
  const reduced = useReducedMotion();
  const prevRef = useRef(value);
  const anim = useRef(new Animated.Value(1)).current;
  const dirRef = useRef(1);

  useEffect(() => {
    if (prevRef.current === value) return;
    dirRef.current = value >= prevRef.current ? -1 : 1;
    prevRef.current = value;
    if (reduced) return;
    anim.stopAnimation();
    anim.setValue(0);
    Animated.timing(anim, {
      toValue: 1,
      duration: 165,
      easing: SMOOTH_EASE,
      useNativeDriver: true,
    }).start();
  }, [value, anim, reduced]);

  const txt = format ? format(value) : Math.round(value).toLocaleString('vi-VN');

  return (
    <Animated.View
      style={{
        opacity: anim.interpolate({ inputRange: [0, 1], outputRange: [0.45, 1] }),
        transform: [
          {
            translateY: anim.interpolate({
              inputRange: [0, 1],
              outputRange: [dirRef.current * 7, 0],
            }),
          },
        ],
      }}
    >
      <Text style={style}>{txt}</Text>
    </Animated.View>
  );
};

interface AnimatedBarProps {
  ratio: number;
  color: string;
  trackColor?: string;
  height?: number;
}

/**
 * VaultMotion v3.1 GPU-Accelerated Progress Gauge (`useNativeDriver: true`!).
 * Replaces JS-thread `width: %` layout recalculations with left-anchored `translateX + scaleX`.
 */
export const AnimatedBar: React.FC<AnimatedBarProps> = ({
  ratio,
  color,
  trackColor = '#D8D6CC',
  height = 8,
}) => {
  const reduced = useReducedMotion();
  const clamped = Number.isFinite(ratio) ? Math.max(0, Math.min(1, ratio)) : 0;
  const anim = useRef(new Animated.Value(clamped)).current;
  const [trackW, setTrackW] = useState(0);

  useEffect(() => {
    if (reduced) {
      anim.setValue(clamped);
      return;
    }
    Animated.timing(anim, {
      toValue: clamped,
      duration: 380,
      easing: SMOOTH_EASE,
      useNativeDriver: true,
    }).start();
  }, [clamped, anim, reduced]);

  const handleLayout = (e: LayoutChangeEvent) => {
    const w = e.nativeEvent.layout.width;
    if (w > 0 && Math.abs(w - trackW) > 0.5) setTrackW(w);
  };

  return (
    <View
      onLayout={handleLayout}
      style={{
        height,
        borderRadius: Math.max(2, height / 2),
        backgroundColor: trackColor,
        overflow: 'hidden',
        borderWidth: 1,
        borderColor: 'rgba(17,17,17,0.16)',
      }}
    >
      {trackW > 0 && (
        <Animated.View
          style={{
            width: trackW,
            height: '100%',
            backgroundColor: color,
            transform: [
              {
                translateX: anim.interpolate({
                  inputRange: [0, 1],
                  outputRange: [-trackW / 2, 0],
                }),
              },
              { scaleX: anim },
            ],
          }}
        />
      )}
    </View>
  );
};
