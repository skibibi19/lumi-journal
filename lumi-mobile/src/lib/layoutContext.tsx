import React, { createContext, useContext } from 'react';
import { Platform } from 'react-native';
import type { LayoutMode } from '../types';
import { DISPLAY, DISPLAY_BLACK, MONO, SANS, SANS_BOLD } from '../theme';

export const SERIF_FONT = Platform.select({
  ios: 'Georgia',
  android: 'serif',
  default: 'Georgia, "Times New Roman", serif',
})!;

export interface LayoutSpec {
  id: LayoutMode;
  index: string;
  name: string;
  isDark: boolean;
  /** True for #7 Receipt where every screen wraps inside an elevated light paper roll on dark table bg. */
  isPaperRoll: boolean;
  /** Base canvas behind cards (for screens / modals). */
  canvasBg: string;
  /** Modal sheet background (light paper on receipt, frosted dark on darkroom/metro, etc.). */
  modalBg: string;
  /** Primary card surface variant for GlassCard. */
  cardVariant: 'light' | 'dark' | 'paper';
  /** Primary card background fallback (for raw Views/ScrollViews). */
  cardBg: string;
  /** Subtle nested surface inside cards (inputs, stat tiles, rows). */
  surfaceAlt: string;
  /** Dark OLED / contrast readout box bg. */
  oledBg: string;
  /** Ink & typography colors inside primary cards (on Receipt, dark ink on white paper!). */
  ink: string;
  muted: string;
  tertiary: string;
  /** Ink colors directly on the outer canvasBg (on Receipt, white text on dark table!). */
  canvasInk: string;
  canvasMuted: string;
  /** Hairline / border tone. */
  border: string;
  borderStrong: string;
  borderWidth: number;
  /** Radii across the entire design language. */
  cardRadius: number;
  innerRadius: number;
  buttonRadius: number;
  chipRadius: number;
  inputRadius: number;
  /** Accent palette native to the architecture. */
  accent: string;
  onAccent: string;
  accent2: string;
  onAccent2: string;
  accent3: string;
  positive: string;
  danger: string;
  /** Typography personality. */
  titleFont: string;
  titleItalic: boolean;
  titleUpper: boolean;
  titleSize: number;
  eyebrowFont: string;
  bodyFont: string;
  boldFont: string;
  cardTitleFont: string;
  monoFont: string;
  dividerStyle: 'solid' | 'dashed' | 'hairline' | 'none';
  /** Structural flavor flags. */
  metroHeaderGradient?: [string, string];
  routeAccent?: string;
}

export const LAYOUT_SPECS: Record<LayoutMode, LayoutSpec> = {
  field: {
    id: 'field',
    index: '#1',
    name: 'Field Instrument',
    isDark: false,
    isPaperRoll: false,
    canvasBg: '#E2E0D6',
    modalBg: '#E2E0D6',
    cardVariant: 'light',
    cardBg: 'rgba(255,255,255,0.88)',
    surfaceAlt: 'rgba(17,17,17,0.065)',
    oledBg: '#10100F',
    ink: '#0F0F0D',
    muted: '#45433C',
    tertiary: '#6D6A60',
    canvasInk: '#0F0F0D',
    canvasMuted: '#45433C',
    border: 'rgba(17,17,17,0.26)',
    borderStrong: '#0F0F0D',
    borderWidth: 1.4,
    cardRadius: 22,
    innerRadius: 15,
    buttonRadius: 16,
    chipRadius: 999,
    inputRadius: 14,
    accent: '#FF4D00',
    onAccent: '#111111',
    accent2: '#D4FF00',
    onAccent2: '#111111',
    accent3: '#0038FF',
    positive: '#16A34A',
    danger: '#E60023',
    titleFont: DISPLAY_BLACK,
    titleItalic: false,
    titleUpper: true,
    titleSize: 28,
    eyebrowFont: MONO,
    bodyFont: SANS,
    boldFont: SANS_BOLD,
    cardTitleFont: DISPLAY,
    monoFont: MONO,
    dividerStyle: 'solid',
  },
  kinfolk: {
    id: 'kinfolk',
    index: '#2',
    name: 'Kinfolk Ledger',
    isDark: false,
    isPaperRoll: false,
    canvasBg: '#EFE9DC',
    modalBg: '#EFE9DC',
    cardVariant: 'light',
    cardBg: 'rgba(255,255,255,0.92)',
    surfaceAlt: 'rgba(26,22,18,0.065)',
    oledBg: '#201B16',
    ink: '#181411',
    muted: '#5C544B',
    tertiary: '#847A6E',
    canvasInk: '#181411',
    canvasMuted: '#5C544B',
    border: 'rgba(24,20,17,0.18)',
    borderStrong: 'rgba(24,20,17,0.42)',
    borderWidth: 1,
    cardRadius: 24,
    innerRadius: 14,
    buttonRadius: 999,
    chipRadius: 999,
    inputRadius: 14,
    accent: '#181411',
    onAccent: '#FAF9F6',
    accent2: '#8C472E',
    onAccent2: '#FAF9F6',
    accent3: '#27543D',
    positive: '#27543D',
    danger: '#9E2A22',
    titleFont: SERIF_FONT,
    titleItalic: true,
    titleUpper: false,
    titleSize: 30,
    eyebrowFont: SANS,
    bodyFont: SANS,
    boldFont: SANS_BOLD,
    cardTitleFont: SERIF_FONT,
    monoFont: SANS_BOLD,
    dividerStyle: 'hairline',
  },
  apple: {
    id: 'apple',
    index: '#3',
    name: 'Apple Glass',
    isDark: false,
    isPaperRoll: false,
    canvasBg: '#DDE5F2',
    modalBg: '#DDE5F2',
    cardVariant: 'light',
    cardBg: 'rgba(255,255,255,0.9)',
    surfaceAlt: 'rgba(15,23,42,0.055)',
    oledBg: '#16161A',
    ink: '#141418',
    muted: '#525866',
    tertiary: '#7A8190',
    canvasInk: '#141418',
    canvasMuted: '#525866',
    border: 'rgba(15,23,42,0.13)',
    borderStrong: 'rgba(0,98,227,0.4)',
    borderWidth: 1,
    cardRadius: 26,
    innerRadius: 18,
    buttonRadius: 999,
    chipRadius: 999,
    inputRadius: 16,
    accent: '#0062E3',
    onAccent: '#FFFFFF',
    accent2: '#E01E4C',
    onAccent2: '#FFFFFF',
    accent3: '#179647',
    positive: '#17823F',
    danger: '#E02424',
    titleFont: DISPLAY,
    titleItalic: false,
    titleUpper: false,
    titleSize: 30,
    eyebrowFont: SANS_BOLD,
    bodyFont: SANS,
    boldFont: SANS_BOLD,
    cardTitleFont: SANS_BOLD,
    monoFont: SANS_BOLD,
    dividerStyle: 'none',
  },
  metro: {
    id: 'metro',
    index: '#4',
    name: 'Metro Block',
    isDark: true,
    isPaperRoll: false,
    canvasBg: '#06070C',
    modalBg: '#0B0D14',
    cardVariant: 'dark',
    cardBg: 'rgba(28,33,46,0.92)',
    surfaceAlt: 'rgba(255,255,255,0.11)',
    oledBg: '#0D2F7D',
    ink: '#FFFFFF',
    muted: '#C0C9DC',
    tertiary: '#8791A8',
    canvasInk: '#FFFFFF',
    canvasMuted: '#C0C9DC',
    border: 'rgba(255,255,255,0.24)',
    borderStrong: 'rgba(255,255,255,0.44)',
    borderWidth: 1.2,
    cardRadius: 24,
    innerRadius: 18,
    buttonRadius: 20,
    chipRadius: 999,
    inputRadius: 16,
    accent: '#0057FF',
    onAccent: '#FFFFFF',
    accent2: '#FFD043',
    onAccent2: '#1F1500',
    accent3: '#FF5400',
    positive: '#38C7B4',
    danger: '#FF5263',
    titleFont: DISPLAY_BLACK,
    titleItalic: false,
    titleUpper: false,
    titleSize: 28,
    eyebrowFont: SANS_BOLD,
    bodyFont: SANS,
    boldFont: SANS_BOLD,
    cardTitleFont: DISPLAY,
    monoFont: MONO,
    dividerStyle: 'none',
    metroHeaderGradient: ['#0057FF', '#0030B4'],
  },
  darkroom: {
    id: 'darkroom',
    index: '#5',
    name: '35mm Darkroom',
    isDark: true,
    isPaperRoll: false,
    canvasBg: '#050507',
    modalBg: '#0E0E12',
    cardVariant: 'dark',
    cardBg: 'rgba(24,24,31,0.92)',
    surfaceAlt: 'rgba(255,255,255,0.09)',
    oledBg: '#040406',
    ink: '#FFFFFF',
    muted: '#BFBFB5',
    tertiary: '#85857C',
    canvasInk: '#FFFFFF',
    canvasMuted: '#BFBFB5',
    border: 'rgba(255,255,255,0.22)',
    borderStrong: 'rgba(255,51,71,0.62)',
    borderWidth: 1,
    cardRadius: 24,
    innerRadius: 16,
    buttonRadius: 999,
    chipRadius: 999,
    inputRadius: 16,
    accent: '#CC2434',
    onAccent: '#FFFFFF',
    accent2: '#FFD166',
    onAccent2: '#14110B',
    accent3: '#FF6B77',
    positive: '#FFD166',
    danger: '#FF6B77',
    titleFont: MONO,
    titleItalic: false,
    titleUpper: true,
    titleSize: 24,
    eyebrowFont: MONO,
    bodyFont: SANS,
    boldFont: SANS_BOLD,
    cardTitleFont: MONO,
    monoFont: MONO,
    dividerStyle: 'hairline',
  },
  transit: {
    id: 'transit',
    index: '#6',
    name: 'Transit Timeline',
    isDark: false,
    isPaperRoll: false,
    canvasBg: '#DCE5E0',
    modalBg: '#DCE5E0',
    cardVariant: 'light',
    cardBg: 'rgba(255,255,255,0.92)',
    surfaceAlt: 'rgba(16,20,24,0.065)',
    oledBg: '#101417',
    ink: '#0F1316',
    muted: '#4A535B',
    tertiary: '#707A84',
    canvasInk: '#0F1316',
    canvasMuted: '#4A535B',
    border: 'rgba(16,20,24,0.20)',
    borderStrong: '#0F1316',
    borderWidth: 1.2,
    cardRadius: 20,
    innerRadius: 14,
    buttonRadius: 999,
    chipRadius: 999,
    inputRadius: 14,
    accent: '#12803B',
    onAccent: '#FFFFFF',
    accent2: '#0052E0',
    onAccent2: '#FFFFFF',
    accent3: '#E0531A',
    positive: '#12803B',
    danger: '#C91D1D',
    titleFont: DISPLAY_BLACK,
    titleItalic: false,
    titleUpper: false,
    titleSize: 27,
    eyebrowFont: MONO,
    bodyFont: SANS,
    boldFont: SANS_BOLD,
    cardTitleFont: DISPLAY,
    monoFont: MONO,
    dividerStyle: 'solid',
    routeAccent: '#12803B',
  },
  receipt: {
    id: 'receipt',
    index: '#7',
    name: 'Thermal Receipt',
    isDark: false,
    isPaperRoll: true,
    canvasBg: '#0F1412',
    modalBg: '#FFFFFF',
    cardVariant: 'paper',
    cardBg: '#FFFFFF',
    surfaceAlt: '#E2E6DE',
    oledBg: '#111512',
    ink: '#111512',
    muted: '#4C524B',
    tertiary: '#737A71',
    canvasInk: '#FFFFFF',
    canvasMuted: '#B8C2BA',
    border: 'rgba(17,21,18,0.28)',
    borderStrong: 'rgba(17,21,18,0.48)',
    borderWidth: 1.2,
    cardRadius: 18,
    innerRadius: 12,
    buttonRadius: 14,
    chipRadius: 999,
    inputRadius: 12,
    accent: '#181C19',
    onAccent: '#4ADE80',
    accent2: '#4ADE80',
    onAccent2: '#0C1F12',
    accent3: '#15803D',
    positive: '#15803D',
    danger: '#DC2626',
    titleFont: MONO,
    titleItalic: false,
    titleUpper: true,
    titleSize: 21,
    eyebrowFont: MONO,
    bodyFont: MONO,
    boldFont: MONO,
    cardTitleFont: MONO,
    monoFont: MONO,
    dividerStyle: 'dashed',
  },
};

export function getLayoutSpec(mode?: LayoutMode): LayoutSpec {
  return LAYOUT_SPECS[mode ?? 'field'] ?? LAYOUT_SPECS.field;
}

export const LayoutContext = createContext<LayoutSpec>(LAYOUT_SPECS.field);

export function useLayout(): LayoutSpec {
  return useContext(LayoutContext);
}
