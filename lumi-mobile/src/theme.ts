export const COLORS = {
  // Raw Matte Industrial Paper & Carbon Ink
  bg: '#ECEBE4', // raw anodized paper / newsprint
  surface: '#F7F6F0', // crisp instrument plate
  surfaceAlt: '#E2E0D6', // recessed well
  surfaceSubtle: '#E2E0D6',
  darkPlate: '#141413', // inverted OLED console panel
  darkBorder: '#2D2D2A',
  ink: '#111111', // stark carbon black
  inkSecondary: '#54524B', // industrial graphite
  inkTertiary: '#7B786F', // technical grey
  line: '#111111',
  lineSoft: 'rgba(17, 17, 17, 0.16)',
  lineStrong: '#111111',

  // High-Voltage Signal Accents
  signal: '#FF4D00', // Safety Orange (shutter, kcal, REC)
  signalSoft: 'rgba(255, 77, 0, 0.12)',
  volt: '#D4FF00', // Acid Volt (presets, active highlights, LIVE)
  voltDark: '#232B00',
  cobalt: '#0038FF', // Electric Ultramarine (AI, web search)
  cobaltSoft: 'rgba(0, 56, 255, 0.1)',
  crimson: '#E60023', // Destructive DEL
  crimsonSoft: 'rgba(230, 0, 35, 0.12)',
  mint: '#00C853',

  // Compatibility semantic aliases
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
} as const;

// Loaded via expo-font (@expo-google-fonts) with full Vietnamese diacritic support
export const MONO = 'JetBrainsMono_700Bold';
export const MONO_REG = 'JetBrainsMono_500Medium';
export const DISPLAY = 'BeVietnamPro_800ExtraBold';
export const DISPLAY_BLACK = 'BeVietnamPro_900Black';
export const SANS = 'BeVietnamPro_500Medium';
export const SANS_REG = 'BeVietnamPro_400Regular';
export const SANS_BOLD = 'BeVietnamPro_700Bold';

// Backwards alias for any remaining imports
export const SERIF = MONO;

// No fuzzy shadows in Anti-Algorithm mode — crisp ink frames only
export const CARD_SHADOW = {};
export const FLOATING_SHADOW = {};
