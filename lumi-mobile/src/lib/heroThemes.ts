import type {
  AnimeLayoutId,
  CustomHeroConfig,
  HeroAuraPreset,
  HeroBlendMode,
  HeroIntensity,
  HeroMotionStyle,
} from '../types';

export interface HeroPaletteSpec {
  id: Exclude<HeroAuraPreset, 'auto'>;
  label: string;
  subtitle: string;
  defaultMotion: HeroMotionStyle;
  defaultRuneRing: boolean;
  defaultLightning: boolean;
  cardGrad: [string, string];
  auraOuter: string;
  auraInner: string;
  auraWisp: string;
  borderGlow: string;
  primary: string;
  onPrimary: string;
  secondary: string;
  onSecondary: string;
  xpFill: string;
  scrimLeft: string;
  scrimMid: string;
  rainColor: string;
  flashColor: string;
}

export const HERO_AURA_SPECS: Record<Exclude<HeroAuraPreset, 'auto'>, HeroPaletteSpec> = {
  cursed: {
    id: 'cursed',
    label: 'Chú lực',
    subtitle: 'Tím điện & Cyan',
    defaultMotion: 'embers',
    defaultRuneRing: false,
    defaultLightning: false,
    cardGrad: ['#100E22', '#06060D'],
    auraOuter: '#7C5CFF',
    auraInner: '#C4B5FD',
    auraWisp: '#00E5FF',
    borderGlow: 'rgba(139,92,246,0.68)',
    primary: '#6D4AFF',
    onPrimary: '#FFFFFF',
    secondary: '#C4B5FD',
    onSecondary: '#140B2D',
    xpFill: '#00E5FF',
    scrimLeft: 'rgba(6,6,14,0.92)',
    scrimMid: 'rgba(6,6,14,0.62)',
    rainColor: 'rgba(216,204,255,0.48)',
    flashColor: '#EAE4FF',
  },
  monarch: {
    id: 'monarch',
    label: 'Quân vương',
    subtitle: 'Lam bóng tối & Cổ ngữ',
    defaultMotion: 'runes',
    defaultRuneRing: true,
    defaultLightning: false,
    cardGrad: ['#0D1029', '#050612'],
    auraOuter: '#5D3CFF',
    auraInner: '#38BDF8',
    auraWisp: '#A78BFA',
    borderGlow: 'rgba(56,189,248,0.68)',
    primary: '#5B3EFF',
    onPrimary: '#FFFFFF',
    secondary: '#38BDF8',
    onSecondary: '#03131E',
    xpFill: '#00E5FF',
    scrimLeft: 'rgba(6,6,16,0.92)',
    scrimMid: 'rgba(8,10,24,0.64)',
    rainColor: 'rgba(186,230,253,0.48)',
    flashColor: '#E0F2FE',
  },
  gotham: {
    id: 'gotham',
    label: 'Gotham',
    subtitle: 'Đỏ mưa & Sấm chớp',
    defaultMotion: 'rain',
    defaultRuneRing: false,
    defaultLightning: true,
    cardGrad: ['#3A0508', '#0C0203'],
    auraOuter: '#DC2626',
    auraInner: '#FF4545',
    auraWisp: '#FCA5A5',
    borderGlow: 'rgba(239,68,68,0.72)',
    primary: '#B91C1C',
    onPrimary: '#FFFFFF',
    secondary: '#FF4D4D',
    onSecondary: '#1C0303',
    xpFill: '#EF4444',
    scrimLeft: 'rgba(18,2,4,0.92)',
    scrimMid: 'rgba(26,4,6,0.66)',
    rainColor: 'rgba(255,220,220,0.52)',
    flashColor: '#FFE5E5',
  },
  solar: {
    id: 'solar',
    label: 'Hỏa diệm',
    subtitle: 'Cam vàng rực cháy',
    defaultMotion: 'aura',
    defaultRuneRing: false,
    defaultLightning: false,
    cardGrad: ['#260D04', '#0B0402'],
    auraOuter: '#EA580C',
    auraInner: '#FBBF24',
    auraWisp: '#FB923C',
    borderGlow: 'rgba(251,146,60,0.72)',
    primary: '#C2410C',
    onPrimary: '#FFFFFF',
    secondary: '#FBBF24',
    onSecondary: '#1F1002',
    xpFill: '#F59E0B',
    scrimLeft: 'rgba(18,6,2,0.92)',
    scrimMid: 'rgba(28,10,4,0.64)',
    rainColor: 'rgba(254,215,170,0.48)',
    flashColor: '#FFEDD5',
  },
  emerald: {
    id: 'emerald',
    label: 'Lục bảo',
    subtitle: 'Xanh ngọc & Khí năng',
    defaultMotion: 'runes',
    defaultRuneRing: true,
    defaultLightning: false,
    cardGrad: ['#041E17', '#020B08'],
    auraOuter: '#059669',
    auraInner: '#34D399',
    auraWisp: '#A7F3D0',
    borderGlow: 'rgba(52,211,153,0.68)',
    primary: '#047857',
    onPrimary: '#FFFFFF',
    secondary: '#34D399',
    onSecondary: '#022017',
    xpFill: '#10B981',
    scrimLeft: 'rgba(2,14,10,0.92)',
    scrimMid: 'rgba(4,24,18,0.62)',
    rainColor: 'rgba(167,243,208,0.46)',
    flashColor: '#D1FAE5',
  },
  noir: {
    id: 'noir',
    label: 'Noir',
    subtitle: 'Bạc lạnh & Mưa đêm',
    defaultMotion: 'rain',
    defaultRuneRing: false,
    defaultLightning: true,
    cardGrad: ['#171A21', '#07080B'],
    auraOuter: '#64748B',
    auraInner: '#E2E8F0',
    auraWisp: '#93C5FD',
    borderGlow: 'rgba(203,213,225,0.58)',
    primary: '#334155',
    onPrimary: '#FFFFFF',
    secondary: '#E2E8F0',
    onSecondary: '#0F172A',
    xpFill: '#38BDF8',
    scrimLeft: 'rgba(7,8,12,0.92)',
    scrimMid: 'rgba(14,16,22,0.62)',
    rainColor: 'rgba(226,232,240,0.48)',
    flashColor: '#F1F5F9',
  },
};

export const HERO_AURA_OPTIONS: Array<{ id: HeroAuraPreset; label: string; dot: string }> = [
  { id: 'auto', label: 'Tự động', dot: '#FFFFFF' },
  { id: 'cursed', label: 'Chú lực', dot: '#7C5CFF' },
  { id: 'monarch', label: 'Quân vương', dot: '#38BDF8' },
  { id: 'gotham', label: 'Gotham', dot: '#EF4444' },
  { id: 'solar', label: 'Hỏa diệm', dot: '#F59E0B' },
  { id: 'emerald', label: 'Lục bảo', dot: '#10B981' },
  { id: 'noir', label: 'Noir', dot: '#CBD5E1' },
];

export const HERO_MOTION_OPTIONS: Array<{ id: HeroMotionStyle; label: string }> = [
  { id: 'embers', label: 'Tàn lửa' },
  { id: 'rain', label: 'Mưa rơi' },
  { id: 'runes', label: 'Cổ ngữ' },
  { id: 'aura', label: 'Sóng khí' },
  { id: 'pulse', label: 'Tĩnh lặng' },
];

export const HERO_BLEND_OPTIONS: Array<{ key: HeroBlendMode; label: string }> = [
  { key: 'fade', label: 'Hòa nền' },
  { key: 'full', label: 'Toàn thẻ' },
  { key: 'cutout', label: 'Tách nền' },
];

export const HERO_INTENSITY_OPTIONS: Array<{ key: HeroIntensity; label: string }> = [
  { key: 'soft', label: 'Nhẹ' },
  { key: 'medium', label: 'Vừa' },
  { key: 'high', label: 'Mạnh' },
];

export const LAYOUT_TO_DEFAULT_AURA: Record<AnimeLayoutId, Exclude<HeroAuraPreset, 'auto'>> = {
  jujutsu: 'cursed',
  clover: 'monarch',
  slayer: 'gotham',
};

export const INTENSITY_MULT: Record<HeroIntensity, { glow: number; particleCount: number; floatAmp: number }> = {
  soft: { glow: 0.65, particleCount: 4, floatAmp: 3 },
  medium: { glow: 1.0, particleCount: 7, floatAmp: 5 },
  high: { glow: 1.32, particleCount: 11, floatAmp: 8 },
};

export function createDefaultCustomHero(
  layoutMode: AnimeLayoutId,
  photoUri: string,
  isPngCutout: boolean
): CustomHeroConfig {
  const base = HERO_AURA_SPECS[LAYOUT_TO_DEFAULT_AURA[layoutMode]];
  return {
    photoUri,
    auraPreset: 'auto',
    motionStyle: base.defaultMotion,
    blendMode: isPngCutout ? 'cutout' : 'fade',
    intensity: 'medium',
    scale: 1.0,
    focusY: 0,
    showRuneRing: isPngCutout ? true : base.defaultRuneRing,
    showLightning: base.defaultLightning,
    updatedAt: new Date().toISOString(),
  };
}

export function resolveHeroPalette(
  layoutMode: AnimeLayoutId,
  auraPreset?: HeroAuraPreset
): HeroPaletteSpec {
  if (!auraPreset || auraPreset === 'auto') {
    return HERO_AURA_SPECS[LAYOUT_TO_DEFAULT_AURA[layoutMode]];
  }
  return HERO_AURA_SPECS[auraPreset] ?? HERO_AURA_SPECS[LAYOUT_TO_DEFAULT_AURA[layoutMode]];
}

export function getHeroIntensityParams(intensity?: HeroIntensity) {
  return INTENSITY_MULT[intensity ?? 'medium'] ?? INTENSITY_MULT.medium;
}

export function isValidCustomHero(h?: CustomHeroConfig | null): h is CustomHeroConfig {
  return Boolean(h && typeof h.photoUri === 'string' && h.photoUri.trim().length > 0);
}
