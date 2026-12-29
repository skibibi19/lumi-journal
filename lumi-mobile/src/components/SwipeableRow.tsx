import React, { useRef } from 'react';
import {
  Animated,
  PanResponder,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import * as Haptics from 'expo-haptics';
import { Ionicons } from '@expo/vector-icons';
import { COLORS, useTheme } from '../theme';
import { useLayout } from '../lib/layoutContext';

interface SwipeableRowProps {
  isFavorite?: boolean;
  onDelete: () => void;
  onToggleFavorite: () => void;
  children: React.ReactNode;
}

const ACTION_WIDTH = 92;
const SNAP_THRESHOLD = 46;

/**
 * Pure JS/Animated iOS Mail-style swipeable row.
 * - Swipe RIGHT -> reveal amber "Yêu thích" / "Bỏ thích"
 * - Swipe LEFT  -> reveal red "Xóa"
 * Works smoothly on both iPhone Expo Go and laptop react-native-web with zero extra native deps.
 */
export const SwipeableRow: React.FC<SwipeableRowProps> = ({
  isFavorite = false,
  onDelete,
  onToggleFavorite,
  children,
}) => {
  const { theme } = useTheme();
  const lp = useLayout();
  const tc = theme.colors;
  const translateX = useRef(new Animated.Value(0)).current;
  const openSide = useRef<'none' | 'left' | 'right'>('none');

  const snapTo = (target: number, side: 'none' | 'left' | 'right') => {
    openSide.current = side;
    Animated.spring(translateX, {
      toValue: target,
      useNativeDriver: true,
      friction: 8,
      tension: 110,
    }).start();
  };

  const panResponder = useRef(
    PanResponder.create({
      onMoveShouldSetPanResponder: (_, g) =>
        Math.abs(g.dx) > 10 && Math.abs(g.dx) > Math.abs(g.dy) * 1.35,
      onPanResponderMove: (_, g) => {
        const base =
          openSide.current === 'left'
            ? ACTION_WIDTH
            : openSide.current === 'right'
              ? -ACTION_WIDTH
              : 0;
        const next = Math.max(-ACTION_WIDTH - 24, Math.min(ACTION_WIDTH + 24, base + g.dx));
        translateX.setValue(next);
      },
      onPanResponderRelease: (_, g) => {
        const base =
          openSide.current === 'left'
            ? ACTION_WIDTH
            : openSide.current === 'right'
              ? -ACTION_WIDTH
              : 0;
        const finalX = base + g.dx;

        if (finalX > SNAP_THRESHOLD) {
          if (openSide.current !== 'left') Haptics.selectionAsync();
          snapTo(ACTION_WIDTH, 'left');
        } else if (finalX < -SNAP_THRESHOLD) {
          if (openSide.current !== 'right') Haptics.selectionAsync();
          snapTo(-ACTION_WIDTH, 'right');
        } else {
          snapTo(0, 'none');
        }
      },
      onPanResponderTerminate: () => {
        snapTo(0, 'none');
      },
    })
  ).current;

  const leftOpacity = translateX.interpolate({
    inputRange: [0, ACTION_WIDTH * 0.4, ACTION_WIDTH],
    outputRange: [0, 0.7, 1],
    extrapolate: 'clamp',
  });

  const rightOpacity = translateX.interpolate({
    inputRange: [-ACTION_WIDTH, -ACTION_WIDTH * 0.4, 0],
    outputRange: [1, 0.7, 0],
    extrapolate: 'clamp',
  });

  return (
    <View style={[styles.container, { borderRadius: lp.innerRadius }]}>
      {/* Background Actions */}
      <View style={[styles.actionsBg, { borderRadius: lp.innerRadius }]}>
        {/* Left side (revealed when swiping RIGHT) -> Favorite */}
        <Animated.View style={[styles.leftAction, { opacity: leftOpacity, backgroundColor: lp.accent2 }]}>
          <Pressable
            onPress={() => {
              Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
              snapTo(0, 'none');
              onToggleFavorite();
            }}
            style={styles.actionBtn}
          >
            <Ionicons
              name={isFavorite ? 'star-outline' : 'star'}
              size={22}
              color={lp.onAccent2}
            />
            <Text style={[styles.actionLabel, { color: lp.onAccent2 }]}>
              {isFavorite ? 'Bỏ thích' : 'Yêu thích'}
            </Text>
          </Pressable>
        </Animated.View>

        {/* Right side (revealed when swiping LEFT) -> Delete */}
        <Animated.View style={[styles.rightAction, { opacity: rightOpacity, backgroundColor: lp.danger }]}>
          <Pressable
            onPress={() => {
              Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
              snapTo(0, 'none');
              onDelete();
            }}
            style={styles.actionBtn}
          >
            <Ionicons name="trash-outline" size={22} color="#FFF" />
            <Text style={[styles.actionLabel, { color: '#FFF' }]}>Xóa</Text>
          </Pressable>
        </Animated.View>
      </View>

      {/* Foreground Card */}
      <Animated.View
        {...panResponder.panHandlers}
        style={{ transform: [{ translateX }] }}
      >
        {children}
      </Animated.View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    position: 'relative',
    borderRadius: 4,
    overflow: 'hidden',
  },
  actionsBg: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    flexDirection: 'row',
    justifyContent: 'space-between',
    borderRadius: 4,
    overflow: 'hidden',
  },
  leftAction: {
    width: ACTION_WIDTH + 20,
    backgroundColor: COLORS.volt,
    justifyContent: 'center',
    alignItems: 'flex-start',
    paddingLeft: 10,
  },
  rightAction: {
    width: ACTION_WIDTH + 20,
    backgroundColor: COLORS.crimson,
    justifyContent: 'center',
    alignItems: 'flex-end',
    paddingRight: 10,
  },
  actionBtn: {
    width: ACTION_WIDTH - 10,
    height: '100%',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
  },
  actionLabel: {
    color: COLORS.ink,
    fontSize: 11.5,
    fontWeight: '800',
  },
});
