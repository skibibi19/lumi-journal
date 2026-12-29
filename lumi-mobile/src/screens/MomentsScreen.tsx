import React, { useEffect, useRef, useState } from 'react';
import {
  Alert,
  Animated,
  Dimensions,
  Easing,
  Modal,
  PanResponder,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import * as Haptics from 'expo-haptics';
import { Ionicons } from '@expo/vector-icons';
import { MOOD_META, SPORT_META, type EntryType, type LogEntry } from '../types';
import { formatReadableDate, formatTime } from '../lib/dateUtils';
import { COLORS, DISPLAY, MONO, SANS, SANS_BOLD, useTheme } from '../theme';
import { EntryVisual } from '../components/EntryVisual';
import { FadeSlideIn, SMOOTH_EASE, animateLayout } from '../components/AppleMotion';
import { TapeLabel } from '../components/ArtElements';
import { useLayout } from '../lib/layoutContext';
import { LayoutPaperShell, LayoutScreenHeader } from '../components/LayoutPrimitives';

interface MomentsScreenProps {
  entries: LogEntry[];
  onOpenCapture: (type: EntryType) => void;
  onDeleteEntry: (id: string) => void;
}

const getScreenW = () => Math.min(Dimensions.get('window').width, 430);
const STACK_WIDTH = getScreenW() - 40;
const SWIPE_THRESHOLD = 78;

function buildMacroStamp(item: LogEntry): string | null {
  if (item.type === 'workout' && item.workout) {
    const w = item.workout;
    const parts = [
      SPORT_META[w.sport].short,
      `+${w.caloriesBurned} KCAL`,
      w.pace ?? '',
      w.avgHr ? `${w.avgHr} BPM` : '',
    ].filter(Boolean);
    return parts.join(' · ');
  }
  if (item.type !== 'meal') return null;
  const kcal = item.calories ?? 0;
  if (item.macros) {
    return `${kcal} KCAL · P${item.macros.protein} C${item.macros.carbs} F${item.macros.fat}`;
  }
  return `${kcal} KCAL`;
}

export const MomentsScreen: React.FC<MomentsScreenProps> = ({
  entries,
  onOpenCapture,
  onDeleteEntry,
}) => {
  const { theme } = useTheme();
  const lp = useLayout();
  const tc = theme.colors;
  const [viewMode, setViewMode] = useState<'stack' | 'grid'>('stack');
  const [filter, setFilter] = useState<'all' | 'moment' | 'meal' | 'workout'>('all');
  const [currentIdx, setCurrentIdx] = useState(0);
  const [active, setActive] = useState<LogEntry | null>(null);
  const [modalVisible, setModalVisible] = useState(false);
  const [stackDragging, setStackDragging] = useState(false);

  const drag = useRef(new Animated.ValueXY()).current;
  const cardOpacity = useRef(new Animated.Value(1)).current;
  const popAnim = useRef(new Animated.Value(0)).current;
  const isAnimating = useRef(false);

  const items = entries
    .filter((e) => e.type === 'workout' || Boolean(e.photoUri || e.accentEmoji))
    .filter((e) => (filter === 'all' ? true : e.type === filter))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

  const safeIdx = items.length > 0 ? currentIdx % items.length : 0;

  useEffect(() => {
    setCurrentIdx(0);
    drag.setValue({ x: 0, y: 0 });
    cardOpacity.setValue(1);
  }, [filter, drag, cardOpacity]);

  const openLightbox = (entry: LogEntry) => {
    Haptics.selectionAsync();
    setActive(entry);
    setModalVisible(true);
    popAnim.setValue(0);
    Animated.spring(popAnim, {
      toValue: 1,
      useNativeDriver: true,
      friction: 7.5,
      tension: 105,
    }).start();
  };

  const closeLightbox = () => {
    Animated.timing(popAnim, {
      toValue: 0,
      duration: 210,
      easing: Easing.in(Easing.cubic),
      useNativeDriver: true,
    }).start(() => {
      setModalVisible(false);
      setActive(null);
    });
  };

  const advanceNext = (exitDir: -1 | 1 = -1) => {
    if (isAnimating.current) return;
    if (items.length <= 1) {
      Animated.spring(drag, {
        toValue: { x: 0, y: 0 },
        useNativeDriver: true,
      }).start();
      return;
    }
    isAnimating.current = true;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);

    // Smoothly glide top card away while the next card rises smoothly beneath it
    Animated.parallel([
      Animated.timing(drag, {
        toValue: { x: exitDir * (getScreenW() + 140), y: 20 },
        duration: 330,
        easing: SMOOTH_EASE,
        useNativeDriver: true,
      }),
      Animated.timing(cardOpacity, {
        toValue: 0.15,
        duration: 290,
        easing: Easing.out(Easing.quad),
        useNativeDriver: true,
      }),
    ]).start(() => {
      setCurrentIdx((prev) => (prev + 1) % items.length);
      drag.setValue({ x: 0, y: 0 });
      cardOpacity.setValue(1);
      isAnimating.current = false;
    });
  };

  const advancePrev = () => {
    if (isAnimating.current) return;
    if (items.length <= 1) return;
    isAnimating.current = true;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);

    // Pull previous photo smoothly IN from the left arc onto the top of the stack
    setCurrentIdx((prev) => (prev - 1 + items.length) % items.length);
    drag.setValue({ x: -(getScreenW() + 80), y: -12 });
    cardOpacity.setValue(0.35);

    Animated.parallel([
      Animated.spring(drag, {
        toValue: { x: 0, y: 0 },
        useNativeDriver: true,
        friction: 8,
        tension: 65,
      }),
      Animated.timing(cardOpacity, {
        toValue: 1,
        duration: 280,
        easing: SMOOTH_EASE,
        useNativeDriver: true,
      }),
    ]).start(() => {
      isAnimating.current = false;
    });
  };

  const panResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => false,
      onMoveShouldSetPanResponderCapture: (_, g) =>
        !isAnimating.current &&
        Math.abs(g.dx) > 6 &&
        Math.abs(g.dx) > Math.abs(g.dy) * 1.25,
      onMoveShouldSetPanResponder: (_, g) =>
        !isAnimating.current &&
        Math.abs(g.dx) > 6 &&
        Math.abs(g.dx) > Math.abs(g.dy) * 1.25,
      onPanResponderGrant: () => {
        setStackDragging(true);
      },
      onPanResponderTerminationRequest: () => false,
      onPanResponderMove: (_, g) => {
        drag.setValue({ x: g.dx, y: g.dy * 0.14 });
      },
      onPanResponderRelease: (_, g) => {
        setStackDragging(false);
        if (Math.abs(g.dx) > SWIPE_THRESHOLD) {
          if (g.dx < 0) {
            advanceNext(-1);
          } else {
            advancePrev();
          }
        } else {
          Animated.spring(drag, {
            toValue: { x: 0, y: 0 },
            useNativeDriver: true,
            friction: 7,
            tension: 120,
          }).start();
        }
      },
      onPanResponderTerminate: () => {
        setStackDragging(false);
        Animated.spring(drag, {
          toValue: { x: 0, y: 0 },
          useNativeDriver: true,
        }).start();
      },
    })
  ).current;

  const dragProgress = drag.x.interpolate({
    inputRange: [-getScreenW() * 0.7, 0, getScreenW() * 0.7],
    outputRange: [1, 0, 1],
    extrapolate: 'clamp',
  });

  const visibleStack =
    items.length > 0
      ? [0, 1, 2]
          .filter((offset) => offset < items.length)
          .map((offset) => ({
            entry: items[(safeIdx + offset) % items.length],
            depth: offset,
            displayNumber: ((safeIdx + offset) % items.length) + 1,
          }))
          .reverse()
      : [];

  return (
    <ScrollView
      style={styles.root}
      contentContainerStyle={styles.content}
      showsVerticalScrollIndicator={false}
      scrollEnabled={!stackDragging}
    >
      <LayoutPaperShell>
        {/* Architecture-aware Header */}
        <LayoutScreenHeader
          eyebrow={lp.id === 'darkroom' ? '35MM // CONTACT SHEET' : lp.id === 'kinfolk' ? 'Lưu giữ hình ảnh' : 'INSTANT // LỊCH SỬ ẢNH'}
          title="Khoảnh khắc"
          accentColor={lp.accent3}
          right={
            <Pressable
              onPress={() => {
                Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
                onOpenCapture('moment');
              }}
              style={[
                styles.shootBtn,
                {
                  backgroundColor: lp.id === 'metro' ? '#FFFFFF' : lp.accent,
                  borderColor: lp.id === 'metro' ? 'transparent' : lp.border,
                  borderRadius: lp.buttonRadius,
                },
              ]}
            >
              <Ionicons
                name="aperture-outline"
                size={15}
                color={lp.id === 'metro' ? '#0030B4' : lp.onAccent}
              />
              <Text
                style={[
                  styles.shootTxt,
                  {
                    fontFamily: lp.monoFont,
                    color: lp.id === 'metro' ? '#0030B4' : lp.onAccent,
                  },
                ]}
              >
                {lp.id === 'kinfolk' ? 'Chụp' : 'CHỤP'}
              </Text>
            </Pressable>
          }
        />

      {/* Filter + View mode switch */}
      <View style={styles.toolbar}>
        <View style={styles.filterGroup}>
          {(
            [
              { key: 'all', label: 'Tất cả' },
              { key: 'moment', label: 'Ảnh' },
              { key: 'meal', label: 'Món' },
              { key: 'workout', label: 'Tập' },
            ] as const
          ).map((tab) => {
            const selected = filter === tab.key;
            return (
              <Pressable
                key={tab.key}
                onPress={() => {
                  Haptics.selectionAsync();
                  animateLayout();
                  setFilter(tab.key);
                }}
                style={[
                  styles.filterKey,
                  {
                    backgroundColor: selected ? lp.accent : lp.isPaperRoll ? '#ECEEE8' : lp.cardBg,
                    borderColor: selected ? lp.accent : lp.border,
                    borderRadius: lp.chipRadius,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.filterTxt,
                    { fontFamily: lp.boldFont, color: selected ? lp.onAccent : lp.ink },
                  ]}
                >
                  {tab.label}
                </Text>
              </Pressable>
            );
          })}
        </View>

        <View style={[styles.modeSwitch, { backgroundColor: lp.isPaperRoll ? '#ECEEE8' : lp.cardBg, borderColor: lp.border, borderRadius: lp.chipRadius }]}>
          <Pressable
            onPress={() => {
              Haptics.selectionAsync();
              animateLayout();
              setViewMode('stack');
            }}
            style={[
              styles.modeBtn,
              { borderRadius: lp.chipRadius },
              viewMode === 'stack' && { backgroundColor: lp.accent },
            ]}
          >
            <Ionicons
              name="layers-outline"
              size={15}
              color={viewMode === 'stack' ? lp.onAccent : lp.ink}
            />
          </Pressable>
          <Pressable
            onPress={() => {
              Haptics.selectionAsync();
              animateLayout();
              setViewMode('grid');
            }}
            style={[
              styles.modeBtn,
              { borderRadius: lp.chipRadius },
              viewMode === 'grid' && { backgroundColor: lp.accent },
            ]}
          >
            <Ionicons
              name="grid-outline"
              size={14}
              color={viewMode === 'grid' ? lp.onAccent : lp.ink}
            />
          </Pressable>
        </View>
      </View>

      {items.length === 0 ? (
        <View style={[styles.emptyBox, { backgroundColor: lp.surfaceAlt, borderColor: lp.border, borderRadius: lp.cardRadius }]}>
          <Text style={[styles.emptyCode, { fontFamily: lp.monoFont, color: lp.ink }]}>[ CHƯA CÓ ẢNH ]</Text>
          <Text style={[styles.emptySub, { fontFamily: lp.bodyFont, color: lp.muted }]}>Bấm CHỤP để tạo tấm Instant đầu tiên.</Text>
        </View>
      ) : viewMode === 'stack' ? (
        <View style={styles.stackSection}>
          {/* Interactive Stacked Instant Deck */}
          <View style={styles.stackStage}>
            {visibleStack.map(({ entry, depth, displayNumber }) => {
              const isTop = depth === 0;
              const macroStamp = buildMacroStamp(entry);

              const cardStyle = isTop
                ? {
                    zIndex: 30,
                    opacity: cardOpacity,
                    transform: [
                      { translateX: drag.x },
                      { translateY: drag.y },
                      {
                        rotate: drag.x.interpolate({
                          inputRange: [-260, 0, 260],
                          outputRange: ['-15deg', '0deg', '15deg'],
                          extrapolate: 'clamp',
                        }),
                      },
                    ],
                  }
                : depth === 1
                  ? {
                      zIndex: 20,
                      transform: [
                        {
                          scale: dragProgress.interpolate({
                            inputRange: [0, 1],
                            outputRange: [0.94, 1],
                          }),
                        },
                        {
                          translateY: dragProgress.interpolate({
                            inputRange: [0, 1],
                            outputRange: [16, 0],
                          }),
                        },
                        {
                          rotate: dragProgress.interpolate({
                            inputRange: [0, 1],
                            outputRange: ['-3.5deg', '0deg'],
                          }),
                        },
                      ],
                    }
                  : {
                      zIndex: 10,
                      transform: [
                        {
                          scale: dragProgress.interpolate({
                            inputRange: [0, 1],
                            outputRange: [0.88, 0.94],
                          }),
                        },
                        {
                          translateY: dragProgress.interpolate({
                            inputRange: [0, 1],
                            outputRange: [30, 16],
                          }),
                        },
                        { rotate: '3.2deg' },
                      ],
                    };

              return (
                <Animated.View
                  key={entry.id}
                  {...(isTop ? panResponder.panHandlers : {})}
                  style={[
                    styles.stackCard,
                    cardStyle,
                    {
                      backgroundColor: lp.isPaperRoll ? '#FFFFFF' : lp.isDark ? '#1A1C23' : '#FFFFFF',
                      borderColor: lp.border,
                      borderRadius: lp.cardRadius,
                      borderWidth: 1,
                    },
                  ]}
                >
                  <Pressable
                    onPress={() => isTop && openLightbox(entry)}
                    style={styles.instantFrameRow}
                  >
                    <View style={[styles.squareImgBox, { borderColor: lp.border, borderRadius: lp.innerRadius + 2 }]}>
                      <EntryVisual
                        entry={entry}
                        style={styles.squareImg}
                        emojiSize={74}
                      />

                      <View style={styles.expStamp}>
                        <Text style={[styles.expStampTxt, { fontFamily: lp.monoFont, color: lp.accent2 }]}>
                          {String(displayNumber).padStart(2, '0')} / {String(items.length).padStart(2, '0')}
                        </Text>
                      </View>

                      {entry.mood && (
                        <View style={styles.moodTag}>
                          <Text style={{ fontSize: 13 }}>{MOOD_META[entry.mood].emoji}</Text>
                        </View>
                      )}
                    </View>

                    {macroStamp && (
                      <View style={[styles.verticalMacroRail, { backgroundColor: lp.oledBg }]}>
                        <View style={styles.verticalLabelAnchor}>
                          <Text style={[styles.verticalMacroTxt, { fontFamily: lp.monoFont, color: lp.accent2 }]} numberOfLines={1}>
                            {macroStamp}
                          </Text>
                        </View>
                      </View>
                    )}
                  </Pressable>

                  <View style={styles.instantCaption}>
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.instantTitle, { fontFamily: lp.cardTitleFont, color: lp.ink }]} numberOfLines={1}>
                        {entry.title}
                      </Text>
                      <Text style={[styles.instantMeta, { fontFamily: lp.bodyFont, color: lp.muted }]} numberOfLines={1}>
                        {formatReadableDate(entry.date)} · {formatTime(entry.createdAt)}
                        {entry.location ? ` · ${entry.location}` : ''}
                      </Text>
                    </View>
                    <View
                      style={[
                        styles.instantBadge,
                        {
                          backgroundColor:
                            entry.type === 'meal'
                              ? lp.accent
                              : entry.type === 'workout'
                                ? lp.accent3
                                : lp.accent2,
                          borderColor: 'transparent',
                          borderRadius: lp.chipRadius,
                        },
                      ]}
                    >
                      <Text
                        style={[
                          styles.instantBadgeTxt,
                          {
                            fontFamily: lp.monoFont,
                            color:
                              entry.type === 'meal'
                                ? lp.onAccent
                                : entry.type === 'workout'
                                  ? '#FFFFFF'
                                  : lp.onAccent2,
                          },
                        ]}
                      >
                        {entry.type === 'meal'
                          ? 'MÓN'
                          : entry.type === 'workout'
                            ? SPORT_META[entry.workout?.sport ?? 'other'].short
                            : 'SHOT'}
                      </Text>
                    </View>
                  </View>
                </Animated.View>
              );
            })}
          </View>

          {/* Counter bar */}
          <View style={[styles.counterBar, { backgroundColor: lp.oledBg, borderColor: lp.border, borderRadius: lp.chipRadius }]}>
            <Text style={[styles.counterCode, { fontFamily: lp.monoFont }]}>FRAME</Text>
            <Text style={[styles.counterNums, { fontFamily: lp.monoFont, color: lp.accent2 }]}>
              {String(safeIdx + 1).padStart(2, '0')}
              <Text style={{ color: '#8A8D94' }}>
                {' '}
                / {String(items.length).padStart(2, '0')}
              </Text>
            </Text>
            <View style={styles.progressTrack}>
              <View
                style={[
                  styles.progressFill,
                  {
                    backgroundColor: lp.accent,
                    width: `${((safeIdx + 1) / Math.max(1, items.length)) * 100}%`,
                  },
                ]}
              />
            </View>
          </View>

          {/* Oversized Architecture-Styled PREV / NEXT Controls */}
          <View style={styles.bigControls}>
            <Pressable
              onPress={advancePrev}
              style={[
                styles.bigPrevBtn,
                {
                  flex: 1,
                  backgroundColor: lp.isPaperRoll ? '#ECEEE8' : lp.cardBg,
                  borderColor: lp.border,
                  borderRadius: lp.buttonRadius,
                  borderWidth: 1,
                },
              ]}
            >
              <View style={[styles.iconCircleDark, { backgroundColor: lp.oledBg, borderRadius: lp.chipRadius }]}>
                <Ionicons name="arrow-back" size={19} color={lp.accent2} />
              </View>
              <View>
                <Text style={[styles.bigBtnSub, { fontFamily: lp.monoFont, color: lp.muted }]}>PREV</Text>
                <Text style={[styles.bigBtnTitle, { fontFamily: lp.cardTitleFont, color: lp.ink }]}>Trước</Text>
              </View>
            </Pressable>

            <Pressable
              onPress={() => advanceNext(-1)}
              style={[
                styles.bigNextBtn,
                {
                  flex: 1,
                  backgroundColor: lp.accent2,
                  borderColor: lp.border,
                  borderRadius: lp.buttonRadius,
                  borderWidth: 1,
                },
              ]}
            >
              <View style={{ alignItems: 'flex-end' }}>
                <Text style={[styles.bigBtnSub, { fontFamily: lp.monoFont, color: lp.onAccent2, opacity: 0.72 }]}>
                  NEXT
                </Text>
                <Text style={[styles.bigBtnTitle, { fontFamily: lp.cardTitleFont, color: lp.onAccent2 }]}>Tiếp</Text>
              </View>
              <View style={[styles.iconCircleOrange, { backgroundColor: lp.accent, borderColor: 'transparent', borderRadius: lp.chipRadius }]}>
                <Ionicons name="arrow-forward" size={19} color={lp.onAccent} />
              </View>
            </Pressable>
          </View>

          <Text style={[styles.stackHint, { fontFamily: lp.bodyFont, color: lp.muted }]}>
            Kéo trái / phải hoặc bấm phím lớn để lật ngăn xếp · Chạm ảnh để phóng to
          </Text>
        </View>
      ) : (
        <View style={styles.grid}>
          {items.map((item, idx) => {
            const macroStamp = buildMacroStamp(item);
            return (
              <FadeSlideIn
                key={item.id}
                delay={Math.min(idx * 40, 220)}
                offsetY={10}
                style={styles.gridItemWrap}
              >
                <Pressable
                  onPress={() => openLightbox(item)}
                  style={[
                    styles.gridCard,
                    {
                      backgroundColor: lp.isPaperRoll ? '#FFFFFF' : lp.isDark ? '#1A1C23' : '#FFFFFF',
                      borderColor: lp.border,
                      borderRadius: lp.cardRadius - 4,
                      borderWidth: 1,
                    },
                  ]}
                >
                  <View style={styles.gridMediaRow}>
                    <View style={[styles.gridImgWrap, { borderColor: lp.border, borderRadius: lp.innerRadius }]}>
                      <EntryVisual
                        entry={item}
                        style={{
                          width: '100%',
                          aspectRatio: 1,
                          borderRadius: lp.innerRadius,
                        }}
                        emojiSize={42}
                      />
                    </View>
                    {macroStamp && (
                      <View style={[styles.gridVerticalRail, { backgroundColor: lp.oledBg }]}>
                        <View style={styles.gridLabelAnchor}>
                          <Text style={[styles.gridVerticalTxt, { fontFamily: lp.monoFont, color: lp.accent2 }]} numberOfLines={1}>
                            {item.type === 'workout'
                              ? `+${item.workout?.caloriesBurned ?? item.calories ?? 0} KCAL`
                              : `${item.calories ?? 0} KCAL`}
                          </Text>
                        </View>
                      </View>
                    )}
                  </View>

                  <View style={styles.gridCaption}>
                    <Text style={[styles.gridTitle, { fontFamily: lp.cardTitleFont, color: lp.ink }]} numberOfLines={1}>
                      {item.title}
                    </Text>
                    <Text style={[styles.gridMeta, { fontFamily: lp.bodyFont, color: lp.muted }]} numberOfLines={1}>
                      {formatReadableDate(item.date)}
                      {item.type === 'meal' && item.macros
                        ? ` · P${item.macros.protein} C${item.macros.carbs}`
                        : item.type === 'workout' && item.workout?.durationMin
                          ? ` · ${item.workout.durationMin}p`
                          : ''}
                    </Text>
                  </View>
                </Pressable>
              </FadeSlideIn>
            );
          })}
        </View>
      )}
      </LayoutPaperShell>

      {/* Smooth animated Instant Lightbox */}
      <Modal
        visible={modalVisible}
        transparent
        animationType="none"
        onRequestClose={closeLightbox}
      >
        <Animated.View
          style={[
            styles.backdrop,
            {
              opacity: popAnim,
            },
          ]}
        >
          <Pressable style={styles.backdropPress} onPress={closeLightbox}>
            {active && (
              <Animated.View
                style={[
                  styles.loupe,
                  {
                    opacity: popAnim,
                    transform: [
                      {
                        scale: popAnim.interpolate({
                          inputRange: [0, 1],
                          outputRange: [0.85, 1],
                        }),
                      },
                      {
                        translateY: popAnim.interpolate({
                          inputRange: [0, 1],
                          outputRange: [28, 0],
                        }),
                      },
                    ],
                  },
                ]}
              >
                <Pressable onPress={(e) => e.stopPropagation()}>
                  <View style={styles.loupeTop}>
                    <TapeLabel
                      text={`${formatReadableDate(active.date)} · ${formatTime(active.createdAt)}`}
                      bg={lp.accent2}
                      color={lp.onAccent2}
                      style={{ borderRadius: lp.chipRadius }}
                    />
                    <Pressable onPress={closeLightbox} style={styles.closeKey}>
                      <Ionicons name="close" size={18} color="#FFFFFF" />
                    </Pressable>
                  </View>

                  <View style={styles.loupeMediaRow}>
                    <View style={{ flex: 1, borderRadius: lp.innerRadius + 2, overflow: 'hidden' }}>
                      <EntryVisual
                        entry={active}
                        style={{ width: '100%', aspectRatio: 1 }}
                        emojiSize={88}
                      />
                    </View>
                    {buildMacroStamp(active) && (
                      <View style={styles.loupeVerticalRail}>
                        <Text style={[styles.loupeVerticalTxt, { fontFamily: lp.monoFont, color: lp.accent2 }]} numberOfLines={1}>
                          {buildMacroStamp(active)}
                        </Text>
                      </View>
                    )}
                  </View>

                  <View style={styles.loupeBody}>
                    <Text style={[styles.loupeTitle, { fontFamily: lp.cardTitleFont }]}>{active.title}</Text>
                    {active.portionDescription ? (
                      <Text style={[styles.loupePortion, { fontFamily: lp.monoFont, color: lp.accent2 }]}>
                        &gt; {active.portionDescription}
                      </Text>
                    ) : null}
                    {active.note ? (
                      <Text style={styles.loupeNote}>{active.note}</Text>
                    ) : null}
                    <View style={styles.loupeFoot}>
                      <Text style={styles.loupeMeta}>
                        {active.location ? `${active.location}` : ''}
                        {active.mood
                          ? `${active.location ? ' · ' : ''}${MOOD_META[active.mood].emoji} ${MOOD_META[active.mood].label}`
                          : ''}
                      </Text>
                      <Pressable
                        onPress={() => {
                          Alert.alert('Xóa ảnh này?', 'Tấm ảnh sẽ bị xóa vĩnh viễn.', [
                            { text: 'Hủy', style: 'cancel' },
                            {
                              text: 'Xóa',
                              style: 'destructive',
                              onPress: () => {
                                onDeleteEntry(active.id);
                                closeLightbox();
                              },
                            },
                          ]);
                        }}
                        style={styles.delKey}
                      >
                        <Text style={styles.delTxt}>XÓA</Text>
                      </Pressable>
                    </View>
                  </View>
                </Pressable>
              </Animated.View>
            )}
          </Pressable>
        </Animated.View>
      </Modal>
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: 'transparent' },
  content: { paddingHorizontal: 14, paddingTop: 12, paddingBottom: 176, gap: 14 },
  header: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    paddingBottom: 6,
    borderBottomWidth: 1.5,
    borderBottomColor: COLORS.ink,
    paddingRight: 2,
  },
  sub: { fontFamily: MONO, fontSize: 10, letterSpacing: 0.9, color: COLORS.inkSecondary },
  title: { fontFamily: DISPLAY, fontSize: 28, letterSpacing: -0.6, color: COLORS.ink },
  shootBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: COLORS.signal,
    borderWidth: 1.5,
    borderColor: COLORS.ink,
    borderRadius: 6,
    paddingHorizontal: 13,
    paddingVertical: 9,
  },
  shootTxt: { fontFamily: MONO, fontSize: 11.5, letterSpacing: 0.6, color: COLORS.ink },

  toolbar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  filterGroup: { flexDirection: 'row', gap: 5 },
  filterKey: {
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderWidth: 1.5,
    borderColor: COLORS.ink,
    borderRadius: 6,
    backgroundColor: COLORS.surface,
  },
  filterKeyActive: { backgroundColor: COLORS.ink },
  filterTxt: { fontFamily: SANS_BOLD, fontSize: 12, color: COLORS.ink },
  filterTxtActive: { color: COLORS.volt },

  modeSwitch: {
    flexDirection: 'row',
    borderWidth: 1.5,
    borderColor: COLORS.ink,
    borderRadius: 6,
    overflow: 'hidden',
    backgroundColor: COLORS.surface,
  },
  modeBtn: { paddingHorizontal: 9, paddingVertical: 6 },
  modeBtnActive: { backgroundColor: COLORS.ink },

  /* Stack Deck */
  stackSection: { alignItems: 'center', gap: 14, paddingTop: 4 },
  stackStage: {
    width: STACK_WIDTH,
    height: STACK_WIDTH + 104,
    alignItems: 'center',
    justifyContent: 'flex-start',
  },
  stackCard: {
    position: 'absolute',
    width: STACK_WIDTH,
    backgroundColor: COLORS.surface,
    borderWidth: 1.8,
    borderColor: COLORS.ink,
    borderRadius: 24,
    padding: 10,
    gap: 9,
  },
  instantFrameRow: { flexDirection: 'row', alignItems: 'stretch', gap: 6 },
  squareImgBox: {
    flex: 1,
    aspectRatio: 1,
    borderRadius: 18,
    overflow: 'hidden',
    borderWidth: 1.2,
    borderColor: COLORS.ink,
    backgroundColor: COLORS.surfaceAlt,
  },
  squareImg: { width: '100%', height: '100%' },
  expStamp: {
    position: 'absolute',
    top: 10,
    left: 10,
    backgroundColor: 'rgba(17,17,17,0.8)',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
  },
  expStampTxt: { fontFamily: MONO, fontSize: 10, color: COLORS.volt },
  moodTag: {
    position: 'absolute',
    top: 10,
    right: 10,
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: 'rgba(247,246,240,0.94)',
    borderWidth: 1,
    borderColor: COLORS.ink,
    alignItems: 'center',
    justifyContent: 'center',
  },

  verticalMacroRail: {
    width: 24,
    borderRadius: 10,
    backgroundColor: COLORS.darkPlate,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    position: 'relative',
  },
  verticalLabelAnchor: {
    position: 'absolute',
    width: 260,
    height: 22,
    alignItems: 'center',
    justifyContent: 'center',
    transform: [{ rotate: '-90deg' }],
  },
  verticalMacroTxt: {
    fontFamily: MONO,
    fontSize: 9.5,
    color: COLORS.volt,
    letterSpacing: 0.7,
    textAlign: 'center',
  },

  instantCaption: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 4,
    paddingBottom: 2,
    gap: 8,
  },
  instantTitle: { fontFamily: SANS_BOLD, fontSize: 15.5, color: COLORS.ink },
  instantMeta: { fontFamily: SANS, fontSize: 11.5, color: COLORS.inkSecondary, marginTop: 1 },
  instantBadge: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
    borderWidth: 1.2,
    borderColor: COLORS.ink,
  },
  instantBadgeTxt: { fontFamily: MONO, fontSize: 9.5, color: COLORS.ink },

  /* OLED Counter Bar */
  counterBar: {
    width: STACK_WIDTH,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: COLORS.darkPlate,
    borderWidth: 1.5,
    borderColor: COLORS.ink,
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
    marginTop: 6,
  },
  counterCode: { fontFamily: MONO, fontSize: 9.5, color: '#8E8C84', letterSpacing: 1 },
  counterNums: { fontFamily: MONO, fontSize: 13, color: COLORS.volt },
  progressTrack: {
    flex: 1,
    height: 6,
    borderRadius: 3,
    backgroundColor: '#2B2B27',
    overflow: 'hidden',
  },
  progressFill: { height: '100%', backgroundColor: COLORS.signal, borderRadius: 3 },

  /* Oversized Sculptural Hardware Controls */
  bigControls: {
    width: STACK_WIDTH,
    flexDirection: 'row',
    gap: 14,
    paddingRight: 4,
    paddingBottom: 4,
  },
  bigPrevBtn: {
    height: 62,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-start',
    gap: 12,
    backgroundColor: COLORS.surface,
    borderWidth: 2,
    borderColor: COLORS.ink,
    borderRadius: 12,
    paddingHorizontal: 14,
  },
  bigNextBtn: {
    height: 62,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: 12,
    backgroundColor: COLORS.volt,
    borderWidth: 2,
    borderColor: COLORS.ink,
    borderRadius: 12,
    paddingHorizontal: 14,
  },
  iconCircleDark: {
    width: 38,
    height: 38,
    borderRadius: 10,
    backgroundColor: COLORS.darkPlate,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconCircleOrange: {
    width: 38,
    height: 38,
    borderRadius: 10,
    backgroundColor: COLORS.signal,
    borderWidth: 1.5,
    borderColor: COLORS.ink,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bigBtnSub: {
    fontFamily: MONO,
    fontSize: 9.5,
    color: COLORS.inkSecondary,
    letterSpacing: 1,
  },
  bigBtnTitle: {
    fontFamily: DISPLAY,
    fontSize: 16,
    color: COLORS.ink,
    letterSpacing: -0.2,
  },
  stackHint: {
    fontFamily: SANS,
    fontSize: 11.5,
    color: COLORS.inkSecondary,
    textAlign: 'center',
    marginTop: 2,
  },

  /* Grid View (guaranteed 2 columns) */
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    rowGap: 10,
  },
  gridItemWrap: {
    width: '48.6%',
  },
  gridCard: {
    width: '100%',
    backgroundColor: COLORS.surface,
    borderWidth: 1.5,
    borderColor: COLORS.ink,
    borderRadius: 18,
    padding: 7,
    gap: 6,
  },
  gridMediaRow: { flexDirection: 'row', alignItems: 'stretch', gap: 4 },
  gridImgWrap: {
    flex: 1,
    borderRadius: 14,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: COLORS.ink,
  },
  gridVerticalRail: {
    width: 18,
    borderRadius: 6,
    backgroundColor: COLORS.darkPlate,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    position: 'relative',
  },
  gridLabelAnchor: {
    position: 'absolute',
    width: 120,
    height: 16,
    alignItems: 'center',
    justifyContent: 'center',
    transform: [{ rotate: '-90deg' }],
  },
  gridVerticalTxt: {
    fontFamily: MONO,
    fontSize: 7.5,
    color: COLORS.volt,
    textAlign: 'center',
  },
  gridCaption: { paddingHorizontal: 2, gap: 1 },
  gridTitle: { fontFamily: SANS_BOLD, fontSize: 12.5, color: COLORS.ink },
  gridMeta: { fontFamily: SANS, fontSize: 10.5, color: COLORS.inkSecondary },

  emptyBox: {
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: COLORS.ink,
    borderRadius: 18,
    backgroundColor: COLORS.surface,
    padding: 34,
    alignItems: 'center',
    gap: 6,
  },
  emptyCode: { fontFamily: MONO, fontSize: 13, color: COLORS.ink },
  emptySub: { fontFamily: SANS, fontSize: 13, color: COLORS.inkSecondary },

  /* Lightbox */
  backdrop: { flex: 1, backgroundColor: 'rgba(17,17,17,0.82)' },
  backdropPress: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 18,
  },
  loupe: {
    width: '100%',
    maxWidth: 390,
    backgroundColor: COLORS.darkPlate,
    borderWidth: 2,
    borderColor: COLORS.bg,
    borderRadius: 22,
    overflow: 'hidden',
    paddingBottom: 6,
  },
  loupeTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 12,
  },
  closeKey: {
    width: 32,
    height: 32,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#555',
    alignItems: 'center',
    justifyContent: 'center',
  },
  loupeMediaRow: {
    flexDirection: 'row',
    alignItems: 'stretch',
    paddingHorizontal: 12,
    gap: 8,
  },
  loupeVerticalRail: {
    width: 24,
    borderRadius: 10,
    backgroundColor: '#242420',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  loupeVerticalTxt: {
    fontFamily: MONO,
    fontSize: 9.5,
    color: COLORS.volt,
    width: 280,
    textAlign: 'center',
    transform: [{ rotate: '-90deg' }],
  },
  loupeBody: { padding: 14, gap: 6 },
  loupeTitle: { fontFamily: DISPLAY, fontSize: 18, color: '#ECEBE4' },
  loupePortion: { fontFamily: MONO, fontSize: 11, color: COLORS.volt },
  loupeNote: { fontFamily: SANS, fontSize: 13.5, color: '#C4C1B6', lineHeight: 19 },
  loupeFoot: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 8,
    marginTop: 4,
    borderTopWidth: 1,
    borderTopColor: '#2E2E2A',
  },
  loupeMeta: { fontFamily: SANS, fontSize: 12, color: '#A09E95' },
  delKey: {
    borderWidth: 1,
    borderColor: COLORS.crimson,
    borderRadius: 6,
    paddingHorizontal: 11,
    paddingVertical: 5,
  },
  delTxt: { fontFamily: MONO, fontSize: 10.5, color: COLORS.crimson },
});
