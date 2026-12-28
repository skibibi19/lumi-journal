import React from 'react';
import { Image, StyleSheet, Text, View, type ImageStyle, type StyleProp, type ViewStyle } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import type { LogEntry } from '../types';
import { MEAL_META, MOOD_META } from '../types';

interface EntryVisualProps {
  entry: LogEntry;
  style?: StyleProp<ImageStyle>;
  emojiSize?: number;
}

export const EntryVisual: React.FC<EntryVisualProps> = ({
  entry,
  style,
  emojiSize = 36,
}) => {
  if (entry.photoUri) {
    return (
      <Image
        source={{ uri: entry.photoUri }}
        style={[styles.base, style]}
        resizeMode="cover"
      />
    );
  }

  const c1 = entry.accentBg1 ?? (entry.type === 'meal' ? '#FFF4EE' : '#EBF3FF');
  const c2 = entry.accentBg2 ?? (entry.type === 'meal' ? '#FFE2CE' : '#D9E8FF');
  const emoji =
    entry.accentEmoji ??
    (entry.type === 'meal'
      ? MEAL_META[entry.mealCategory ?? 'snack'].icon
      : entry.mood
        ? MOOD_META[entry.mood].emoji
        : '📷');

  return (
    <LinearGradient
      colors={[c1, c2]}
      start={{ x: 0, y: 0 }}
      end={{ x: 1, y: 1 }}
      style={[styles.base as ViewStyle, styles.center, style as StyleProp<ViewStyle>]}
    >
      <View style={styles.glow} />
      <Text style={{ fontSize: emojiSize }}>{emoji}</Text>
    </LinearGradient>
  );
};

const styles = StyleSheet.create({
  base: {
    overflow: 'hidden',
    backgroundColor: '#F2F2F7',
  },
  center: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  glow: {
    position: 'absolute',
    width: '65%',
    height: '65%',
    borderRadius: 999,
    backgroundColor: 'rgba(255,255,255,0.38)',
    top: '-18%',
    right: '-18%',
  },
});
