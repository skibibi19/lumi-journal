import {
  createAudioPlayer,
  setAudioModeAsync,
  type AudioPlayer,
  type AudioSource,
} from 'expo-audio';
import type { LayoutMode } from '../types';

export type SoundCue = 'tap' | 'switch' | 'capture' | 'success';

export const SOUND_PACK_META: Record<
  LayoutMode,
  { name: string; vibe: string }
> = {
  field: { name: 'OP-1 Mechanical', vibe: 'Phím cơ khô & relay analog' },
  kinfolk: { name: 'Cotton & Cedar', vibe: 'Giấy bông, gỗ tuyết tùng & marimba' },
  apple: { name: 'Liquid Glass', vibe: 'Giọt nước & chuông pha lê trong' },
  metro: { name: 'FM Transit Blip', vibe: 'Synth FM gọn & hợp âm điện tử' },
  darkroom: { name: 'Leica M Shutter', vibe: 'Vòng khẩu độ đồng & màn trập cơ' },
  transit: { name: 'Shinkansen Chime', vibe: 'Bấm vé & chuông tàu Nhật 3 nốt' },
  receipt: { name: 'Thermal Register', vibe: 'Đầu in nhiệt & chuông két tiền' },
  jujutsu: { name: 'Toji · Cursed Pact', vibe: 'Xung chú lực trầm, tia sét tím & chuông Lãnh Địa' },
  clover: { name: 'Solo Leveling · System', vibe: 'Ping System xanh, chém dao găm bóng tối & Level Up' },
  slayer: { name: 'Batman · Gotham Noir', vibe: 'Bước chân mưa đá, áo choàng, sấm rền & kèn đồng tối' },
};

const SOUND_SOURCES: Record<LayoutMode, Record<SoundCue, AudioSource>> = {
  field: {
    tap: require('../../assets/sounds/field_tap.wav'),
    switch: require('../../assets/sounds/field_switch.wav'),
    capture: require('../../assets/sounds/field_capture.wav'),
    success: require('../../assets/sounds/field_success.wav'),
  },
  kinfolk: {
    tap: require('../../assets/sounds/kinfolk_tap.wav'),
    switch: require('../../assets/sounds/kinfolk_switch.wav'),
    capture: require('../../assets/sounds/kinfolk_capture.wav'),
    success: require('../../assets/sounds/kinfolk_success.wav'),
  },
  apple: {
    tap: require('../../assets/sounds/apple_tap.wav'),
    switch: require('../../assets/sounds/apple_switch.wav'),
    capture: require('../../assets/sounds/apple_capture.wav'),
    success: require('../../assets/sounds/apple_success.wav'),
  },
  metro: {
    tap: require('../../assets/sounds/metro_tap.wav'),
    switch: require('../../assets/sounds/metro_switch.wav'),
    capture: require('../../assets/sounds/metro_capture.wav'),
    success: require('../../assets/sounds/metro_success.wav'),
  },
  darkroom: {
    tap: require('../../assets/sounds/darkroom_tap.wav'),
    switch: require('../../assets/sounds/darkroom_switch.wav'),
    capture: require('../../assets/sounds/darkroom_capture.wav'),
    success: require('../../assets/sounds/darkroom_success.wav'),
  },
  transit: {
    tap: require('../../assets/sounds/transit_tap.wav'),
    switch: require('../../assets/sounds/transit_switch.wav'),
    capture: require('../../assets/sounds/transit_capture.wav'),
    success: require('../../assets/sounds/transit_success.wav'),
  },
  receipt: {
    tap: require('../../assets/sounds/receipt_tap.wav'),
    switch: require('../../assets/sounds/receipt_switch.wav'),
    capture: require('../../assets/sounds/receipt_capture.wav'),
    success: require('../../assets/sounds/receipt_success.wav'),
  },
  jujutsu: {
    tap: require('../../assets/sounds/jujutsu_tap.wav'),
    switch: require('../../assets/sounds/jujutsu_switch.wav'),
    capture: require('../../assets/sounds/jujutsu_capture.wav'),
    success: require('../../assets/sounds/jujutsu_success.wav'),
  },
  clover: {
    tap: require('../../assets/sounds/clover_tap.wav'),
    switch: require('../../assets/sounds/clover_switch.wav'),
    capture: require('../../assets/sounds/clover_capture.wav'),
    success: require('../../assets/sounds/clover_success.wav'),
  },
  slayer: {
    tap: require('../../assets/sounds/slayer_tap.wav'),
    switch: require('../../assets/sounds/slayer_switch.wav'),
    capture: require('../../assets/sounds/slayer_capture.wav'),
    success: require('../../assets/sounds/slayer_success.wav'),
  },
};

const ALL_CUES: SoundCue[] = ['tap', 'switch', 'capture', 'success'];

let currentLayout: LayoutMode = 'field';
let soundEnabled = true;
let soundVolume = 0.72;
let recordingSuspended = false;
let audioModeReady = false;
let lastPlayedAt: Partial<Record<SoundCue, number>> = {};

// Only keep the 4 AudioPlayers for the currently loaded layout in memory.
let loadedLayout: LayoutMode | null = null;
let playerPool: Partial<Record<SoundCue, AudioPlayer>> = {};

function releasePool() {
  for (const cue of ALL_CUES) {
    const p = playerPool[cue];
    if (p) {
      try {
        p.remove();
      } catch {
        // ignore
      }
    }
  }
  playerPool = {};
  loadedLayout = null;
}

function ensureAudioMode() {
  if (audioModeReady || recordingSuspended) return;
  audioModeReady = true;
  // mixWithOthers guarantees UI sounds NEVER pause Spotify / Apple Music!
  setAudioModeAsync({
    allowsRecording: false,
    playsInSilentMode: false,
    interruptionMode: 'mixWithOthers',
    shouldPlayInBackground: false,
  }).catch(() => {
    audioModeReady = false;
  });
}

function ensurePool(layout: LayoutMode) {
  if (loadedLayout === layout && playerPool.tap) return;
  releasePool();
  const pack = SOUND_SOURCES[layout] ?? SOUND_SOURCES.field;
  for (const cue of ALL_CUES) {
    try {
      const p = createAudioPlayer(pack[cue], { updateInterval: 1000 });
      p.volume = soundVolume;
      playerPool[cue] = p;
    } catch {
      // safe no-op if platform audio isn't ready
    }
  }
  loadedLayout = layout;
}

export function configureSoundEngine(opts: {
  layoutMode?: LayoutMode;
  enabled?: boolean;
  volume?: number;
}) {
  const nextLayout = opts.layoutMode ?? currentLayout;
  if (opts.enabled !== undefined) soundEnabled = opts.enabled;
  if (opts.volume !== undefined) {
    soundVolume = Math.max(0, Math.min(1, opts.volume));
    for (const cue of ALL_CUES) {
      const p = playerPool[cue];
      if (p) {
        try {
          p.volume = soundVolume;
        } catch {
          // ignore
        }
      }
    }
  }
  if (nextLayout !== currentLayout) {
    currentLayout = nextLayout;
    if (soundEnabled && !recordingSuspended) {
      ensurePool(nextLayout);
    } else {
      releasePool();
    }
  }
}

export function setSoundRecordingSuspended(suspended: boolean) {
  recordingSuspended = suspended;
  if (!suspended) {
    audioModeReady = false;
  }
}

/**
 * Play a micro sound cue tuned to the active layout's sound pack.
 * Rate-limited so rapid finger scrubbing across tabs stays silky & musical.
 */
export function playSound(cue: SoundCue, overrideLayout?: LayoutMode) {
  if (!soundEnabled || recordingSuspended || soundVolume <= 0.01) return;
  const now = Date.now();
  const minGap = cue === 'switch' ? 42 : cue === 'tap' ? 35 : 80;
  if (now - (lastPlayedAt[cue] ?? 0) < minGap) return;
  lastPlayedAt[cue] = now;

  try {
    ensureAudioMode();
    const target = overrideLayout ?? currentLayout;
    ensurePool(target);
    const player = playerPool[cue];
    if (!player) return;
    player.volume = soundVolume;
    const seekPromise = player.seekTo(0);
    if (seekPromise && typeof seekPromise.then === 'function') {
      seekPromise
        .then(() => {
          try {
            player.play();
          } catch {
            // ignore
          }
        })
        .catch(() => {
          try {
            player.play();
          } catch {
            // ignore
          }
        });
    } else {
      player.play();
    }
  } catch {
    // UI sounds must never crash the app
  }
}
