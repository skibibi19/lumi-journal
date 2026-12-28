import React, { createContext, useContext } from 'react';
import { THEME_PRESETS, type ThemeId, type ThemePreset } from './lib/themePresets';

/**
 * Live mutable palette synced to the active ThemePreset so every existing
 * component automatically picks up fresh colors when the user switches themes.
 */
export const COLORS = {
  bg: '#ECEBE4',
  surface: '#F7F6F0',
  surfaceAlt: '#E2E0D6',
  surfaceSubtle: '#E2E0D6',
  darkPlate: '#141413',
  darkBorder: '#2D2D2A',
  ink: '#111111',
  inkSecondary: '#54524B',
  inkTertiary: '#7B786F',
  line: '#111111',
  lineSoft: 'rgba(17, 17, 17, 0.16)',
  lineStrong: '#111111',
  signal: '#FF4D00',
  signalSoft: 'rgba(255, 77, 0, 0.12)',
  volt: '#D4FF00',
  voltDark: '#232B00',
  cobalt: '#0038FF',
  cobaltSoft: 'rgba(0, 56, 255, 0.1)',
  crimson: '#E60023',
  crimsonSoft: 'rgba(230, 0, 35, 0.12)',
  mint: '#00C853',
  terracotta: '#FF4D00',
  terracottaSoft: 'rgba(255, 77, 0, 0.12)',
  apricot: '#FF7A00',
  sage: '#111111',
  sageSoft: 'rgba(17, 17, 17, 0.08)',
  ochre: '#D4FF00',
  ochreSoft: '#D4FF00',
  plum: '#111111',
  plumSoft: 'rgba(17, 17, 17, 0.08)',
  rose: '#E60023',
  roseSoft: 'rgba(230, 0, 35, 0.12)',
  blue: '#0038FF',
  blueSoft: 'rgba(0, 56, 255, 0.1)',
  calorie: '#FF4D00',
  calorieStart: '#FF4D00',
  calorieEnd: '#FF4D00',
  calorieSoft: 'rgba(255, 77, 0, 0.14)',
  calorieText: '#CC3D00',
  protein: '#D4FF00',
  carbs: '#0038FF',
  fat: '#FF4D00',
  diary: '#111111',
  diarySoft: '#D4FF00',
  danger: '#E60023',
  dangerSoft: 'rgba(230, 0, 35, 0.12)',
  successSoft: '#D4FF00',
  successText: '#111111',
  warnSoft: 'rgba(255, 77, 0, 0.14)',
  warnText: '#CC3D00',
};

export function applyThemeToColors(preset: ThemePreset) {
  const c = preset.colors;
  COLORS.bg = c.bg;
  COLORS.surface = c.surface;
  COLORS.surfaceAlt = c.surfaceAlt;
  COLORS.surfaceSubtle = c.surfaceAlt;
  COLORS.darkPlate = c.darkPlate;
  COLORS.ink = c.ink;
  COLORS.inkSecondary = c.inkSecondary;
  COLORS.inkTertiary = c.inkTertiary;
  COLORS.line = c.line;
  COLORS.lineStrong = c.line;
  COLORS.signal = c.signal;
  COLORS.terracotta = c.signal;
  COLORS.calorie = c.signal;
  COLORS.calorieStart = c.signal;
  COLORS.calorieEnd = c.signal;
  COLORS.calorieText = c.signal;
  COLORS.volt = c.volt;
  COLORS.ochre = c.volt;
  COLORS.ochreSoft = c.volt;
  COLORS.diarySoft = c.volt;
  COLORS.successSoft = c.volt;
  COLORS.successText = c.onVolt;
  COLORS.cobalt = c.cobalt;
  COLORS.blue = c.cobalt;
  COLORS.carbs = c.cobalt;
  COLORS.fat = c.signal;
  COLORS.protein = c.ink;
}

export const MONO = 'JetBrainsMono_700Bold';
export const MONO_REG = 'JetBrainsMono_500Medium';
export const DISPLAY = 'BeVietnamPro_800ExtraBold';
export const DISPLAY_BLACK = 'BeVietnamPro_900Black';
export const SANS = 'BeVietnamPro_500Medium';
export const SANS_REG = 'BeVietnamPro_400Regular';
export const SANS_BOLD = 'BeVietnamPro_700Bold';
export const SERIF = MONO;

export const CARD_SHADOW = {};
export const FLOATING_SHADOW = {};

interface ThemeContextValue {
  theme: ThemePreset;
  setThemeId: (id: ThemeId) => void;
}

export const ThemeContext = createContext<ThemeContextValue>({
  theme: THEME_PRESETS[0],
  setThemeId: () => {},
});

export function useTheme() {
  return useContext(ThemeContext);
}
