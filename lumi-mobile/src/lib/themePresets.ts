export type ThemeId = 'field' | 'risograph' | 'obsidian' | 'botanical' | 'minimal';

export interface ThemePreset {
  id: ThemeId;
  name: string;
  tag: string;
  description: string;
  isDark: boolean;
  showDotGrid: boolean;
  radius: number; // cards corner radius
  borderWidth: number;
  colors: {
    bg: string;
    surface: string;
    surfaceAlt: string;
    darkPlate: string;
    ink: string;
    inkSecondary: string;
    inkTertiary: string;
    line: string;
    signal: string; // primary hero accent (calories, shutter, save)
    volt: string; // secondary highlight (active keys, presets, badges)
    cobalt: string; // AI / research / accent 3
    onDark: string;
    onSignal: string;
    onVolt: string;
    dotColor: string;
  };
}

export const THEME_PRESETS: ThemePreset[] = [
  {
    id: 'field',
    name: 'Field Instrument',
    tag: 'ANTI-ALGO',
    description: 'Giấy kỹ thuật thô, viền đen sắc, cam an toàn & xanh axit.',
    isDark: false,
    showDotGrid: true,
    radius: 4,
    borderWidth: 1.5,
    colors: {
      bg: '#ECEBE4',
      surface: '#F7F6F0',
      surfaceAlt: '#E2E0D6',
      darkPlate: '#141413',
      ink: '#111111',
      inkSecondary: '#54524B',
      inkTertiary: '#7B786F',
      line: '#111111',
      signal: '#FF4D00',
      volt: '#D4FF00',
      cobalt: '#0038FF',
      onDark: '#ECEBE4',
      onSignal: '#111111',
      onVolt: '#111111',
      dotColor: 'rgba(17,17,17,0.12)',
    },
  },
  {
    id: 'risograph',
    name: 'Tokyo Risograph',
    tag: 'ART ZINE',
    description: 'Giấy kem in zine, mực chàm indigo, hồng neon & vàng nắng.',
    isDark: false,
    showDotGrid: true,
    radius: 10,
    borderWidth: 1.5,
    colors: {
      bg: '#FAF2E1',
      surface: '#FFFBF0',
      surfaceAlt: '#F0E4CC',
      darkPlate: '#1E2A5E',
      ink: '#1E2A5E',
      inkSecondary: '#525E8A',
      inkTertiary: '#7C85A8',
      line: '#1E2A5E',
      signal: '#FF4772',
      volt: '#FFD23F',
      cobalt: '#0F8B8D',
      onDark: '#FAF2E1',
      onSignal: '#1E2A5E',
      onVolt: '#1E2A5E',
      dotColor: 'rgba(30,42,94,0.11)',
    },
  },
  {
    id: 'obsidian',
    name: 'OLED Night',
    tag: 'DARK ART',
    description: 'Nền đen sâu tương phản cao, lime phát sáng & coral neon.',
    isDark: true,
    showDotGrid: true,
    radius: 8,
    borderWidth: 1.2,
    colors: {
      bg: '#0E1016',
      surface: '#171A23',
      surfaceAlt: '#222634',
      darkPlate: '#08090C',
      ink: '#F2F3F7',
      inkSecondary: '#A2A8BA',
      inkTertiary: '#72788C',
      line: '#34394B',
      signal: '#FF5C38',
      volt: '#CCFF00',
      cobalt: '#4C8DFF',
      onDark: '#F2F3F7',
      onSignal: '#0E1016',
      onVolt: '#0E1016',
      dotColor: 'rgba(242,243,247,0.08)',
    },
  },
  {
    id: 'botanical',
    name: 'Atelier Sage',
    tag: 'STUDIO',
    description: 'Giấy xanh sage dịu mắt, mực rừng sâu, đất nung & vàng bơ.',
    isDark: false,
    showDotGrid: false,
    radius: 14,
    borderWidth: 1.2,
    colors: {
      bg: '#EEF1E8',
      surface: '#FBFBF7',
      surfaceAlt: '#DFE5D6',
      darkPlate: '#1F3028',
      ink: '#1B2C24',
      inkSecondary: '#54665D',
      inkTertiary: '#7D8C84',
      line: '#2B4237',
      signal: '#D96441',
      volt: '#E5C158',
      cobalt: '#436A89',
      onDark: '#EEF1E8',
      onSignal: '#FBFBF7',
      onVolt: '#1B2C24',
      dotColor: 'rgba(27,44,36,0.07)',
    },
  },
  {
    id: 'minimal',
    name: 'Pure Minimal',
    tag: 'MINIMAL',
    description: 'Tối giản thanh thoát, nền xám sương trắng, viền mảnh & xanh dịu.',
    isDark: false,
    showDotGrid: false,
    radius: 18,
    borderWidth: 1,
    colors: {
      bg: '#F5F5F7',
      surface: '#FFFFFF',
      surfaceAlt: '#ECECF0',
      darkPlate: '#1D1D1F',
      ink: '#1D1D1F',
      inkSecondary: '#6E6E73',
      inkTertiary: '#8E8E93',
      line: 'rgba(0,0,0,0.12)',
      signal: '#0071E3',
      volt: '#1D1D1F',
      cobalt: '#5E5CE6',
      onDark: '#FFFFFF',
      onSignal: '#FFFFFF',
      onVolt: '#FFFFFF',
      dotColor: 'rgba(0,0,0,0.04)',
    },
  },
];

export function getThemePreset(id?: ThemeId): ThemePreset {
  return THEME_PRESETS.find((t) => t.id === id) ?? THEME_PRESETS[0];
}
