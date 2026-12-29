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
    canvasBg: '#ECECE6',
    modalBg: '#ECECE6',
    cardVariant: 'light',
    cardBg: 'rgba(255,255,255,0.72)',
    surfaceAlt: 'rgba(255,255,255,0.52)',
    oledBg: '#141413',
    ink: '#151513',
    muted: '#5B5951',
    tertiary: '#807D73',
    canvasInk: '#151513',
    canvasMuted: '#5B5951',
    border: 'rgba(17,17,17,0.16)',
    borderStrong: '#151513',
    borderWidth: 1,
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
    canvasBg: '#FAF9F6',
    modalBg: '#FAF9F6',
    cardVariant: 'light',
    cardBg: 'rgba(255,255,255,0.68)',
    surfaceAlt: 'rgba(29,27,24,0.045)',
    oledBg: '#27241F',
    ink: '#1D1B18',
    muted: '#787268',
    tertiary: '#9C958B',
    canvasInk: '#1D1B18',
    canvasMuted: '#787268',
    border: 'rgba(29,27,24,0.09)',
    borderStrong: 'rgba(29,27,24,0.22)',
    borderWidth: 1,
    cardRadius: 24,
    innerRadius: 14,
    buttonRadius: 999,
    chipRadius: 999,
    inputRadius: 14,
    accent: '#1D1B18',
    onAccent: '#FAF9F6',
    accent2: '#8B7D6B',
    onAccent2: '#FAF9F6',
    accent3: '#3F6A52',
    positive: '#356847',
    danger: '#A63A32',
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
    canvasBg: '#EEF1F7',
    modalBg: '#EEF1F7',
    cardVariant: 'light',
    cardBg: 'rgba(255,255,255,0.74)',
    surfaceAlt: 'rgba(255,255,255,0.58)',
    oledBg: '#1C1C1E',
    ink: '#1D1D1F',
    muted: '#6C7280',
    tertiary: '#8E94A0',
    canvasInk: '#1D1D1F',
    canvasMuted: '#6C7280',
    border: 'rgba(255,255,255,0.88)',
    borderStrong: 'rgba(0,122,255,0.26)',
    borderWidth: 1,
    cardRadius: 26,
    innerRadius: 18,
    buttonRadius: 999,
    chipRadius: 999,
    inputRadius: 16,
    accent: '#007AFF',
    onAccent: '#FFFFFF',
    accent2: '#FF2D55',
    onAccent2: '#FFFFFF',
    accent3: '#30D158',
    positive: '#248A3D',
    danger: '#FF3B30',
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
    canvasBg: '#0B0C10',
    modalBg: '#101218',
    cardVariant: 'dark',
    cardBg: 'rgba(28,31,40,0.8)',
    surfaceAlt: 'rgba(255,255,255,0.08)',
    oledBg: '#0E2868',
    ink: '#FFFFFF',
    muted: '#A8B0C2',
    tertiary: '#70788A',
    canvasInk: '#FFFFFF',
    canvasMuted: '#A8B0C2',
    border: 'rgba(255,255,255,0.16)',
    borderStrong: 'rgba(255,255,255,0.34)',
    borderWidth: 1,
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
    canvasBg: '#09090B',
    modalBg: '#111114',
    cardVariant: 'dark',
    cardBg: 'rgba(24,24,29,0.82)',
    surfaceAlt: 'rgba(255,255,255,0.06)',
    oledBg: '#060608',
    ink: '#F3F2EE',
    muted: '#A2A29B',
    tertiary: '#6E6E68',
    canvasInk: '#F3F2EE',
    canvasMuted: '#A2A29B',
    border: 'rgba(255,255,255,0.14)',
    borderStrong: 'rgba(230,57,70,0.48)',
    borderWidth: 1,
    cardRadius: 24,
    innerRadius: 16,
    buttonRadius: 999,
    chipRadius: 999,
    inputRadius: 16,
    accent: '#E63946',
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
    canvasBg: '#EEF2F0',
    modalBg: '#EEF2F0',
    cardVariant: 'light',
    cardBg: 'rgba(255,255,255,0.78)',
    surfaceAlt: 'rgba(20,23,26,0.05)',
    oledBg: '#14171A',
    ink: '#14171A',
    muted: '#5B646C',
    tertiary: '#828C94',
    canvasInk: '#14171A',
    canvasMuted: '#5B646C',
    border: 'rgba(20,23,26,0.14)',
    borderStrong: '#14171A',
    borderWidth: 1,
    cardRadius: 20,
    innerRadius: 14,
    buttonRadius: 999,
    chipRadius: 999,
    inputRadius: 14,
    accent: '#16A34A',
    onAccent: '#FFFFFF',
    accent2: '#0057FF',
    onAccent2: '#FFFFFF',
    accent3: '#FF6024',
    positive: '#15803D',
    danger: '#DC2626',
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
    routeAccent: '#16A34A',
  },
  receipt: {
    id: 'receipt',
    index: '#7',
    name: 'Thermal Receipt',
    isDark: false, // inner paper is light crisp receipt!
    isPaperRoll: true,
    canvasBg: '#161C19',
    modalBg: '#FAFBF8',
    cardVariant: 'paper',
    cardBg: '#FAFBF8',
    surfaceAlt: '#ECEEE8',
    oledBg: '#181C19',
    ink: '#1C201C',
    muted: '#646962',
    tertiary: '#8B9188',
    canvasInk: '#FFFFFF',
    canvasMuted: '#A2ABA4',
    border: 'rgba(28,32,28,0.18)',
    borderStrong: 'rgba(28,32,28,0.34)',
    borderWidth: 1,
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
