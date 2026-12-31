import React, { useState } from 'react';
import { Pressable, StyleSheet, Switch, Text, TextInput, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import * as Haptics from 'expo-haptics';
import { Ionicons } from '@expo/vector-icons';
import type { BossQuest, BossQuestMetric } from '../types';
import type { HeroPaletteSpec } from '../lib/heroThemes';
import type { SoloQuestBoardState, SystemQuestItem } from '../lib/questEngine';
import { playSound } from '../lib/soundEngine';
import { DISPLAY, MONO, SANS, SANS_BOLD } from '../theme';
import { AnimatedBar, DirectionalSlideView } from './AppleMotion';
import { SlidingSegmented } from './SlidingSegmented';

interface SoloQuestBoardProps {
  board: SoloQuestBoardState;
  palette: HeroPaletteSpec;
  penaltyEnabled: boolean;
  onTogglePenalty?: (next: boolean) => void;
  onAddBossQuest?: (quest: BossQuest) => void;
  onQuestAction: (action: SystemQuestItem['actionType']) => void;
}

type QuestTab = 'daily' | 'main' | 'special';

export const SoloQuestBoard: React.FC<SoloQuestBoardProps> = ({
  board,
  palette: pal,
  penaltyEnabled,
  onTogglePenalty,
  onAddBossQuest,
  onQuestAction,
}) => {
  const [tab, setTab] = useState<QuestTab>('daily');
  const [addingBoss, setAddingBoss] = useState(false);
  const [bossTitle, setBossTitle] = useState('');
  const [bossTarget, setBossTarget] = useState('15');
  const [bossMetric, setBossMetric] = useState<BossQuestMetric>('cardio_km');

  const specialCount = board.hiddenQuests.length + (board.penaltyQuest ? 1 : 0);

  const handleCreateBoss = () => {
    const t = bossTitle.trim();
    const num = Math.max(1, Number(bossTarget) || 10);
    if (!t || !onAddBossQuest) return;
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    playSound('success');
    onAddBossQuest({
      id: `boss-${Date.now()}`,
      title: t,
      subtitle: 'Nhiệm vụ dài hạn tự thiết lập trên Hệ thống',
      metric: bossMetric,
      targetValue: num,
      unit:
        bossMetric === 'cardio_km'
          ? 'km'
          : bossMetric === 'pr_count'
            ? 'PR'
            : bossMetric === 'streak_days'
              ? 'ngày'
              : 'buổi',
      rewardTitle: 'MONARCH',
      xpReward: 450,
      createdAt: new Date().toISOString(),
    });
    setBossTitle('');
    setAddingBoss(false);
  };

  return (
    <View style={[styles.wrap, { borderColor: `${pal.borderGlow}88` }]}>
      {/* Header Row */}
      <View style={styles.headRow}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <Ionicons name="shield-checkmark" size={14} color={pal.secondary} />
          <Text style={[styles.headCode, { color: pal.secondary }]}>
            [ SYSTEM QUEST BOARD ]
          </Text>
        </View>
        <Text style={[styles.headMeta, { color: pal.xpFill }]}>
          {board.clearedTodayCount} CLEARED · +{board.totalBonusXP} XP
        </Text>
      </View>

      {/* 3-Tab Quest Selector */}
      <SlidingSegmented
        options={[
          { key: 'daily', label: 'Daily & Side' },
          { key: 'main', label: `Main (${board.mainQuests.length})` },
          { key: 'special', label: specialCount > 0 ? `Ẩn · Phạt (${specialCount})` : 'Ẩn · Phạt' },
        ]}
        value={tab}
        onChange={(v) => setTab(v as QuestTab)}
        trackBg="rgba(255,255,255,0.06)"
        trackBorder="rgba(255,255,255,0.14)"
        pillBg={pal.primary}
        activeColor={pal.onPrimary}
        inactiveColor="rgba(255,255,255,0.72)"
        fontFamily={MONO}
        fontSize={9.5}
        height={32}
        radius={10}
      />

      <DirectionalSlideView
        activeIndex={tab === 'daily' ? 0 : tab === 'main' ? 1 : 2}
        style={{ gap: 8 }}
      >
        {tab === 'daily' && (
          <>
            {/* 1. DAILY QUEST (Hidden on Rest Day!) */}
            {board.isRestDay ? (
              <View style={[styles.restBox, { borderColor: 'rgba(148,163,184,0.28)' }]}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                  <Ionicons name="moon" size={14} color="#93C5FD" />
                  <Text style={{ fontFamily: MONO, fontSize: 9.5, color: '#93C5FD' }}>
                    RECOVERY PROTOCOL · REST DAY
                  </Text>
                </View>
                <Text style={{ fontFamily: SANS, fontSize: 12, color: 'rgba(255,255,255,0.78)', lineHeight: 17 }}>
                  {board.restDayMessage}
                </Text>
              </View>
            ) : board.dailyQuest ? (
              <Pressable
                onPress={() => {
                  Haptics.selectionAsync();
                  playSound('switch');
                  onQuestAction(board.dailyQuest?.actionType);
                }}
                style={[
                  styles.dailyCard,
                  {
                    borderColor: board.dailyQuest.completed ? '#22C55E' : pal.borderGlow,
                  },
                ]}
              >
                <LinearGradient
                  colors={
                    board.dailyQuest.completed
                      ? ['rgba(22,163,74,0.28)', 'rgba(8,14,12,0.92)']
                      : [`${pal.primary}38`, 'rgba(10,10,16,0.92)']
                  }
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 1 }}
                  style={styles.dailyInner}
                >
                  <View style={styles.rowBetween}>
                    <View
                      style={[
                        styles.codePill,
                        {
                          backgroundColor: board.dailyQuest.completed
                            ? '#22C55E'
                            : pal.secondary,
                        },
                      ]}
                    >
                      <Text
                        style={{
                          fontFamily: MONO,
                          fontSize: 8.5,
                          color: board.dailyQuest.completed ? '#052E16' : pal.onSecondary,
                        }}
                      >
                        ★ {board.dailyQuest.code}
                      </Text>
                    </View>
                    <Text style={{ fontFamily: MONO, fontSize: 9.5, color: pal.xpFill }}>
                      {board.dailyQuest.rewardTag}
                    </Text>
                  </View>

                  <Text style={styles.dailyTitle} numberOfLines={1}>
                    {board.dailyQuest.title}
                  </Text>
                  <Text style={styles.dailySub} numberOfLines={2}>
                    {board.dailyQuest.subtitle}
                  </Text>

                  <View style={{ gap: 4, marginTop: 2 }}>
                    <View style={styles.rowBetween}>
                      <Text style={{ fontFamily: MONO, fontSize: 9.5, color: '#FFFFFF' }}>
                        TIẾN ĐỘ: {board.dailyQuest.progressText}
                      </Text>
                      <Text style={{ fontFamily: MONO, fontSize: 9.5, color: board.dailyQuest.completed ? '#4ADE80' : pal.secondary }}>
                        {Math.round(board.dailyQuest.progressRatio * 100)}%
                      </Text>
                    </View>
                    <AnimatedBar
                      ratio={board.dailyQuest.progressRatio}
                      color={board.dailyQuest.completed ? '#22C55E' : pal.secondary}
                      trackColor="rgba(255,255,255,0.14)"
                      height={6}
                    />
                  </View>
                </LinearGradient>
              </Pressable>
            ) : null}

            {/* 2. SIDE QUESTS (Always-available daily perks) */}
            <View style={{ gap: 6 }}>
              <Text style={{ fontFamily: MONO, fontSize: 9, color: 'rgba(255,255,255,0.58)', letterSpacing: 0.7 }}>
                SIDE QUESTS · PHÚC LỢI THÊM ({board.sideQuests.filter((q) => q.completed).length}/{board.sideQuests.length})
              </Text>
              {board.sideQuests.map((sq) => (
                <Pressable
                  key={sq.id}
                  onPress={() => {
                    if (sq.actionType && sq.actionType !== 'none') {
                      Haptics.selectionAsync();
                      playSound('tap');
                      onQuestAction(sq.actionType);
                    }
                  }}
                  style={[
                    styles.sideRow,
                    {
                      borderColor: sq.completed
                        ? 'rgba(34,197,94,0.45)'
                        : 'rgba(255,255,255,0.12)',
                      backgroundColor: sq.completed
                        ? 'rgba(22,163,74,0.12)'
                        : 'rgba(255,255,255,0.04)',
                    },
                  ]}
                >
                  <Ionicons
                    name={sq.completed ? 'checkmark-circle' : 'ellipse-outline'}
                    size={16}
                    color={sq.completed ? '#4ADE80' : 'rgba(255,255,255,0.42)'}
                  />
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text
                      style={{
                        fontFamily: SANS_BOLD,
                        fontSize: 12,
                        color: sq.completed ? '#BBF7D0' : '#FFFFFF',
                      }}
                      numberOfLines={1}
                    >
                      {sq.title}
                    </Text>
                    <Text style={{ fontFamily: MONO, fontSize: 9, color: 'rgba(255,255,255,0.56)' }}>
                      {sq.progressText} · {sq.rewardTag}
                    </Text>
                  </View>
                </Pressable>
              ))}
            </View>
          </>
        )}

        {tab === 'main' && (
          <View style={{ gap: 8 }}>
            {board.mainQuests.map((mq) => (
              <View
                key={mq.id}
                style={[
                  styles.bossCard,
                  {
                    borderColor: mq.completed ? '#FBBF24' : `${pal.borderGlow}77`,
                    backgroundColor: 'rgba(10,12,20,0.85)',
                  },
                ]}
              >
                <View style={styles.rowBetween}>
                  <Text style={{ fontFamily: MONO, fontSize: 8.5, color: mq.completed ? '#FBBF24' : pal.secondary }}>
                    {mq.code}
                  </Text>
                  <Text style={{ fontFamily: MONO, fontSize: 9, color: pal.xpFill }}>
                    {mq.rewardTag}
                  </Text>
                </View>
                <Text style={{ fontFamily: DISPLAY, fontSize: 14, color: '#FFFFFF' }}>{mq.title}</Text>
                <Text style={{ fontFamily: SANS, fontSize: 11.5, color: 'rgba(255,255,255,0.68)' }}>
                  {mq.subtitle}
                </Text>
                <View style={{ gap: 4, marginTop: 2 }}>
                  <View style={styles.rowBetween}>
                    <Text style={{ fontFamily: MONO, fontSize: 9.5, color: '#FFFFFF' }}>
                      {mq.progressText}
                    </Text>
                    <Text style={{ fontFamily: MONO, fontSize: 9.5, color: pal.secondary }}>
                      {Math.round(mq.progressRatio * 100)}%
                    </Text>
                  </View>
                  <AnimatedBar
                    ratio={mq.progressRatio}
                    color={mq.completed ? '#FBBF24' : pal.auraOuter}
                    trackColor="rgba(255,255,255,0.14)"
                    height={6}
                  />
                </View>
              </View>
            ))}

            {onAddBossQuest && (
              addingBoss ? (
                <View style={[styles.bossCard, { borderColor: pal.secondary, backgroundColor: 'rgba(15,18,28,0.94)' }]}>
                  <Text style={{ fontFamily: MONO, fontSize: 9.5, color: pal.secondary }}>
                    TẠO MAIN / BOSS QUEST MỚI
                  </Text>
                  <TextInput
                    value={bossTitle}
                    onChangeText={setBossTitle}
                    placeholder="VD: Bơi tích lũy 15km tháng này"
                    placeholderTextColor="rgba(255,255,255,0.4)"
                    style={styles.darkInput}
                  />
                  <View style={{ flexDirection: 'row', gap: 6 }}>
                    {(
                      [
                        { k: 'cardio_km', l: 'KM Cardio' },
                        { k: 'pr_count', l: 'Số PR' },
                        { k: 'streak_days', l: 'Chuỗi ngày' },
                      ] as const
                    ).map((m) => (
                      <Pressable
                        key={m.k}
                        onPress={() => setBossMetric(m.k)}
                        style={[
                          styles.metricPill,
                          {
                            borderColor: bossMetric === m.k ? pal.secondary : 'rgba(255,255,255,0.2)',
                            backgroundColor: bossMetric === m.k ? `${pal.primary}55` : 'transparent',
                          },
                        ]}
                      >
                        <Text style={{ fontFamily: MONO, fontSize: 9, color: '#FFFFFF' }}>{m.l}</Text>
                      </Pressable>
                    ))}
                  </View>
                  <View style={{ flexDirection: 'row', gap: 8 }}>
                    <TextInput
                      value={bossTarget}
                      onChangeText={setBossTarget}
                      keyboardType="numeric"
                      placeholder="Mục tiêu"
                      placeholderTextColor="rgba(255,255,255,0.4)"
                      style={[styles.darkInput, { flex: 1 }]}
                    />
                    <Pressable
                      onPress={handleCreateBoss}
                      style={[styles.smallBtn, { backgroundColor: pal.secondary }]}
                    >
                      <Text style={{ fontFamily: MONO, fontSize: 10, color: pal.onSecondary }}>LƯU QUEST</Text>
                    </Pressable>
                    <Pressable
                      onPress={() => setAddingBoss(false)}
                      style={[styles.smallBtn, { backgroundColor: 'rgba(255,255,255,0.12)' }]}
                    >
                      <Text style={{ fontFamily: MONO, fontSize: 10, color: '#FFFFFF' }}>HỦY</Text>
                    </Pressable>
                  </View>
                </View>
              ) : (
                <Pressable
                  onPress={() => setAddingBoss(true)}
                  style={styles.addBossBtn}
                >
                  <Ionicons name="add-circle-outline" size={15} color={pal.secondary} />
                  <Text style={{ fontFamily: MONO, fontSize: 10, color: pal.secondary }}>
                    + THÊM MAIN / BOSS QUEST DÀI HẠN
                  </Text>
                </Pressable>
              )
            )}
          </View>
        )}

        {tab === 'special' && (
          <View style={{ gap: 8 }}>
            {/* PENALTY / REDEMPTION QUEST */}
            {board.penaltyQuest ? (
              <Pressable
                onPress={() => onQuestAction(board.penaltyQuest?.actionType)}
                style={[
                  styles.bossCard,
                  {
                    borderColor: board.penaltyQuest.completed ? '#22C55E' : '#EF4444',
                    backgroundColor: board.penaltyQuest.completed
                      ? 'rgba(22,163,74,0.16)'
                      : 'rgba(239,68,68,0.16)',
                  },
                ]}
              >
                <Text
                  style={{
                    fontFamily: MONO,
                    fontSize: 9,
                    color: board.penaltyQuest.completed ? '#4ADE80' : '#FCA5A5',
                  }}
                >
                  {board.penaltyQuest.code}
                </Text>
                <Text style={{ fontFamily: DISPLAY, fontSize: 14, color: '#FFFFFF' }}>
                  {board.penaltyQuest.title}
                </Text>
                <Text style={{ fontFamily: SANS, fontSize: 11.5, color: 'rgba(255,255,255,0.82)' }}>
                  {board.penaltyQuest.subtitle}
                </Text>
                <AnimatedBar
                  ratio={board.penaltyQuest.progressRatio}
                  color={board.penaltyQuest.completed ? '#22C55E' : '#EF4444'}
                  trackColor="rgba(255,255,255,0.14)"
                  height={6}
                />
              </Pressable>
            ) : (
              <View style={[styles.restBox, { borderColor: 'rgba(255,255,255,0.14)' }]}>
                <Text style={{ fontFamily: MONO, fontSize: 9.5, color: '#4ADE80' }}>
                  PENALTY ZONE · AN TOÀN
                </Text>
                <Text style={{ fontFamily: SANS, fontSize: 11.5, color: 'rgba(255,255,255,0.72)' }}>
                  Không có nhiệm vụ phạt — bạn đang giữ nhịp rất tốt!
                </Text>
              </View>
            )}

            {/* HIDDEN QUESTS */}
            {board.hiddenQuests.length > 0 ? (
              board.hiddenQuests.map((hq) => (
                <View
                  key={hq.id}
                  style={[
                    styles.bossCard,
                    { borderColor: '#FBBF24', backgroundColor: 'rgba(251,191,36,0.14)' },
                  ]}
                >
                  <Text style={{ fontFamily: MONO, fontSize: 9, color: '#FDE047' }}>
                    {hq.code} · {hq.rewardTag}
                  </Text>
                  <Text style={{ fontFamily: DISPLAY, fontSize: 14, color: '#FFFFFF' }}>
                    {hq.title}
                  </Text>
                  <Text style={{ fontFamily: SANS, fontSize: 11.5, color: 'rgba(255,255,255,0.82)' }}>
                    {hq.subtitle}
                  </Text>
                </View>
              ))
            ) : (
              <View style={[styles.restBox, { borderColor: 'rgba(251,191,36,0.28)' }]}>
                <Text style={{ fontFamily: MONO, fontSize: 9.5, color: '#FDE047' }}>
                  ? HIDDEN QUESTS (BÍ MẬT)
                </Text>
                <Text style={{ fontFamily: SANS, fontSize: 11.5, color: 'rgba(255,255,255,0.72)' }}>
                  Tự động mở khóa bất ngờ khi bạn lập kỳ tích trong ngày (phá kép PR, tập bình minh trước 07:00, hoặc đồng bộ hoàn hảo 100% Ăn + Tập + Sổ).
                </Text>
              </View>
            )}

            {onTogglePenalty && (
              <View style={[styles.rowBetween, { paddingHorizontal: 4, paddingTop: 2 }]}>
                <Text style={{ fontFamily: SANS, fontSize: 11.5, color: 'rgba(255,255,255,0.72)' }}>
                  Bật Penalty / Redemption Quest khi bỏ lỡ buổi tập
                </Text>
                <Switch
                  value={penaltyEnabled}
                  onValueChange={onTogglePenalty}
                  trackColor={{ false: 'rgba(255,255,255,0.16)', true: pal.primary }}
                />
              </View>
            )}
          </View>
        )}
      </DirectionalSlideView>
    </View>
  );
};

const styles = StyleSheet.create({
  wrap: {
    borderRadius: 20,
    borderWidth: 1.2,
    backgroundColor: 'rgba(8,9,15,0.78)',
    padding: 12,
    gap: 9,
  },
  headRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 6,
  },
  headCode: { fontFamily: MONO, fontSize: 9.5, letterSpacing: 0.9 },
  headMeta: { fontFamily: MONO, fontSize: 9 },
  rowBetween: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 6,
  },
  restBox: {
    borderRadius: 14,
    borderWidth: 1,
    backgroundColor: 'rgba(255,255,255,0.04)',
    padding: 11,
    gap: 4,
  },
  dailyCard: {
    borderRadius: 16,
    borderWidth: 1.3,
    overflow: 'hidden',
  },
  dailyInner: {
    padding: 12,
    gap: 5,
  },
  codePill: {
    paddingHorizontal: 8,
    paddingVertical: 2.5,
    borderRadius: 999,
  },
  dailyTitle: { fontFamily: DISPLAY, fontSize: 15.5, color: '#FFFFFF', marginTop: 2 },
  dailySub: { fontFamily: SANS, fontSize: 11.5, color: 'rgba(255,255,255,0.76)', lineHeight: 16 },
  sideRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  bossCard: {
    borderRadius: 14,
    borderWidth: 1.1,
    padding: 11,
    gap: 5,
  },
  addBossBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    borderRadius: 12,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: 'rgba(255,255,255,0.24)',
    paddingVertical: 9,
  },
  darkInput: {
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.2)',
    backgroundColor: 'rgba(255,255,255,0.06)',
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 7,
    fontFamily: SANS,
    fontSize: 12.5,
    color: '#FFFFFF',
  },
  metricPill: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 6,
    borderRadius: 8,
    borderWidth: 1,
  },
  smallBtn: {
    paddingHorizontal: 11,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
