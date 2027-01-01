import React, { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import * as Haptics from 'expo-haptics';
import { Ionicons } from '@expo/vector-icons';
import type { BeverageType, LayoutMode } from '../types';
import {
  BEVERAGE_BHI_META,
  QUICK_BEVERAGE_CHOICES,
  type DailyHydrationSummary,
} from '../lib/hydrationEngine';
import { playSound } from '../lib/soundEngine';
import { AnimatedBar } from './AppleMotion';
import { useLayout } from '../lib/layoutContext';
import { MONO, SANS, SANS_BOLD } from '../theme';

interface HydrationStripProps {
  summary: DailyHydrationSummary;
  layoutMode: LayoutMode;
  onAddDrink: (type: BeverageType, volumeMl?: number, label?: string) => void;
  onUndoDrink: () => void;
  accentOverride?: string;
}

export const HydrationStrip: React.FC<HydrationStripProps> = ({
  summary,
  layoutMode,
  onAddDrink,
  onUndoDrink,
  accentOverride,
}) => {
  const lp = useLayout();
  const [trayOpen, setTrayOpen] = useState(false);

  const isAnime =
    layoutMode === 'jujutsu' || layoutMode === 'clover' || layoutMode === 'slayer';
  const isDarkSurface = lp.isDark && !lp.isPaperRoll;

  const waterColor = accentOverride ?? (isAnime ? '#38BDF8' : '#0EA5E9');
  const cardBg = lp.isPaperRoll
    ? '#FFFFFF'
    : isDarkSurface
      ? 'rgba(14, 18, 28, 0.84)'
      : lp.cardBg;
  const borderColor = isAnime ? `${waterColor}55` : lp.border;
  const inkColor = lp.isPaperRoll ? '#141413' : lp.ink;
  const mutedColor = lp.isPaperRoll ? '#5C5B55' : lp.muted;
  const btnBg = lp.isPaperRoll
    ? '#F3F4F0'
    : isDarkSurface
      ? 'rgba(255,255,255,0.08)'
      : lp.surfaceAlt;

  const handleQuickAdd = (type: BeverageType, vol?: number) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    playSound(type === 'electrolyte' ? 'success' : 'tap', lp.id);
    onAddDrink(type, vol);
    if (type !== 'water') {
      setTrayOpen(false);
    }
  };

  const pctClamped = Math.min(100, Math.max(0, summary.percent));

  return (
    <View
      style={[
        styles.wrap,
        {
          backgroundColor: cardBg,
          borderColor,
          borderRadius: lp.cardRadius > 18 ? 18 : lp.cardRadius,
        },
      ]}
    >
      {/* Top Compact Row: Label + Live ML / Goal + 4 One-Tap Controls */}
      <View style={styles.topRow}>
        <View style={{ flex: 1, minWidth: 0 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
            <Text
              style={[
                styles.eyebrow,
                { fontFamily: lp.monoFont, color: waterColor },
              ]}
              numberOfLines={1}
            >
              {isAnime ? 'MP // MANA HYDRATION' : 'H2O // SMART HYDRATION'}
            </Text>
            {summary.workoutBonusMl > 0 && (
              <Text
                style={{ fontFamily: lp.monoFont, fontSize: 8.5, color: mutedColor }}
                numberOfLines={1}
              >
                (+{summary.workoutBonusMl} TẬP)
              </Text>
            )}
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 5, marginTop: 1 }}>
            <Text style={[styles.mlBig, { fontFamily: lp.monoFont, color: inkColor }]}>
              {summary.totalMl.toLocaleString('vi-VN')}
            </Text>
            <Text style={{ fontFamily: lp.monoFont, fontSize: 10.5, color: mutedColor }}>
              / {summary.effectiveGoalMl.toLocaleString('vi-VN')} ml ({summary.percent}%)
            </Text>
          </View>
        </View>

        {/* 1-Second Action Buttons: +250 | +500 | 🥤 | − */}
        <View style={styles.btnRow}>
          <Pressable
            onPress={() => handleQuickAdd('water', 250)}
            style={[styles.quickBtn, { backgroundColor: btnBg, borderColor }]}
          >
            <Text style={{ fontFamily: lp.monoFont, fontSize: 10, color: inkColor }}>+250</Text>
          </Pressable>
          <Pressable
            onPress={() => handleQuickAdd('water', 500)}
            style={[
              styles.quickBtn,
              { backgroundColor: waterColor, borderColor: 'transparent' },
            ]}
          >
            <Text style={{ fontFamily: lp.monoFont, fontSize: 10, color: '#FFFFFF' }}>+500</Text>
          </Pressable>
          <Pressable
            onPress={() => {
              Haptics.selectionAsync();
              playSound('switch', lp.id);
              setTrayOpen((v) => !v);
            }}
            style={[
              styles.iconBtn,
              {
                backgroundColor: trayOpen ? lp.accent : btnBg,
                borderColor: trayOpen ? 'transparent' : borderColor,
              },
            ]}
          >
            <Text style={{ fontSize: 12 }}>🥤</Text>
          </Pressable>
          <Pressable
            onPress={() => {
              if (summary.totalMl <= 0 && summary.logs.length === 0) return;
              Haptics.selectionAsync();
              playSound('tap', lp.id);
              onUndoDrink();
            }}
            disabled={summary.totalMl <= 0 && summary.logs.length === 0}
            style={[
              styles.iconBtn,
              {
                backgroundColor: btnBg,
                borderColor,
                opacity: summary.totalMl <= 0 && summary.logs.length === 0 ? 0.35 : 1,
              },
            ]}
          >
            <Ionicons name="remove" size={14} color={inkColor} />
          </Pressable>
        </View>
      </View>

      {/* Smooth 60fps GPU Water Level Bar */}
      <AnimatedBar
        ratio={Math.min(1, Math.max(0, summary.ratio))}
        height={6}
        color={summary.ratio >= 0.9 ? '#16A34A' : waterColor}
        trackColor={isDarkSurface ? 'rgba(255,255,255,0.12)' : 'rgba(14,165,233,0.16)'}
      />

      {/* Context-Aware B + C Chips (100% HIDDEN when not needed -> zero clutter!) */}
      {(summary.electrolyteStatus !== 'none' ||
        summary.caffeineStatus !== 'none' ||
        summary.alcoholOffsetMl > 0) && (
        <View style={styles.contextRow}>
          {summary.electrolyteStatus === 'needed' && (
            <Pressable
              onPress={() => handleQuickAdd('electrolyte', 330)}
              style={[
                styles.ctxChip,
                { backgroundColor: 'rgba(245,158,11,0.16)', borderColor: '#F59E0B' },
              ]}
            >
              <Text style={{ fontFamily: lp.monoFont, fontSize: 9, color: '#D97706' }}>
                ⚡ CẦN BÙ ĐIỆN GIẢI (+330ml)
              </Text>
            </Pressable>
          )}
          {summary.electrolyteStatus === 'replenished' && (
            <View
              style={[
                styles.ctxChip,
                { backgroundColor: 'rgba(16,185,129,0.15)', borderColor: '#10B981' },
              ]}
            >
              <Text style={{ fontFamily: lp.monoFont, fontSize: 9, color: '#059669' }}>
                ⚡ ĐÃ BÙ ĐIỆN GIẢI ✓
              </Text>
            </View>
          )}
          {summary.caffeineStatus !== 'none' && (
            <View
              style={[
                styles.ctxChip,
                {
                  backgroundColor:
                    summary.caffeineStatus === 'high' || summary.caffeineStatus === 'late'
                      ? 'rgba(217,119,6,0.16)'
                      : btnBg,
                  borderColor:
                    summary.caffeineStatus === 'high' || summary.caffeineStatus === 'late'
                      ? '#D97706'
                      : borderColor,
                },
              ]}
            >
              <Text
                style={{
                  fontFamily: lp.monoFont,
                  fontSize: 9,
                  color:
                    summary.caffeineStatus === 'high' || summary.caffeineStatus === 'late'
                      ? '#D97706'
                      : mutedColor,
                }}
              >
                ☕ {summary.caffeineMg}mg CAF
                {summary.caffeineStatus === 'late'
                  ? ' · SAU 15H'
                  : summary.caffeineStatus === 'high'
                    ? ' · CAO'
                    : ''}
              </Text>
            </View>
          )}
          {summary.alcoholOffsetMl > 0 && (
            <View
              style={[
                styles.ctxChip,
                { backgroundColor: 'rgba(239,68,68,0.14)', borderColor: '#EF4444' },
              ]}
            >
              <Text style={{ fontFamily: lp.monoFont, fontSize: 9, color: '#DC2626' }}>
                🍺 BÙ +{summary.alcoholOffsetMl}ml
              </Text>
            </View>
          )}
        </View>
      )}

      {/* Subtle Caffeine Sleep Warning (only when late >15:00 or >300mg) */}
      {summary.caffeineNotice ? (
        <Text style={{ fontFamily: SANS, fontSize: 11, color: '#D97706', lineHeight: 15 }}>
          {summary.caffeineNotice}
        </Text>
      ) : null}

      {/* Expandable Inline BHI Beverage Quick-Tray (0 modals!) */}
      {trayOpen && (
        <View style={[styles.trayWrap, { borderTopColor: borderColor }]}>
          <Text style={{ fontFamily: lp.monoFont, fontSize: 8.5, color: mutedColor }}>
            CHỌN NHANH ĐỒ UỐNG (CHUẨN BHI · TỰ QUY ĐỔI NƯỚC & CAFFEINE)
          </Text>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={{ gap: 6, paddingVertical: 2 }}
          >
            {QUICK_BEVERAGE_CHOICES.map((bType) => {
              const m = BEVERAGE_BHI_META[bType];
              const pctLabel =
                m.bhiFactor < 0
                  ? `−${Math.round(Math.abs(m.bhiFactor) * 100)}%`
                  : `${Math.round(m.bhiFactor * 100)}%`;
              return (
                <Pressable
                  key={bType}
                  onPress={() => handleQuickAdd(bType, m.defaultMl)}
                  style={[
                    styles.bevPill,
                    { backgroundColor: btnBg, borderColor },
                  ]}
                >
                  <Text style={{ fontSize: 13 }}>{m.emoji}</Text>
                  <View>
                    <Text style={{ fontFamily: SANS_BOLD, fontSize: 11, color: inkColor }}>
                      {m.shortLabel}
                    </Text>
                    <Text style={{ fontFamily: MONO, fontSize: 8.5, color: mutedColor }}>
                      {m.defaultMl}ml · {pctLabel}
                    </Text>
                  </View>
                </Pressable>
              );
            })}
          </ScrollView>
        </View>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  wrap: {
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 10,
    gap: 8,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  eyebrow: {
    fontFamily: MONO,
    fontSize: 8.5,
    letterSpacing: 0.7,
  },
  mlBig: {
    fontFamily: MONO,
    fontSize: 16,
  },
  btnRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    flexShrink: 0,
  },
  quickBtn: {
    paddingHorizontal: 9,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconBtn: {
    width: 30,
    height: 30,
    borderRadius: 15,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  contextRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 5,
  },
  ctxChip: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
    borderWidth: 1,
  },
  trayWrap: {
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingTop: 8,
    gap: 6,
  },
  bevPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 12,
    borderWidth: 1,
  },
});
