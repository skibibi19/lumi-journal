import React, { useEffect, useRef } from 'react';
import {
  Animated,
  Easing,
  LayoutAnimation,
  Platform,
  Pressable,
  UIManager,
  type PressableProps,
  type StyleProp,
  type ViewStyle,
} from 'react-native';

if (Platform.OS === 'android' && UIManager.setLayoutAnimationEnabledExperimental) {
  UIManager.setLayoutAnimationEnabledExperimental(true);
}

/** Smooth Apple-tuned easing curve (fast response, velvety deceleration). */
export const SMOOTH_EASE = Easing.bezier(0.22, 1, 0.36, 1);

/** Silky spring layout transition for filters, lists, and card reflows. */
export function animateLayout() {
  LayoutAnimation.configureNext({
    duration: 280,
    create: {
      type: LayoutAnimation.Types.easeInEaseOut,
      property: LayoutAnimation.Properties.opacity,
    },
    update: {
      type: LayoutAnimation.Types.spring,
      springDamping: 0.82,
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

/** Smooth tactile press detent with spring rebound. */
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
    Animated.timing(scale, {
      toValue: scaleTo,
      duration: 90,
      easing: Easing.out(Easing.quad),
      useNativeDriver: true,
    }).start();
    onPressIn?.(e);
  };

  const handleOut: PressableProps['onPressOut'] = (e) => {
    Animated.spring(scale, {
      toValue: 1,
      useNativeDriver: true,
      friction: 6,
      tension: 180,
    }).start();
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

/** Smooth gliding entrance with gentle scale settle. */
export const FadeSlideIn: React.FC<FadeSlideInProps> = ({
  children,
  delay = 0,
  offsetY = 14,
  style,
}) => {
  const progress = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.timing(progress, {
      toValue: 1,
      duration: 340,
      delay,
      easing: SMOOTH_EASE,
      useNativeDriver: true,
    }).start();
  }, [delay, progress]);

  const translateY = progress.interpolate({
    inputRange: [0, 1],
    outputRange: [offsetY, 0],
  });
  const scale = progress.interpolate({
    inputRange: [0, 1],
    outputRange: [0.98, 1],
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

interface AnimatedBarProps {
  ratio: number;
  color: string;
  trackColor?: string;
  height?: number;
}

/** Smoothly gliding industrial progress gauge. */
export const AnimatedBar: React.FC<AnimatedBarProps> = ({
  ratio,
  color,
  trackColor = '#D8D6CC',
  height = 8,
}) => {
  const anim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const clamped = Math.max(0, Math.min(1, ratio));
    Animated.timing(anim, {
      toValue: clamped,
      duration: 560,
      easing: SMOOTH_EASE,
      useNativeDriver: false,
    }).start();
  }, [ratio, anim]);

  const width = anim.interpolate({
    inputRange: [0, 1],
    outputRange: ['0%', '100%'],
  });

  return (
    <Animated.View
      style={{
        height,
        borderRadius: 2,
        backgroundColor: trackColor,
        overflow: 'hidden',
        borderWidth: 1,
        borderColor: 'rgba(17,17,17,0.2)',
      }}
    >
      <Animated.View
        style={{
          height: '100%',
          backgroundColor: color,
          width,
        }}
      />
    </Animated.View>
  );
};
