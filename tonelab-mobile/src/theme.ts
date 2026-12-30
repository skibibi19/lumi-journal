export const COLORS = {
  bg: '#ECEBE4', // Raw anodized paper / newsprint
  surface: '#F7F6F0', // Crisp instrument plate
  surfaceAlt: '#E2E0D6', // Recessed switch well
  ink: '#111111', // Carbon black structure & type
  inkMuted: '#5E5C54', // Industrial graphite secondary text
  inkFaint: '#9A978C', // Hairline labels / disabled keys
  signal: '#FF4D00', // Safety Orange — LIVE LED, flat/sharp alerts, primary action
  volt: '#D4FF00', // Acid Volt — IN-TUNE lock, hit, active presets
  cobalt: '#0038FF', // Electric Ultramarine — theory, reference tone, intervals
  darkPlate: '#141413', // Inverted OLED console panel
  darkGrid: '#282825', // Subtle OLED grid line
  darkMuted: '#8B897F', // Muted OLED text
  danger: '#D92D20', // Error / wrong note
  ok: '#1F9D55', // Subtle non-OLED success (prefer volt on dark)
  white: '#FFFFFF',
} as const;

export const FONTS = {
  display: 'BeVietnamPro_800ExtraBold',
  displayBlack: 'BeVietnamPro_900Black',
  bold: 'BeVietnamPro_700Bold',
  semi: 'BeVietnamPro_600SemiBold',
  medium: 'BeVietnamPro_500Medium',
  regular: 'BeVietnamPro_400Regular',
  mono: 'JetBrainsMono_500Medium',
  monoBold: 'JetBrainsMono_700Bold',
} as const;

export const BORDER = {
  width: 1.5,
  heavy: 2,
  radius: 4,
  radiusTight: 2,
  shadowOffset: 3,
} as const;
