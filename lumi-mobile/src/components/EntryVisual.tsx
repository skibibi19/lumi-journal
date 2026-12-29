import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  StyleSheet,
  Text,
  View,
  type ImageStyle,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import type { LogEntry } from '../types';
import { MEAL_META, MOOD_META, SPORT_META } from '../types';
import { useTheme } from '../theme';

interface EntryVisualProps {
  entry: LogEntry;
  style?: StyleProp<ImageStyle>;
  emojiSize?: number;
}

/**
 * Resilient photo renderer:
 * - Shows theme-matched loading spinner while remote images stream in.
 * - Automatically retries once with a cache-buster on transient network hiccup.
 * - Never leaves a blank #F2F2F7 gray rectangle: falls back cleanly to the entry's
 *   accent visual + subtle broken-image indicator if an old/offline URI fails.
 */
export const EntryVisual: React.FC<EntryVisualProps> = ({
  entry,
  style,
  emojiSize = 36,
}) => {
  const { theme } = useTheme();
  const tc = theme.colors;
  const [loading, setLoading] = useState(Boolean(entry.photoUri));
  const [retryCount, setRetryCount] = useState(0);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setLoading(Boolean(entry.photoUri));
    setRetryCount(0);
    setFailed(false);
  }, [entry.photoUri]);

  const c1 = entry.accentBg1 ?? (entry.type === 'meal' ? '#FFF4EE' : entry.type === 'workout' ? '#EBF3FF' : '#EBF3FF');
  const c2 = entry.accentBg2 ?? (entry.type === 'meal' ? '#FFE2CE' : entry.type === 'workout' ? '#D9E8FF' : '#D9E8FF');
  const emoji =
    entry.accentEmoji ??
    (entry.type === 'meal'
      ? MEAL_META[entry.mealCategory ?? 'snack'].icon
      : entry.type === 'workout'
        ? SPORT_META[entry.workout?.sport ?? 'other'].icon
        : entry.mood
          ? MOOD_META[entry.mood].emoji
          : '📷');

  if (entry.photoUri && !failed) {
    const isHttp = /^https?:\/\//i.test(entry.photoUri);
    const resolvedUri =
      isHttp && retryCount > 0
        ? `${entry.photoUri}${entry.photoUri.includes('?') ? '&' : '?'}r=${retryCount}`
        : entry.photoUri;

    return (
      <View style={[styles.base as ViewStyle, { backgroundColor: tc.surfaceAlt }, style as StyleProp<ViewStyle>]}>
        <Image
          source={{ uri: resolvedUri, ...(isHttp ? { cache: 'default' } : {}) }}
          style={styles.fill}
          resizeMode="cover"
          onLoadStart={() => setLoading(true)}
          onLoadEnd={() => setLoading(false)}
          onError={() => {
            if (isHttp && retryCount < 1) {
              setRetryCount(1);
            } else {
              setLoading(false);
              setFailed(true);
            }
          }}
        />
        {loading && (
          <View style={[styles.overlay, { backgroundColor: tc.surfaceAlt }]}>
            <ActivityIndicator size="small" color={tc.inkSecondary} />
          </View>
        )}
      </View>
    );
  }

  return (
    <LinearGradient
      colors={theme.isDark ? [tc.surfaceAlt, tc.darkPlate] : [c1, c2]}
      start={{ x: 0, y: 0 }}
      end={{ x: 1, y: 1 }}
      style={[styles.base as ViewStyle, styles.center, style as StyleProp<ViewStyle>]}
    >
      <View style={[styles.glow, theme.isDark && { backgroundColor: 'rgba(255,255,255,0.06)' }]} />
      <Text style={{ fontSize: emojiSize }}>{emoji}</Text>
      {failed && (
        <View style={[styles.retryBadge, { backgroundColor: tc.darkPlate, borderColor: tc.volt }]}>
          <Ionicons name="cloud-offline-outline" size={11} color={tc.volt} />
        </View>
      )}
    </LinearGradient>
  );
};

const styles = StyleSheet.create({
  base: {
    overflow: 'hidden',
    position: 'relative',
  },
  fill: {
    width: '100%',
    height: '100%',
  },
  overlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: 'center',
    justifyContent: 'center',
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
  retryBadge: {
    position: 'absolute',
    bottom: 5,
    right: 5,
    width: 18,
    height: 18,
    borderRadius: 9,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
