import React, { useEffect, useRef } from 'react';
import { Animated, Easing, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import * as Haptics from 'expo-haptics';
import type { LogEntry } from '../types';
import { COLORS, MONO, useTheme } from '../theme';
import { EntryVisual } from './EntryVisual';
import { useLayout } from '../lib/layoutContext';

interface FloatingInstantStackProps {
  visible: boolean;
  entries: LogEntry[];
  onPress: () => void;
}

/**
 * Oversized Instagram-Instant-style photo stack peeking gracefully off the
 * bottom-right edge of the screen ("lấp ló" — partly inside, partly off-screen).
 * Visible on every tab except AI.
 */
export const FloatingInstantStack: React.FC<FloatingInstantStackProps> = ({
  visible,
  entries,
  onPress,
}) => {
  const { theme } = useTheme();
  const lp = useLayout();
  const tc = theme.colors;
  const frameBg = lp.isDark ? '#1A1D24' : '#FFFFFF';
  const frameBorder = lp.isDark ? 'rgba(255,255,255,0.28)' : lp.id === 'field' ? tc.line : 'rgba(255,255,255,0.92)';
  const frameRadius = lp.id === 'kinfolk' ? 22 : lp.cardRadius;
  const showAnim = useRef(new Animated.Value(visible ? 1 : 0)).current;
  const pullIn = useRef(new Animated.Value(0)).current;

  const photos = entries
    .filter((e) => Boolean(e.photoUri || e.accentEmoji))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

  const topThree = photos.slice(0, 3);

  useEffect(() => {
    Animated.timing(showAnim, {
      toValue: visible ? 1 : 0,
      duration: visible ? 320 : 180,
      easing: visible
        ? Easing.bezier(0.22, 1, 0.36, 1)
        : Easing.in(Easing.cubic),
      useNativeDriver: true,
    }).start();
  }, [visible, showAnim]);

  if (photos.length === 0) return null;

  const handleIn = () => {
    Animated.spring(pullIn, {
      toValue: 1,
      useNativeDriver: true,
      speed: 36,
      bounciness: 4,
    }).start();
  };

  const handleOut = () => {
    Animated.spring(pullIn, {
      toValue: 0,
      useNativeDriver: true,
      friction: 6,
      tension: 160,
    }).start();
  };

  return (
    <Animated.View
      pointerEvents={visible ? 'box-none' : 'none'}
      style={[
        styles.anchor,
        {
          opacity: showAnim,
          transform: [
            {
              translateX: Animated.add(
                showAnim.interpolate({
                  inputRange: [0, 1],
                  outputRange: [96, 0],
                }),
                pullIn.interpolate({
                  inputRange: [0, 1],
                  outputRange: [0, -18],
                })
              ),
            },
            {
              rotate: pullIn.interpolate({
                inputRange: [0, 1],
                outputRange: ['0deg', '4deg'],
              }),
            },
          ],
        },
      ]}
    >
      <Pressable
        onPressIn={handleIn}
        onPressOut={handleOut}
        onPress={() => {
          Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
          onPress();
        }}
        style={styles.stackBox}
      >
        {/* Back card 2 (fanned deep right/top) */}
        {topThree[2] && (
          <View
            style={[
              styles.miniCard,
              styles.cardBack2,
              { backgroundColor: frameBg, borderColor: frameBorder, borderRadius: frameRadius },
            ]}
          >
            <EntryVisual
              entry={topThree[2]}
              style={styles.miniImg}
              emojiSize={30}
            />
          </View>
        )}

        {/* Back card 1 (fanned left/tilted) */}
        {topThree[1] && (
          <View
            style={[
              styles.miniCard,
              styles.cardBack1,
              { backgroundColor: frameBg, borderColor: frameBorder, borderRadius: frameRadius },
            ]}
          >
            <EntryVisual
              entry={topThree[1]}
              style={styles.miniImg}
              emojiSize={34}
            />
          </View>
        )}

        {/* Front peeking Instant print */}
        <View
          style={[
            styles.miniCard,
            styles.cardFront,
            { backgroundColor: frameBg, borderColor: frameBorder, borderRadius: frameRadius },
          ]}
        >
          <EntryVisual
            entry={topThree[0]}
            style={styles.miniImg}
            emojiSize={40}
          />
          <View
            style={[
              styles.countBadge,
              { backgroundColor: lp.accent, borderColor: lp.isDark ? 'rgba(255,255,255,0.3)' : '#FFFFFF' },
            ]}
          >
            <Text style={[styles.countTxt, { color: lp.onAccent }]}>
              {String(photos.length).padStart(2, '0')}
            </Text>
          </View>
        </View>
      </Pressable>
    </Animated.View>
  );
};

const styles = StyleSheet.create({
  anchor: {
    position: 'absolute',
    right: -46, // tucked sleekly off right edge so card icons & kcal remain legible
    bottom: Platform.OS === 'ios' ? 98 : 80,
    zIndex: 40,
    transform: [{ scale: 0.78 }],
  },
  stackBox: {
    width: 112,
    height: 112,
    alignItems: 'center',
    justifyContent: 'center',
  },
  miniCard: {
    position: 'absolute',
    width: 92,
    height: 92,
    borderRadius: 20,
    backgroundColor: COLORS.surface,
    borderWidth: 2,
    borderColor: COLORS.ink,
    padding: 4,
    overflow: 'hidden',
  },
  cardBack2: {
    transform: [{ rotate: '9deg' }, { translateX: 6 }, { translateY: -12 }],
    opacity: 0.9,
  },
  cardBack1: {
    transform: [{ rotate: '-18deg' }, { translateX: -12 }, { translateY: -6 }],
    opacity: 0.97,
  },
  cardFront: {
    transform: [{ rotate: '-8deg' }],
    shadowColor: '#111111',
    shadowOffset: { width: -3, height: 5 },
    shadowOpacity: 0.3,
    shadowRadius: 0,
    elevation: 9,
  },
  miniImg: {
    width: '100%',
    height: '100%',
    borderRadius: 15,
  },
  countBadge: {
    position: 'absolute',
    top: 7,
    left: 7,
    backgroundColor: COLORS.darkPlate,
    borderWidth: 1.5,
    borderColor: COLORS.volt,
    borderRadius: 7,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  countTxt: {
    fontFamily: MONO,
    fontSize: 10,
    color: COLORS.volt,
  },
});
