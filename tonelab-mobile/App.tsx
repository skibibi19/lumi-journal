import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Animated,
  AppState,
  Easing,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider, SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import {
  useFonts,
  BeVietnamPro_400Regular,
  BeVietnamPro_500Medium,
  BeVietnamPro_600SemiBold,
  BeVietnamPro_700Bold,
  BeVietnamPro_800ExtraBold,
  BeVietnamPro_900Black,
} from '@expo-google-fonts/be-vietnam-pro';
import {
  JetBrainsMono_500Medium,
  JetBrainsMono_700Bold,
} from '@expo-google-fonts/jetbrains-mono';
import { COLORS, FONTS } from './src/theme';
import type {
  AppSettings,
  EarMode,
  EarStats,
  PitchFrame,
  SongItem,
  TabId,
} from './src/types';
import { DEFAULT_EAR_STATS, DEFAULT_SETTINGS, storage } from './src/lib/storage';
import { SEED_SONGS } from './src/lib/seedSongs';
import { ToneDSP } from './modules/tone-dsp';
import { KeySwitchDock, LiveBlink } from './src/components/HardwareUI';
import { TunerScreen } from './src/screens/TunerScreen';
import { TheoryScreen } from './src/screens/TheoryScreen';
import { EarTrainingScreen } from './src/screens/EarTrainingScreen';
import { SongsScreen } from './src/screens/SongsScreen';
import { StudioLabScreen } from './src/screens/StudioLabScreen';

const MAX_HISTORY = 64;

function ToneLabShell() {
  const insets = useSafeAreaInsets();
  const [ready, setReady] = useState(false);
  const [activeTab, setActiveTab] = useState<TabId>('tuner');

  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS);
  const [songs, setSongs] = useState<SongItem[]>(SEED_SONGS);
  const [earStats, setEarStats] = useState<EarStats>(DEFAULT_EAR_STATS);
  const [completedLessons, setCompletedLessons] = useState<string[]>([]);

  const [isListening, setIsListening] = useState(false);
  const [pitch, setPitch] = useState<PitchFrame | null>(null);
  const [pitchHistory, setPitchHistory] = useState<(number | null)[]>(
    () => new Array(MAX_HISTORY).fill(null)
  );
  const [audioError, setAudioError] = useState<string | null>(null);

  const tabAnim = useRef(new Animated.Value(1)).current;

  const [fontsLoaded] = useFonts({
    ...Ionicons.font,
    BeVietnamPro_400Regular,
    BeVietnamPro_500Medium,
    BeVietnamPro_600SemiBold,
    BeVietnamPro_700Bold,
    BeVietnamPro_800ExtraBold,
    BeVietnamPro_900Black,
    JetBrainsMono_500Medium,
    JetBrainsMono_700Bold,
  });

  // Load persisted data
  useEffect(() => {
    (async () => {
      try {
        const [st, sg, es, cl] = await Promise.all([
          storage.getSettings(),
          storage.getSongs(),
          storage.getEarStats(),
          storage.getCompletedLessons(),
        ]);
        setSettings(st);
        setSongs(sg);
        setEarStats(es);
        setCompletedLessons(cl);
        ToneDSP.updateConfig({
          a4Hz: st.a4Hz,
          noiseGateRms: st.noiseGateRms,
          minClarity: st.minClarity,
        });
      } finally {
        setReady(true);
      }
    })();
  }, []);

  // Subscribe to native / web DSP events
  useEffect(() => {
    const unsubPitch = ToneDSP.addPitchListener((frame) => {
      setPitch(frame);
      setPitchHistory((prev) => {
        const nextVal = frame.frequency > 0 ? frame.midi : null;
        if (prev.length >= MAX_HISTORY) {
          return [...prev.slice(1), nextVal];
        }
        return [...prev, nextVal];
      });
    });

    const unsubErr = ToneDSP.addErrorListener((err) => {
      setAudioError(err.message);
      setIsListening(false);
    });

    return () => {
      unsubPitch();
      unsubErr();
      ToneDSP.stopListening();
    };
  }, []);

  // Pause mic when backgrounded
  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      if (state !== 'active' && isListening) {
        ToneDSP.stopListening();
        setIsListening(false);
      }
    });
    return () => sub.remove();
  }, [isListening]);

  const handleToggleListen = useCallback(async () => {
    setAudioError(null);
    if (isListening) {
      ToneDSP.stopListening();
      setIsListening(false);
      setPitch(null);
      return;
    }

    if (!ToneDSP.isNativeAvailable && !ToneDSP.isWebAudioAvailable) {
      setAudioError(
        'Chế độ Expo Go chưa có module native ToneDSP. Hãy build file IPA (GitHub Actions) rồi cài bằng iloader để dùng micro realtime!'
      );
      return;
    }

    const granted = await ToneDSP.requestMicPermission();
    if (!granted) {
      setAudioError('Bạn chưa cấp quyền micro. Vào Cài đặt iPhone → ToneLab → bật Micro.');
      return;
    }

    try {
      const ok = await ToneDSP.startListening({
        a4Hz: settings.a4Hz,
        noiseGateRms: settings.noiseGateRms,
        minClarity: settings.minClarity,
        minFreq: 55,
        maxFreq: 1400,
      });
      if (ok) {
        setIsListening(true);
      } else {
        setAudioError('Không thể mở micro trên thiết bị này.');
      }
    } catch (err) {
      setAudioError(err instanceof Error ? err.message : 'Lỗi khởi động AVAudioEngine.');
    }
  }, [isListening, settings]);

  const handleSwitchTab = (tab: TabId) => {
    if (tab === activeTab) return;
    setActiveTab(tab);
    tabAnim.setValue(0);
    Animated.timing(tabAnim, {
      toValue: 1,
      duration: 210,
      easing: Easing.out(Easing.poly(4)),
      useNativeDriver: true,
    }).start();
  };

  const handleUpdateSettings = async (next: AppSettings) => {
    setSettings(next);
    ToneDSP.updateConfig({
      a4Hz: next.a4Hz,
      noiseGateRms: next.noiseGateRms,
      minClarity: next.minClarity,
    });
    await storage.saveSettings(next);
  };

  const handleSaveSongs = async (next: SongItem[]) => {
    setSongs(next);
    await storage.saveSongs(next);
  };

  const handleRecordEarResult = async (mode: EarMode, correct: boolean) => {
    const nextStreak = correct ? earStats.currentStreak + 1 : 0;
    const prevMode = earStats.byMode[mode] ?? { answered: 0, correct: 0 };
    const nextStats: EarStats = {
      totalAnswered: earStats.totalAnswered + 1,
      totalCorrect: earStats.totalCorrect + (correct ? 1 : 0),
      currentStreak: nextStreak,
      bestStreak: Math.max(earStats.bestStreak, nextStreak),
      byMode: {
        ...earStats.byMode,
        [mode]: {
          answered: prevMode.answered + 1,
          correct: prevMode.correct + (correct ? 1 : 0),
        },
      },
    };
    setEarStats(nextStats);
    await storage.saveEarStats(nextStats);
  };

  const handleCompleteLesson = async (lessonId: string) => {
    if (completedLessons.includes(lessonId)) return;
    const next = [...completedLessons, lessonId];
    setCompletedLessons(next);
    await storage.saveCompletedLessons(next);
  };

  if (!ready || !fontsLoaded) {
    return (
      <View style={styles.loadingWrap}>
        <StatusBar style="light" />
        <ActivityIndicator size="large" color={COLORS.volt} />
        <Text style={styles.loadingText}>TL-01 // INITIALIZING AUDIO ENGINE...</Text>
      </View>
    );
  }

  const translateY = tabAnim.interpolate({ inputRange: [0, 1], outputRange: [8, 0] });

  return (
    <SafeAreaView style={styles.root} edges={['top', 'left', 'right']}>
      <StatusBar style="dark" />

      {/* Top Anodized Brand Strip */}
      <View style={styles.topStrip}>
        <View style={styles.brandLeft}>
          <View style={styles.brandMark} />
          <Text style={styles.brandText}>TL-01 // TONELAB</Text>
        </View>
        <Pressable onPress={handleToggleListen} style={styles.micBadge}>
          <LiveBlink active={isListening} color={COLORS.signal} size={7} />
          <Text style={styles.micBadgeText}>{isListening ? 'MIC ON' : 'MIC OFF'}</Text>
        </Pressable>
      </View>

      {/* Active Screen */}
      <Animated.View
        style={{
          flex: 1,
          opacity: tabAnim,
          transform: [{ translateY }],
        }}
      >
        {activeTab === 'tuner' && (
          <TunerScreen
            isListening={isListening}
            onToggleListen={handleToggleListen}
            pitch={pitch}
            pitchHistory={pitchHistory}
            settings={settings}
            audioError={audioError}
          />
        )}
        {activeTab === 'theory' && (
          <TheoryScreen
            isListening={isListening}
            onToggleListen={handleToggleListen}
            pitch={pitch}
            settings={settings}
            completedLessons={completedLessons}
            onCompleteLesson={handleCompleteLesson}
          />
        )}
        {activeTab === 'ear' && (
          <EarTrainingScreen
            settings={settings}
            stats={earStats}
            onRecordResult={handleRecordEarResult}
          />
        )}
        {activeTab === 'songs' && (
          <SongsScreen songs={songs} onSaveSongs={handleSaveSongs} />
        )}
        {activeTab === 'lab' && (
          <StudioLabScreen
            settings={settings}
            onUpdateSettings={handleUpdateSettings}
          />
        )}
      </Animated.View>

      {/* Mechanical Bottom Dock */}
      <KeySwitchDock
        activeTab={activeTab}
        onSelect={handleSwitchTab}
        bottomInset={insets.bottom}
      />
    </SafeAreaView>
  );
}

export default function App() {
  return (
    <SafeAreaProvider>
      <ToneLabShell />
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: COLORS.bg,
  },
  loadingWrap: {
    flex: 1,
    backgroundColor: COLORS.darkPlate,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 14,
  },
  loadingText: {
    fontFamily: FONTS.monoBold,
    fontSize: 11,
    letterSpacing: 1.2,
    color: COLORS.bg,
  },
  topStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderBottomWidth: 1.5,
    borderBottomColor: COLORS.ink,
    backgroundColor: COLORS.surfaceAlt,
  },
  brandLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  brandMark: {
    width: 10,
    height: 10,
    borderRadius: 1,
    backgroundColor: COLORS.signal,
    borderWidth: 1,
    borderColor: COLORS.ink,
  },
  brandText: {
    fontFamily: FONTS.monoBold,
    fontSize: 10.5,
    letterSpacing: 1.3,
    color: COLORS.ink,
  },
  micBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderWidth: 1.2,
    borderColor: COLORS.ink,
    borderRadius: 2,
    backgroundColor: COLORS.darkPlate,
  },
  micBadgeText: {
    fontFamily: FONTS.monoBold,
    fontSize: 9,
    letterSpacing: 0.8,
    color: COLORS.bg,
  },
});
