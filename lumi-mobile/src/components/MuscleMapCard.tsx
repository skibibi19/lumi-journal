import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View, type ViewStyle } from 'react-native';
import Svg, { Circle, G, Path, Rect } from 'react-native-svg';
import * as Haptics from 'expo-haptics';
import { Ionicons } from '@expo/vector-icons';
import type {
  AnatomicalZoneId,
  MuscleRecoveryReport,
  MuscleZoneState,
  RecoveryStatus,
} from '../lib/muscleRecovery';
import { useLayout } from '../lib/layoutContext';
import { playSound } from '../lib/soundEngine';
import { DISPLAY, MONO, SANS, SANS_BOLD } from '../theme';
import { TapeLabel } from './ArtElements';
import { SlidingSegmented } from './SlidingSegmented';

interface MuscleMapCardProps {
  report: MuscleRecoveryReport;
  cardStyle?: ViewStyle;
}

const STATUS_PALETTE: Record<
  RecoveryStatus,
  { fill: string; stroke: string; label: string; text: string }
> = {
  ready: {
    fill: '#22C55E',
    stroke: '#15803D',
    label: 'SẴN SÀNG',
    text: '#16A34A',
  },
  recovering: {
    fill: '#F59E0B',
    stroke: '#B45309',
    label: 'ĐANG HỒI',
    text: '#D97706',
  },
  fatigued: {
    fill: '#EF4444',
    stroke: '#B91C1C',
    label: 'MỎI CƠ',
    text: '#DC2626',
  },
};

export const MuscleMapCard: React.FC<MuscleMapCardProps> = ({ report, cardStyle }) => {
  const lp = useLayout();
  const [side, setSide] = useState<'front' | 'back'>('front');
  const [selectedId, setSelectedId] = useState<AnatomicalZoneId>('chest');

  const activeList = side === 'front' ? report.frontList : report.backList;
  const activeZone: MuscleZoneState =
    report.zones[selectedId]?.view === side
      ? report.zones[selectedId]
      : activeList[0];

  const handleSelectSide = (next: 'front' | 'back') => {
    setSide(next);
    const list = next === 'front' ? report.frontList : report.backList;
    if (list[0]) setSelectedId(list[0].id);
  };

  const handlePickZone = (id: AnatomicalZoneId) => {
    Haptics.selectionAsync();
    playSound('tap', lp.id);
    setSelectedId(id);
  };

  const zoneColor = (id: AnatomicalZoneId) => {
    const z = report.zones[id];
    const pal = STATUS_PALETTE[z.status];
    const isSel = activeZone?.id === id;
    return {
      fill: pal.fill,
      fillOpacity: isSel ? 0.95 : 0.72,
      stroke: isSel ? lp.ink : pal.stroke,
      strokeWidth: isSel ? 2.1 : 1.1,
    };
  };

  return (
    <View style={[styles.card, cardStyle]}>
      <View style={styles.rowBetween}>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={[styles.eyebrow, { fontFamily: lp.monoFont, color: lp.muted }]}>
            RECOVERY TELEMETRY // 96H
          </Text>
          <Text style={[styles.title, { fontFamily: lp.cardTitleFont, color: lp.ink }]}>
            Bản đồ phục hồi nhóm cơ
          </Text>
        </View>
        <TapeLabel
          text={`${report.overallReadinessPct}% READY`}
          bg={lp.accent2}
          color={lp.onAccent2}
          style={{ borderRadius: lp.chipRadius }}
        />
      </View>

      <SlidingSegmented
        options={[
          { key: 'front', label: 'Mặt trước' },
          { key: 'back', label: 'Mặt sau' },
        ]}
        value={side}
        onChange={(v) => handleSelectSide(v as 'front' | 'back')}
        trackBg={lp.surfaceAlt}
        trackBorder={lp.border}
        pillBg={lp.accent}
        activeColor={lp.onAccent}
        inactiveColor={lp.ink}
        fontFamily={lp.monoFont}
        fontSize={10.5}
        height={34}
        radius={lp.chipRadius}
      />

      {/* Split Visual Row: Anatomical SVG Body Map (Left) + Zone List (Right) */}
      <View style={styles.bodySplit}>
        <View
          style={[
            styles.svgStage,
            {
              backgroundColor: lp.surfaceAlt,
              borderColor: lp.border,
              borderRadius: lp.innerRadius,
            },
          ]}
        >
          <Svg width={132} height={224} viewBox="0 0 140 240">
            {/* Neutral Head & Neck Silhouette */}
            <Circle cx={70} cy={22} r={13} fill="rgba(148,163,184,0.35)" stroke="rgba(148,163,184,0.6)" strokeWidth={1} />
            <Rect x={64} y={35} width={12} height={8} rx={3} fill="rgba(148,163,184,0.32)" />

            {side === 'front' ? (
              <G>
                {/* Shoulders (Left & Right Delts) */}
                <G onPress={() => handlePickZone('shoulders')}>
                  <Path d="M44,44 C33,46 28,55 30,66 L44,64 Z" {...zoneColor('shoulders')} />
                  <Path d="M96,44 C107,46 112,55 110,66 L96,64 Z" {...zoneColor('shoulders')} />
                </G>

                {/* Chest (Left & Right Pecs) */}
                <G onPress={() => handlePickZone('chest')}>
                  <Path d="M46,45 L69,45 L69,73 L46,70 Z" {...zoneColor('chest')} />
                  <Path d="M71,45 L94,45 L94,70 L71,73 Z" {...zoneColor('chest')} />
                </G>

                {/* Biceps & Forearms */}
                <G onPress={() => handlePickZone('biceps')}>
                  <Rect x={26} y={68} width={14} height={46} rx={6} {...zoneColor('biceps')} />
                  <Rect x={100} y={68} width={14} height={46} rx={6} {...zoneColor('biceps')} />
                </G>

                {/* Abs / Core */}
                <G onPress={() => handlePickZone('core')}>
                  <Rect x={50} y={76} width={40} height={44} rx={7} {...zoneColor('core')} />
                </G>

                {/* Quads (Left & Right Thighs) */}
                <G onPress={() => handlePickZone('quads')}>
                  <Path d="M47,124 L68,124 L65,184 L48,184 Z" {...zoneColor('quads')} />
                  <Path d="M72,124 L93,124 L92,184 L75,184 Z" {...zoneColor('quads')} />
                </G>

                {/* Neutral lower shins */}
                <Rect x={49} y={188} width={14} height={40} rx={5} fill="rgba(148,163,184,0.28)" />
                <Rect x={77} y={188} width={14} height={40} rx={5} fill="rgba(148,163,184,0.28)" />
              </G>
            ) : (
              <G>
                {/* Upper Back / Traps / Lats */}
                <G onPress={() => handlePickZone('upper_back')}>
                  <Path d="M42,44 L98,44 L92,90 L48,90 Z" {...zoneColor('upper_back')} />
                </G>

                {/* Triceps */}
                <G onPress={() => handlePickZone('triceps')}>
                  <Rect x={26} y={62} width={14} height={48} rx={6} {...zoneColor('triceps')} />
                  <Rect x={100} y={62} width={14} height={48} rx={6} {...zoneColor('triceps')} />
                </G>

                {/* Lower Back */}
                <G onPress={() => handlePickZone('lower_back')}>
                  <Rect x={50} y={93} width={40} height={26} rx={6} {...zoneColor('lower_back')} />
                </G>

                {/* Glutes & Hamstrings */}
                <G onPress={() => handlePickZone('glutes_hams')}>
                  <Path d="M47,122 L69,122 L66,182 L48,182 Z" {...zoneColor('glutes_hams')} />
                  <Path d="M71,122 L93,122 L92,182 L74,182 Z" {...zoneColor('glutes_hams')} />
                </G>

                {/* Calves */}
                <G onPress={() => handlePickZone('calves')}>
                  <Rect x={49} y={186} width={15} height={42} rx={7} {...zoneColor('calves')} />
                  <Rect x={76} y={186} width={15} height={42} rx={7} {...zoneColor('calves')} />
                </G>
              </G>
            )}
          </Svg>
        </View>

        {/* Interactive Zone Selector List */}
        <View style={styles.zoneCol}>
          {activeList.map((z) => {
            const pal = STATUS_PALETTE[z.status];
            const selected = activeZone?.id === z.id;
            return (
              <Pressable
                key={z.id}
                onPress={() => handlePickZone(z.id)}
                style={[
                  styles.zoneChip,
                  {
                    backgroundColor: selected ? lp.oledBg : lp.surfaceAlt,
                    borderColor: selected ? pal.fill : lp.border,
                    borderRadius: lp.innerRadius,
                  },
                ]}
              >
                <View style={[styles.dot, { backgroundColor: pal.fill }]} />
                <Text
                  style={[
                    styles.zoneName,
                    {
                      fontFamily: lp.boldFont,
                      color: selected ? '#FFFFFF' : lp.ink,
                    },
                  ]}
                  numberOfLines={1}
                >
                  {z.label}
                </Text>
                <Text
                  style={[
                    styles.zonePct,
                    {
                      fontFamily: lp.monoFont,
                      color: selected ? pal.fill : pal.text,
                    },
                  ]}
                >
                  {z.recoveryPct}%
                </Text>
              </Pressable>
            );
          })}
        </View>
      </View>

      {/* Active Muscle Telemetry Detail Strip */}
      {activeZone && (
        <View
          style={[
            styles.detailBox,
            {
              backgroundColor: lp.surfaceAlt,
              borderColor: lp.border,
              borderRadius: lp.innerRadius,
            },
          ]}
        >
          <View style={styles.rowBetween}>
            <Text style={{ fontFamily: lp.boldFont, fontSize: 13, color: lp.ink }}>
              {activeZone.label} · {STATUS_PALETTE[activeZone.status].label}
            </Text>
            <Text style={{ fontFamily: lp.monoFont, fontSize: 10.5, color: lp.muted }}>
              {activeZone.status === 'ready'
                ? 'Đạt đỉnh 100%'
                : `~${activeZone.hoursToReady}h nữa hồi đủ`}
            </Text>
          </View>
          <Text style={{ fontFamily: lp.bodyFont, fontSize: 11.5, color: lp.muted }}>
            {activeZone.lastExerciseName
              ? `Gần nhất: ${activeZone.lastExerciseName} (${activeZone.hoursSinceLast ?? 0}h trước · ~${activeZone.recentEffectiveSets} hiệp hiệu dụng)`
              : 'Chưa chịu tải nặng trong 96 giờ qua — nhóm cơ đang sung sức.'}
          </Text>
        </View>
      )}

      {/* Smart Daily Split Recommendation */}
      <View
        style={[
          styles.recoBar,
          {
            backgroundColor: lp.oledBg,
            borderRadius: lp.innerRadius,
          },
        ]}
      >
        <Ionicons name="sparkles-outline" size={14} color="#D4FF00" />
        <Text style={{ fontFamily: lp.bodyFont, fontSize: 11.5, color: '#F7F6F0', flex: 1 }}>
          {report.recommendation}
        </Text>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  card: { padding: 15, gap: 11 },
  rowBetween: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  eyebrow: { fontFamily: MONO, fontSize: 9.5, letterSpacing: 0.8 },
  title: { fontFamily: DISPLAY, fontSize: 16, marginTop: 1 },
  bodySplit: {
    flexDirection: 'row',
    alignItems: 'stretch',
    gap: 10,
  },
  svgStage: {
    width: 142,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    paddingVertical: 6,
  },
  zoneCol: {
    flex: 1,
    minWidth: 0,
    justifyContent: 'space-between',
    gap: 6,
  },
  zoneChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderWidth: 1.2,
  },
  dot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  zoneName: {
    flex: 1,
    minWidth: 0,
    fontFamily: SANS_BOLD,
    fontSize: 12,
  },
  zonePct: {
    fontFamily: MONO,
    fontSize: 11,
    fontVariant: ['tabular-nums'],
  },
  detailBox: {
    padding: 11,
    borderWidth: 1,
    gap: 4,
  },
  recoBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
});
