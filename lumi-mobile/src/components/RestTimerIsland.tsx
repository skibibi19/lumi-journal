import React, { useEffect, useRef, useState } from 'react';
import {
  Animated,
  AppState,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import * as Haptics from 'expo-haptics';
import { Ionicons } from '@expo/vector-icons';
import { EXIT_EASE, SMOOTH_EASE, useReducedMotion } from './AppleMotion';
import { playSound } from '../lib/soundEngine';
import {
  cancelRestTimerNotification,
  scheduleRestTimerNotification,
} from '../lib/notificationGuardian';
import { MONO, SANS_BOLD } from '../theme';
import { useLayout } from '../lib/layoutContext';

export interface RestTimerStartPayload {
  seconds: number;
  label?: string;
  isPR?: boolean;
}

type Listener = (payload: RestTimerStartPayload | null) => void;
const listeners = new Set<Listener>();

/** Trigger the floating Dynamic-Island Rest Timer from anywhere with zero parent re-renders. */
export function startGlobalRestTimer(payload: RestTimerStartPayload) {
  listeners.forEach((fn) => fn(payload));
}

export function stopGlobalRestTimer() {
  listeners.forEach((fn) => fn(null));
}

function formatClock(sec: number): string {
  const s = Math.max(0, Math.ceil(sec));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
}

export const RestTimerIsland: React.FC = () => {
  const lp = useLayout();
  const reduced = useReducedMotion();
  const [active, setActive] = useState(false);
  const [label, setLabel] = useState('');
  const [isPR, setIsPR] = useState(false);
  const [totalSec, setTotalSec] = useState(90);
  const [leftSec, setLeftSec] = useState(0);

  const endMsRef = useRef(0);
  const anim = useRef(new Animated.Value(0)).current;
  const widthRef = useRef(180);

  const showIsland = () => {
    if (reduced) {
      anim.setValue(1);
      return;
    }
    Animated.timing(anim, {
      toValue: 1,
      duration: 240,
      easing: SMOOTH_EASE,
      useNativeDriver: true,
    }).start();
  };

  const hideIsland = (cb?: () => void) => {
    if (reduced) {
      anim.setValue(0);
      cb?.();
      return;
    }
    Animated.timing(anim, {
      toValue: 0,
      duration: 160,
      easing: EXIT_EASE,
      useNativeDriver: true,
    }).start(() => cb?.());
  };

  useEffect(() => {
    const handler: Listener = (payload) => {
      if (!payload || payload.seconds <= 0) {
        endMsRef.current = 0;
        cancelRestTimerNotification();
        hideIsland(() => setActive(false));
        return;
      }
      const dur = Math.max(10, Math.round(payload.seconds));
      endMsRef.current = Date.now() + dur * 1000;
      setTotalSec(dur);
      setLeftSec(dur);
      setLabel(payload.label ?? 'Nghỉ giữa hiệp');
      setIsPR(Boolean(payload.isPR));
      setActive(true);
      showIsland();
      scheduleRestTimerNotification(dur, payload.label ?? '');
    };
    listeners.add(handler);
    return () => {
      listeners.delete(handler);
    };
  }, [reduced]);

  // Wall-clock Date.now() diff so screen lock NEVER freezes or drifts the countdown!
  useEffect(() => {
    if (!active) return;
    const syncRemaining = () => {
      const remMs = endMsRef.current - Date.now();
      if (remMs <= 0) {
        endMsRef.current = 0;
        setLeftSec(0);
        cancelRestTimerNotification();
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
        playSound('success');
        setTimeout(() => {
          hideIsland(() => setActive(false));
        }, 650);
      } else {
        setLeftSec(Math.ceil(remMs / 1000));
      }
    };

    const id = setInterval(syncRemaining, 300);
    const sub = AppState.addEventListener('change', (st) => {
      if (st === 'active') syncRemaining();
    });
    return () => {
      clearInterval(id);
      sub.remove();
    };
  }, [active]);

  if (!active) return null;

  const ratio = Math.max(0, Math.min(1, leftSec / Math.max(1, totalSec)));

  const addSeconds = (delta: number) => {
    Haptics.selectionAsync();
    playSound('tap');
    const nextEnd = Math.max(Date.now() + 5000, endMsRef.current + delta * 1000);
    endMsRef.current = nextEnd;
    const nextLeft = Math.ceil((nextEnd - Date.now()) / 1000);
    setTotalSec((t) => Math.max(t, nextLeft));
    setLeftSec(nextLeft);
    scheduleRestTimerNotification(nextLeft, label);
  };

  return (
    <Animated.View
      pointerEvents="box-none"
      style={[
        styles.wrap,
        {
          opacity: anim,
          transform: [
            {
              translateY: anim.interpolate({
                inputRange: [0, 1],
                outputRange: [-32, 0],
              }),
            },
            {
              scale: anim.interpolate({
                inputRange: [0, 1],
                outputRange: [0.91, 1],
              }),
            },
          ],
        },
      ]}
    >
      <View
        onLayout={(e) => {
          widthRef.current = e.nativeEvent.layout.width;
        }}
        style={[
          styles.capsule,
          {
            borderColor: isPR ? '#D4FF00' : lp.accent2,
          },
        ]}
      >
        {/* Subtle bottom GPU progress bar */}
        <View style={styles.progTrack}>
          <View
            style={[
              styles.progFill,
              {
                width: `${Math.round(ratio * 100)}%`,
                backgroundColor: leftSec === 0 ? '#4ADE80' : isPR ? '#D4FF00' : lp.accent2,
              },
            ]}
          />
        </View>

        <View style={styles.leftRow}>
          <View
            style={[
              styles.dot,
              { backgroundColor: leftSec === 0 ? '#4ADE80' : isPR ? '#D4FF00' : lp.accent2 },
            ]}
          />
          <Text style={styles.clock}>
            {leftSec === 0 ? 'XONG!' : formatClock(leftSec)}
          </Text>
          <Text style={styles.lbl} numberOfLines={1}>
            {isPR ? '★ NEW PR · ' : ''}
            {label}
          </Text>
        </View>

        <View style={styles.btnRow}>
          <Pressable onPress={() => addSeconds(-15)} style={styles.chip} hitSlop={6}>
            <Text style={styles.chipTxt}>-15s</Text>
          </Pressable>
          <Pressable onPress={() => addSeconds(30)} style={styles.chip} hitSlop={6}>
            <Text style={styles.chipTxt}>+30s</Text>
          </Pressable>
          <Pressable
            onPress={() => {
              Haptics.selectionAsync();
              stopGlobalRestTimer();
            }}
            style={[styles.chip, styles.closeChip]}
            hitSlop={6}
          >
            <Ionicons name="close" size={13} color="#FFFFFF" />
          </Pressable>
        </View>
      </View>
    </Animated.View>
  );
};

const styles = StyleSheet.create({
  wrap: {
    position: 'absolute',
    top: 56,
    left: 14,
    right: 14,
    alignItems: 'center',
    zIndex: 60,
  },
  capsule: {
    width: '100%',
    maxWidth: 396,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    backgroundColor: 'rgba(10,12,18,0.95)',
    borderWidth: 1.2,
    borderRadius: 999,
    paddingHorizontal: 13,
    paddingVertical: 9,
    overflow: 'hidden',
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.45,
    shadowRadius: 16,
    elevation: 12,
  },
  progTrack: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    height: 2.5,
    backgroundColor: 'rgba(255,255,255,0.1)',
  },
  progFill: {
    height: '100%',
  },
  leftRow: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    minWidth: 0,
  },
  dot: {
    width: 7,
    height: 7,
    borderRadius: 3.5,
  },
  clock: {
    fontFamily: MONO,
    fontSize: 14.5,
    color: '#FFFFFF',
    fontVariant: ['tabular-nums'],
  },
  lbl: {
    flex: 1,
    fontFamily: SANS_BOLD,
    fontSize: 11.5,
    color: 'rgba(255,255,255,0.78)',
  },
  btnRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  chip: {
    paddingHorizontal: 8,
    paddingVertical: 4.5,
    borderRadius: 999,
    backgroundColor: 'rgba(255,255,255,0.12)',
  },
  closeChip: {
    paddingHorizontal: 6,
    backgroundColor: 'rgba(239,68,68,0.28)',
  },
  chipTxt: {
    fontFamily: MONO,
    fontSize: 9.5,
    color: '#FFFFFF',
  },
});
