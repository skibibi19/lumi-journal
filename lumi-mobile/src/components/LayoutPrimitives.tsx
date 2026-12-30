import React from 'react';
import {
  StyleSheet,
  Text,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { useLayout } from '../lib/layoutContext';
import { GlassCard } from './LiquidGlass';

interface LayoutScreenHeaderProps {
  eyebrow: string;
  title: string;
  right?: React.ReactNode;
  accentColor?: string;
  /** Set true when rendered directly on the dark outer canvas (e.g. AIScreen on #7 Receipt). */
  onOuterCanvas?: boolean;
}

/**
 * Renders 7 genuinely distinct screen header anatomies across ALL tabs:
 * - #1 Field: mono eyebrow + uppercase black title + crisp rule
 * - #2 Kinfolk: quiet italic Georgia Serif + delicate hairline
 * - #3 Apple Glass: rounded clean SF-style title, zero heavy rule
 * - #4 Metro Block: vivid rounded glossy gradient block banner
 * - #5 Darkroom: cinema mono header + safelight crimson pip
 * - #6 Transit: vertical colored route line + station title
 * - #7 Receipt: centered dashed thermal ledger masthead
 */
export const LayoutScreenHeader: React.FC<LayoutScreenHeaderProps> = ({
  eyebrow,
  title,
  right,
  accentColor,
  onOuterCanvas,
}) => {
  const lp = useLayout();
  const displayTitle = lp.titleUpper ? title.toUpperCase() : title;

  if (lp.id === 'metro') {
    return (
      <LinearGradient
        colors={lp.metroHeaderGradient ?? ['#0057FF', '#0030B4']}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={styles.metroBanner}
      >
        <View style={{ flex: 1 }}>
          <Text style={[styles.eyebrowBase, { fontFamily: lp.eyebrowFont, color: 'rgba(255,255,255,0.78)' }]}>
            {eyebrow}
          </Text>
          <Text
            style={{
              fontFamily: lp.titleFont,
              fontSize: lp.titleSize,
              color: '#FFFFFF',
              letterSpacing: -0.5,
              marginTop: 1,
            }}
            numberOfLines={1}
          >
            {displayTitle}
          </Text>
        </View>
        {right}
      </LinearGradient>
    );
  }

  if (lp.id === 'receipt') {
    return (
      <View
        style={[
          styles.rcHeader,
          onOuterCanvas && {
            backgroundColor: '#FFFFFF',
            borderRadius: 18,
            paddingHorizontal: 14,
            paddingTop: 12,
            borderBottomWidth: 0,
          },
        ]}
      >
        <View style={styles.rcStamp}>
          <Text style={[styles.eyebrowBase, { fontFamily: lp.monoFont, color: '#1C201C' }]}>
            {eyebrow}
          </Text>
        </View>
        <Text
          style={{
            fontFamily: lp.titleFont,
            fontSize: lp.titleSize,
            color: lp.ink,
            letterSpacing: 2,
            textAlign: 'center',
          }}
        >
          {displayTitle}
        </Text>
        {right ? <View style={{ marginTop: 4 }}>{right}</View> : null}
      </View>
    );
  }

  if (lp.id === 'transit') {
    const barColor = accentColor ?? lp.routeAccent ?? '#12803B';
    return (
      <View style={[styles.rowHeader, { paddingLeft: 2 }]}>
        <View style={[styles.transitPillBar, { backgroundColor: barColor }]} />
        <View style={{ flex: 1 }}>
          <Text style={[styles.eyebrowBase, { fontFamily: lp.eyebrowFont, color: barColor }]}>
            {eyebrow}
          </Text>
          <Text
            style={{
              fontFamily: lp.titleFont,
              fontSize: lp.titleSize,
              color: lp.ink,
              letterSpacing: -0.4,
            }}
            numberOfLines={1}
          >
            {displayTitle}
          </Text>
        </View>
        {right}
      </View>
    );
  }

  if (lp.id === 'darkroom') {
    return (
      <View style={[styles.rowHeader, { borderBottomWidth: 1, borderBottomColor: 'rgba(255,255,255,0.14)', paddingBottom: 9 }]}>
        <View style={{ flex: 1 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: '#E63946' }} />
            <Text style={[styles.eyebrowBase, { fontFamily: lp.eyebrowFont, color: '#FFD166' }]}>
              {eyebrow}
            </Text>
          </View>
          <Text
            style={{
              fontFamily: lp.titleFont,
              fontSize: lp.titleSize,
              color: lp.ink,
              letterSpacing: 1.4,
              marginTop: 2,
            }}
            numberOfLines={1}
          >
            {displayTitle}
          </Text>
        </View>
        {right}
      </View>
    );
  }

  if (lp.id === 'kinfolk') {
    return (
      <View style={[styles.rowHeader, { borderBottomWidth: 1, borderBottomColor: 'rgba(29,27,24,0.1)', paddingBottom: 9 }]}>
        <View style={{ flex: 1 }}>
          <Text style={[styles.eyebrowBase, { fontFamily: lp.eyebrowFont, color: lp.muted, letterSpacing: 0.4 }]}>
            {eyebrow}
          </Text>
          <Text
            style={{
              fontFamily: lp.titleFont,
              fontStyle: 'italic',
              fontSize: lp.titleSize,
              color: lp.ink,
              marginTop: 1,
            }}
            numberOfLines={1}
          >
            {displayTitle}
          </Text>
        </View>
        {right}
      </View>
    );
  }

  if (lp.id === 'apple') {
    return (
      <View style={styles.rowHeader}>
        <View style={{ flex: 1 }}>
          <Text style={[styles.eyebrowBase, { fontFamily: lp.eyebrowFont, color: lp.accent, letterSpacing: 0.2 }]}>
            {eyebrow}
          </Text>
          <Text
            style={{
              fontFamily: lp.titleFont,
              fontSize: lp.titleSize,
              color: lp.ink,
              letterSpacing: -0.6,
            }}
            numberOfLines={1}
          >
            {displayTitle}
          </Text>
        </View>
        {right}
      </View>
    );
  }

  // #1 Field Instrument
  return (
    <View style={[styles.rowHeader, { borderBottomWidth: 1.5, borderBottomColor: lp.borderStrong, paddingBottom: 8 }]}>
      <View style={{ flex: 1 }}>
        <Text style={[styles.eyebrowBase, { fontFamily: lp.eyebrowFont, color: lp.muted }]}>
          {eyebrow}
        </Text>
        <Text
          style={{
            fontFamily: lp.titleFont,
            fontSize: lp.titleSize,
            color: lp.ink,
            letterSpacing: -0.5,
          }}
          numberOfLines={1}
        >
          {displayTitle}
        </Text>
      </View>
      {right}
    </View>
  );
};

interface LayoutCardProps {
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  contentStyle?: StyleProp<ViewStyle>;
  routeColor?: string;
}

/**
 * Architecture-aware container for cards/panels across EVERY screen:
 * - #7 Receipt: flat thermal sub-section with dashed bottom separator (lives inside Paper Roll!)
 * - #6 Transit: frosted rounded card with crisp left station bar
 * - #4 Metro / #5 Darkroom: smoked dark Liquid Glass
 * - #1 Field / #2 Kinfolk / #3 Apple: frosted light Liquid Glass w/ tuned radii
 */
export const LayoutCard: React.FC<LayoutCardProps> = ({
  children,
  style,
  contentStyle,
  routeColor,
}) => {
  const lp = useLayout();

  if (lp.isPaperRoll) {
    return (
      <View style={[styles.rcSection, style]}>
        <View style={contentStyle}>{children}</View>
      </View>
    );
  }

  if (lp.id === 'transit') {
    return (
      <GlassCard
        variant="light"
        radius={lp.cardRadius}
        style={style}
        contentStyle={[{ flexDirection: 'row', overflow: 'hidden' }]}
      >
        <View
          style={{
            width: 4,
            backgroundColor: routeColor ?? lp.routeAccent ?? '#12803B',
          }}
        />
        <View style={[{ flex: 1 }, contentStyle]}>{children}</View>
      </GlassCard>
    );
  }

  return (
    <GlassCard
      variant={lp.cardVariant}
      radius={lp.cardRadius}
      style={style}
      contentStyle={contentStyle}
    >
      {children}
    </GlassCard>
  );
};

/**
 * Wraps the entire scrollable body of a screen in a floating perforated
 * thermal paper roll when layoutMode === 'receipt'; transparent passthrough otherwise.
 */
export const LayoutPaperShell: React.FC<{
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
}> = ({ children, style }) => {
  const lp = useLayout();
  if (!lp.isPaperRoll) {
    return <View style={[{ gap: 13 }, style]}>{children}</View>;
  }
  return (
    <View style={[styles.rcShadow, style]}>
      <View style={styles.rcRoll}>{children}</View>
      <View style={styles.rcScallopRow}>
        {Array.from({ length: 24 }).map((_, i) => (
          <View key={i} style={styles.rcTooth} />
        ))}
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  rowHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  eyebrowBase: {
    fontSize: 9.5,
    letterSpacing: 0.9,
  },
  metroBanner: {
    borderRadius: 24,
    paddingHorizontal: 16,
    paddingVertical: 15,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.22)',
  },
  transitPillBar: {
    width: 5,
    height: 38,
    borderRadius: 99,
  },
  rcHeader: {
    alignItems: 'center',
    gap: 5,
    borderBottomWidth: 1.2,
    borderStyle: 'dashed',
    borderColor: 'rgba(17,21,18,0.36)',
    paddingBottom: 12,
  },
  rcStamp: {
    backgroundColor: 'rgba(17,21,18,0.09)',
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: 999,
  },
  rcSection: {
    borderBottomWidth: 1.2,
    borderStyle: 'dashed',
    borderColor: 'rgba(17,21,18,0.32)',
    paddingBottom: 12,
  },
  rcShadow: {
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 18 },
    shadowOpacity: 0.58,
    shadowRadius: 26,
    elevation: 14,
  },
  rcRoll: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: 16,
    gap: 14,
  },
  rcScallopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    backgroundColor: '#FFFFFF',
    height: 10,
    overflow: 'hidden',
    borderBottomLeftRadius: 6,
    borderBottomRightRadius: 6,
  },
  rcTooth: {
    width: 11,
    height: 11,
    borderRadius: 6,
    backgroundColor: '#0F1412',
    marginTop: 4,
  },
});
