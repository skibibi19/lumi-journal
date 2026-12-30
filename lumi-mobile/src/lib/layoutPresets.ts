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
    name: 'Toji Fushiguro',
    subtitle: 'Jujutsu Kaisen · Mặt trăng tím, dây xích bay & chú lực động',
    isDarkDefault: true,
    isAnimeLive: true,
    canvasBg: '#050508',
    glassBg: 'rgba(15,15,28,0.84)',
    glassBorder: 'rgba(139,92,246,0.45)',
    glassText: '#F5F6FF',
    glassMuted: '#B4B9DA',
    accent: '#6D4AFF',
    accentSoft: '#C4B5FD',
    dockStyle: 'cursed-dock',
    swatches: ['#050508', '#6D4AFF', '#C4B5FD'],
  },
  {
    id: 'clover',
    index: '#9',
    name: 'Sung Jinwoo',
    subtitle: 'Solo Leveling · Vòng cổ ngữ xoay, Shadow Monarch & System',
    isDarkDefault: true,
    isAnimeLive: true,
    canvasBg: '#050612',
    glassBg: 'rgba(13,16,41,0.86)',
    glassBorder: 'rgba(56,189,248,0.44)',
    glassText: '#F2F6FF',
    glassMuted: '#A8B8E0',
    accent: '#5B3EFF',
    accentSoft: '#38BDF8',
    dockStyle: 'grimoire-dock',
    swatches: ['#050612', '#5B3EFF', '#38BDF8'],
  },
  {
    id: 'slayer',
    index: '#10',
    name: 'The Batman 2022',
    subtitle: 'Stand in Red · Mưa đỏ Gotham, chớp sấm & nhạc kèn đồng noir',
    isDarkDefault: true,
    isAnimeLive: true,
    canvasBg: '#120203',
    glassBg: 'rgba(30,6,8,0.86)',
    glassBorder: 'rgba(239,68,68,0.48)',
    glassText: '#FFF6F6',
    glassMuted: '#D4B2B2',
    accent: '#B91C1C',
    accentSoft: '#FF4D4D',
    dockStyle: 'blade-dock',
    swatches: ['#120203', '#B91C1C', '#FF4D4D'],
  },
];

export function getLayoutPreset(id?: LayoutMode): LayoutPreset {
  return LAYOUT_PRESETS.find((l) => l.id === id) ?? LAYOUT_PRESETS[0];
}
