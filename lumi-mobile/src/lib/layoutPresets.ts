import type { LayoutMode } from '../types';

export interface LayoutPreset {
  id: LayoutMode;
  index: string;
  name: string;
  subtitle: string;
  isDarkDefault: boolean;
  canvasBg: string;
  glassBg: string;
  glassBorder: string;
  glassText: string;
  glassMuted: string;
  accent: string;
  accentSoft: string;
  dockStyle: 'dark-glass' | 'light-pill' | 'underline-pill' | 'word-glass' | 'shutter-glass' | 'route-pill' | 'stamp-top' | 'cursed-dock' | 'grimoire-dock' | 'blade-dock';
  isAnimeLive?: boolean;
  swatches: [string, string, string];
}

/**
 * 10 SOFT-ROUNDED × LIQUID GLASS + ANIME LIVE RPG ARCHITECTURES (#1 -> #10).
 */
export const LAYOUT_PRESETS: LayoutPreset[] = [
  {
    id: 'field',
    index: '#1',
    name: 'Field Instrument',
    subtitle: 'OLED LED VU-Meter bo mềm · Dock kính khói',
    isDarkDefault: false,
    canvasBg: '#ECECE6',
    glassBg: 'rgba(255,255,255,0.68)',
    glassBorder: 'rgba(255,255,255,0.82)',
    glassText: '#151513',
    glassMuted: '#605E55',
    accent: '#FF4D00',
    accentSoft: '#D4FF00',
    dockStyle: 'dark-glass',
    swatches: ['#141413', '#FF4D00', '#D4FF00'],
  },
  {
    id: 'kinfolk',
    index: '#2',
    name: 'Kinfolk Ledger',
    subtitle: 'Sổ tay kính sương · Serif thoáng, kẻ mảnh',
    isDarkDefault: false,
    canvasBg: '#FAF9F6',
    glassBg: 'rgba(255,255,255,0.64)',
    glassBorder: 'rgba(255,255,255,0.85)',
    glassText: '#1D1B18',
    glassMuted: '#787268',
    accent: '#1D1B18',
    accentSoft: '#E9E4D8',
    dockStyle: 'underline-pill',
    swatches: ['#FAF9F6', '#1D1B18', '#A69A86'],
  },
  {
    id: 'apple',
    index: '#3',
    name: 'Apple Glass',
    subtitle: 'Activity Rings đồng tâm · Floating Pill iOS',
    isDarkDefault: false,
    canvasBg: '#EEF1F7',
    glassBg: 'rgba(255,255,255,0.68)',
    glassBorder: 'rgba(255,255,255,0.9)',
    glassText: '#1D1D1F',
    glassMuted: '#6C7280',
    accent: '#007AFF',
    accentSoft: '#FF2D55',
    dockStyle: 'light-pill',
    swatches: ['#EEF1F7', '#FF2D55', '#007AFF'],
  },
  {
    id: 'metro',
    index: '#4',
    name: 'Metro Block',
    subtitle: 'Khối màu bo tròn bóng kính · Chất lỏng dâng',
    isDarkDefault: true,
    canvasBg: '#0B0C10',
    glassBg: 'rgba(30,32,40,0.72)',
    glassBorder: 'rgba(255,255,255,0.16)',
    glassText: '#FFFFFF',
    glassMuted: '#A1A7B5',
    accent: '#0057FF',
    accentSoft: '#FFD043',
    dockStyle: 'word-glass',
    swatches: ['#0057FF', '#E63946', '#FFD043'],
  },
  {
    id: 'darkroom',
    index: '#5',
    name: '35mm Darkroom',
    subtitle: 'Ảnh chiếm 60% trên · Nút màn trập lỏng Leica',
    isDarkDefault: true,
    canvasBg: '#09090B',
    glassBg: 'rgba(28,28,34,0.74)',
    glassBorder: 'rgba(255,255,255,0.15)',
    glassText: '#F3F2EE',
    glassMuted: '#A2A29B',
    accent: '#E63946',
    accentSoft: '#FFD166',
    dockStyle: 'shutter-glass',
    swatches: ['#09090B', '#E63946', '#FFD166'],
  },
  {
    id: 'transit',
    index: '#6',
    name: 'Transit Timeline',
    subtitle: 'Ống thủy tinh lỏng dọc · Trạm 24h & vạch NOW',
    isDarkDefault: false,
    canvasBg: '#EEF2F0',
    glassBg: 'rgba(255,255,255,0.68)',
    glassBorder: 'rgba(255,255,255,0.85)',
    glassText: '#14171A',
    glassMuted: '#5B646C',
    accent: '#16A34A',
    accentSoft: '#0057FF',
    dockStyle: 'route-pill',
    swatches: ['#14171A', '#22C55E', '#FF6024'],
  },
  {
    id: 'receipt',
    index: '#7',
    name: 'Thermal Receipt',
    subtitle: 'Hóa đơn giấy nổi 3D · Viền kính khói & barcode',
    isDarkDefault: true,
    canvasBg: '#161C19',
    glassBg: 'rgba(250,251,248,0.96)',
    glassBorder: 'rgba(255,255,255,0.7)',
    glassText: '#1C201C',
    glassMuted: '#646962',
    accent: '#4ADE80',
    accentSoft: '#181C19',
    dockStyle: 'stamp-top',
    swatches: ['#161C19', '#F6F7F4', '#4ADE80'],
  },
  {
    id: 'jujutsu',
    index: '#8',
    name: 'Cursed Domain',
    subtitle: 'Jujutsu RPG · Hào quang chú lực động & âm thanh Lãnh Địa',
    isDarkDefault: true,
    isAnimeLive: true,
    canvasBg: '#050508',
    glassBg: 'rgba(15,15,28,0.84)',
    glassBorder: 'rgba(109,74,255,0.42)',
    glassText: '#F5F6FF',
    glassMuted: '#A8ACC9',
    accent: '#6D4AFF',
    accentSoft: '#00E5FF',
    dockStyle: 'cursed-dock',
    swatches: ['#050508', '#6D4AFF', '#00E5FF'],
  },
  {
    id: 'clover',
    index: '#9',
    name: 'Black Grimoire',
    subtitle: 'Black Clover RPG · Lửa phản ma thuật động & kiếm đồng',
    isDarkDefault: true,
    isAnimeLive: true,
    canvasBg: '#080707',
    glassBg: 'rgba(24,14,16,0.84)',
    glassBorder: 'rgba(255,31,54,0.42)',
    glassText: '#FFF8F4',
    glassMuted: '#C5B3AD',
    accent: '#E11D38',
    accentSoft: '#F4B942',
    dockStyle: 'grimoire-dock',
    swatches: ['#080707', '#E11D38', '#F4B942'],
  },
  {
    id: 'slayer',
    index: '#10',
    name: 'Breathing Blade',
    subtitle: 'Hỏa Thức RPG · Lửa mặt trời Ukiyo-e động & chuông đền',
    isDarkDefault: true,
    isAnimeLive: true,
    canvasBg: '#070609',
    glassBg: 'rgba(24,15,12,0.84)',
    glassBorder: 'rgba(255,79,23,0.45)',
    glassText: '#FFF8F2',
    glassMuted: '#CBB8AC',
    accent: '#FF4F17',
    accentSoft: '#FFB800',
    dockStyle: 'blade-dock',
    swatches: ['#070609', '#FF4F17', '#FFB800'],
  },
];

export function getLayoutPreset(id?: LayoutMode): LayoutPreset {
  return LAYOUT_PRESETS.find((l) => l.id === id) ?? LAYOUT_PRESETS[0];
}
