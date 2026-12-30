import React, { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  Platform,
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
 * Global in-memory cache of URIs that have already decoded cleanly in this session.
 * Prevents iOS RCTImage from showing stuck loading spinners when switching between
 * the 7 UI layouts (where old <EntryVisual> unmounts and new <EntryVisual> mounts).
 */
const MAX_LOADED_URI_CACHE = 250;
const loadedUriCache = new Set<string>();
function rememberLoadedUri(uri: string) {
  if (loadedUriCache.has(uri)) return;
  if (loadedUriCache.size >= MAX_LOADED_URI_CACHE) {
    const first = loadedUriCache.values().next().value;
    if (first) loadedUriCache.delete(first);
  }
  loadedUriCache.add(uri);
}

/**
 * Ultra-resilient photo renderer:
 * - Instant 0ms display when URI is already in loadedUriCache (layout switches never reload/blank!).
 * - Never blocks the image behind an opaque stuck spinner (3.5s safety watchdog + non-blocking indicator).
 * - Automatically retries once with cache-buster on transient network hiccup.
 * - Cleanly falls back to accent gradient + offline badge if offline/expired.
 */
const EntryVisualInner: React.FC<EntryVisualProps> = ({
  entry,
  style,
  emojiSize = 36,
}) => {
  const { theme } = useTheme();
  const tc = theme.colors;

  const baseUri = entry.photoUri;
  const isHttp = Boolean(baseUri && /^https?:\/\//i.test(baseUri));

  const [retryCount, setRetryCount] = useState(0);
  const [failed, setFailed] = useState(false);

  const resolvedUri =
    baseUri && isHttp && retryCount > 0
      ? `${baseUri}${baseUri.includes('?') ? '&' : '?'}r=${retryCount}`
      : baseUri;

  const alreadyLoaded = Boolean(resolvedUri && loadedUriCache.has(resolvedUri));
  const [loading, setLoading] = useState(Boolean(resolvedUri && !alreadyLoaded));
  const prevUriRef = useRef<string | undefined>(baseUri);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    if (prevUriRef.current !== baseUri) {
      prevUriRef.current = baseUri;
      setRetryCount(0);
      setFailed(false);
      setLoading(Boolean(baseUri && !loadedUriCache.has(baseUri)));
    } else if (resolvedUri && loadedUriCache.has(resolvedUri)) {
      setLoading(false);
    }
  }, [baseUri, resolvedUri]);

  // Safety watchdog: never let a spinner obscure a cached/loaded photo forever on iOS!
  useEffect(() => {
    if (!loading || !resolvedUri || failed) return;
    const timer = setTimeout(() => {
      if (mountedRef.current) setLoading(false);
    }, 3200);
    return () => clearTimeout(timer);
  }, [loading, resolvedUri, failed]);

  const c1 = entry.accentBg1 ?? (entry.type === 'meal' ? '#FFF0E6' : '#E6F0FF');
  const c2 = entry.accentBg2 ?? (entry.type === 'meal' ? '#FFD7BE' : '#CBE0FF');
  const emoji =
    entry.accentEmoji ??
    (entry.type === 'meal'
      ? MEAL_META[entry.mealCategory ?? 'snack'].icon
      : entry.type === 'workout'
        ? SPORT_META[entry.workout?.sport ?? 'other'].icon
        : entry.mood
          ? MOOD_META[entry.mood].emoji
          : '📷');

  if (resolvedUri && !failed) {
    return (
      <View
        style={[
          styles.base as ViewStyle,
          { backgroundColor: tc.surfaceAlt },
          style as StyleProp<ViewStyle>,
        ]}
      >
        <Image
          key={resolvedUri}
          source={
            Platform.OS === 'ios' && isHttp
              ? { uri: resolvedUri, cache: 'force-cache' }
              : { uri: resolvedUri }
          }
          style={styles.fill}
          resizeMode="cover"
          fadeDuration={0}
          onLoad={() => {
            rememberLoadedUri(resolvedUri);
            if (baseUri) rememberLoadedUri(baseUri);
            if (mountedRef.current) {
              setLoading(false);
              setFailed(false);
            }
          }}
          onLoadEnd={() => {
            if (mountedRef.current) setLoading(false);
          }}
          onError={() => {
            if (isHttp && retryCount < 1) {
              if (mountedRef.current) {
                setRetryCount(1);
                setLoading(true);
              }
            } else {
              if (mountedRef.current) {
                setLoading(false);
                setFailed(true);
              }
            }
          }}
        />
        {loading && (
          <View pointerEvents="none" style={styles.spinnerCorner}>
            <View style={styles.spinnerPill}>
              <ActivityIndicator size="small" color="#FFFFFF" />
            </View>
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

export const EntryVisual = React.memo(
  EntryVisualInner,
  (prev, next) =>
    prev.entry.id === next.entry.id &&
    prev.entry.photoUri === next.entry.photoUri &&
    prev.entry.type === next.entry.type &&
    prev.entry.mealCategory === next.entry.mealCategory &&
    prev.entry.accentEmoji === next.entry.accentEmoji &&
    prev.entry.accentBg1 === next.entry.accentBg1 &&
    prev.entry.accentBg2 === next.entry.accentBg2 &&
    prev.emojiSize === next.emojiSize &&
    prev.style === next.style
);

const styles = StyleSheet.create({
  base: {
    overflow: 'hidden',
    position: 'relative',
  },
  fill: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    width: '100%',
    height: '100%',
  },
  spinnerCorner: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
  spinnerPill: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: 'rgba(15,17,22,0.55)',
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
