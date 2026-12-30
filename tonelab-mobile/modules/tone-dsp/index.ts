import { requireOptionalNativeModule, type EventSubscription } from 'expo-modules-core';
import { Platform } from 'react-native';
import type { InstrumentId, PitchFrame } from '../../src/types';

export type ToneDSPConfig = {
  aec?: boolean;
  a4Hz?: number;
  noiseGateRms?: number;
  minClarity?: number;
  minFreq?: number;
  maxFreq?: number;
};

type NativeToneDSP = {
  isAvailable(): boolean;
  getMicPermissionStatus(): 'granted' | 'denied' | 'undetermined';
  requestMicPermission(): Promise<boolean>;
  startListening(config?: ToneDSPConfig): Promise<boolean>;
  stopListening(): void;
  updateConfig(config: ToneDSPConfig): void;
  playNote(midi: number, instrument: string, duration: number, velocity: number): void;
  playChord(midis: number[], instrument: string, strumMs: number, duration: number, velocity: number): void;
  playTick(accent: boolean, volume: number): void;
  stopAllAudio(): void;
  addListener(eventName: 'onPitchFrame', listener: (event: PitchFrame) => void): EventSubscription;
  addListener(eventName: 'onAudioError', listener: (event: { message: string }) => void): EventSubscription;
};

const nativeModule =
  Platform.OS === 'ios' ? requireOptionalNativeModule<NativeToneDSP>('ToneDSP') : null;

// --- Web Audio API Fallback (for browser preview & rapid DSP testing) ---
const NOTE_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
const NOTE_NAMES_VI = ['Đô', 'Đô#', 'Rê', 'Rê#', 'Mi', 'Pha', 'Pha#', 'Sol', 'Sol#', 'La', 'La#', 'Si'];

let webAudioCtx: AudioContext | null = null;
let webMicStream: MediaStream | null = null;
let webAnalyser: AnalyserNode | null = null;
let webRafId: number | null = null;
let webConfig: Required<ToneDSPConfig> = {
  aec: false,
  a4Hz: 440,
  noiseGateRms: 0.015,
  minClarity: 0.72,
  minFreq: 55,
  maxFreq: 1400,
};
const webPitchListeners = new Set<(frame: PitchFrame) => void>();
const webErrorListeners = new Set<(err: { message: string }) => void>();

function getWebAudioContext(): AudioContext | null {
  if (Platform.OS !== 'web' || typeof window === 'undefined') return null;
  if (!webAudioCtx) {
    const Ctor = (window as unknown as { AudioContext?: typeof AudioContext; webkitAudioContext?: typeof AudioContext }).AudioContext
      || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return null;
    webAudioCtx = new Ctor();
  }
  if (webAudioCtx.state === 'suspended') {
    webAudioCtx.resume().catch(() => {});
  }
  return webAudioCtx;
}

function webPlayNote(midi: number, instrument: string, duration: number, velocity: number, delaySec = 0) {
  const ctx = getWebAudioContext();
  if (!ctx) return;
  const now = ctx.currentTime + delaySec;
  const freq = webConfig.a4Hz * Math.pow(2, (midi - 69) / 12);
  const gain = ctx.createGain();
  gain.connect(ctx.destination);

  const osc1 = ctx.createOscillator();
  const osc2 = ctx.createOscillator();
  const g2 = ctx.createGain();

  if (instrument === 'guitar' || instrument === 'ukulele') {
    osc1.type = 'triangle';
    osc2.type = 'sawtooth';
    g2.gain.setValueAtTime(instrument === 'guitar' ? 0.14 : 0.1, now);
    g2.gain.exponentialRampToValueAtTime(0.001, now + Math.min(duration, 0.7));
  } else if (instrument === 'kalimba') {
    osc1.type = 'sine';
    osc2.type = 'sine';
    osc2.frequency.setValueAtTime(freq * 2.98, now);
    g2.gain.setValueAtTime(0.18, now);
    g2.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
  } else if (instrument === 'click' || instrument === 'clickAccent') {
    osc1.type = 'sine';
    osc2.type = 'triangle';
    g2.gain.setValueAtTime(0.08, now);
  } else {
    osc1.type = 'triangle';
    osc2.type = 'sine';
    g2.gain.setValueAtTime(0.22, now);
  }

  osc1.frequency.setValueAtTime(freq, now);
  if (instrument !== 'kalimba') {
    osc2.frequency.setValueAtTime(freq * 2, now);
  }

  osc1.connect(gain);
  osc2.connect(g2);
  g2.connect(gain);

  const peak = Math.max(0.05, Math.min(0.42, velocity * 0.34));
  const dur = Math.max(0.05, duration);
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.linearRampToValueAtTime(peak, now + 0.006);
  gain.gain.exponentialRampToValueAtTime(0.0008, now + dur);

  osc1.start(now);
  osc2.start(now);
  osc1.stop(now + dur + 0.03);
  osc2.stop(now + dur + 0.03);
}

function webDetectYin(buf: Float32Array, sampleRate: number): PitchFrame {
  const n = buf.length;
  let rmsSum = 0;
  for (let i = 0; i < n; i++) rmsSum += buf[i] * buf[i];
  const rms = Math.sqrt(rmsSum / n);
  const zeroChroma = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
  if (rms < webConfig.noiseGateRms) {
    return {
      frequency: 0,
      midi: 0,
      nearestMidi: 0,
      noteName: '--',
      noteNameVi: '--',
      octave: 0,
      cents: 0,
      rms,
      clarity: 0,
      timestamp: Date.now(),
      chroma: zeroChroma,
    };
  }

  const tauMin = Math.max(2, Math.floor(sampleRate / webConfig.maxFreq));
  const tauMax = Math.min(Math.floor(n / 2), Math.ceil(sampleRate / webConfig.minFreq));
  const win = n - tauMax - 1;
  const cmnd = new Float32Array(tauMax + 2);
  cmnd[0] = 1;
  let runSum = 0;

  for (let tau = 1; tau <= tauMax; tau++) {
    let diff = 0;
    for (let j = 0; j < win; j++) {
      const d = buf[j] - buf[j + tau];
      diff += d * d;
    }
    runSum += diff;
    cmnd[tau] = runSum > 1e-9 ? (diff * tau) / runSum : 1;
  }

  let tauEst = -1;
  for (let tau = tauMin; tau <= tauMax; tau++) {
    if (cmnd[tau] < 0.16) {
      while (tau + 1 <= tauMax && cmnd[tau + 1] < cmnd[tau]) tau++;
      tauEst = tau;
      break;
    }
  }
  if (tauEst === -1) {
    let best = 1;
    for (let tau = tauMin; tau <= tauMax; tau++) {
      if (cmnd[tau] < best) {
        best = cmnd[tau];
        tauEst = tau;
      }
    }
  }

  const clarity = tauEst > 0 ? Math.max(0, Math.min(1, 1 - cmnd[tauEst])) : 0;
  if (tauEst <= 0 || clarity < webConfig.minClarity) {
    return {
      frequency: 0,
      midi: 0,
      nearestMidi: 0,
      noteName: '--',
      noteNameVi: '--',
      octave: 0,
      cents: 0,
      rms,
      clarity,
      timestamp: Date.now(),
      chroma: zeroChroma,
    };
  }

  let refined = tauEst;
  if (tauEst > 1 && tauEst < tauMax) {
    const s0 = cmnd[tauEst - 1];
    const s1 = cmnd[tauEst];
    const s2 = cmnd[tauEst + 1];
    const denom = 2 * (2 * s1 - s2 - s0);
    if (Math.abs(denom) > 1e-9) {
      const delta = (s0 - s2) / denom;
      if (Math.abs(delta) < 1) refined += delta;
    }
  }

  const frequency = sampleRate / refined;
  const midi = 69 + 12 * Math.log2(frequency / webConfig.a4Hz);
  const nearestMidi = Math.round(midi);
  const cents = (midi - nearestMidi) * 100;
  const pc = ((nearestMidi % 12) + 12) % 12;
  const octave = Math.floor(nearestMidi / 12) - 1;
  zeroChroma[pc] = Math.min(1, clarity);

  return {
    frequency,
    midi,
    nearestMidi,
    noteName: NOTE_NAMES[pc],
    noteNameVi: NOTE_NAMES_VI[pc],
    octave,
    cents,
    rms,
    clarity,
    timestamp: Date.now(),
    chroma: zeroChroma,
  };
}

// --- Public Unified API ---
export const ToneDSP = {
  get engineLabel(): string {
    if (nativeModule) return 'NATIVE AVAudioEngine + vDSP';
    if (Platform.OS === 'web') return 'WEB AUDIO FALLBACK';
    return 'EXPO GO (CẦN BUILD IPA)';
  },

  get isNativeAvailable(): boolean {
    return Boolean(nativeModule);
  },

  get isWebAudioAvailable(): boolean {
    return Platform.OS === 'web' && typeof window !== 'undefined';
  },

  getMicPermissionStatus(): 'granted' | 'denied' | 'undetermined' {
    if (nativeModule) return nativeModule.getMicPermissionStatus();
    return Platform.OS === 'web' ? 'undetermined' : 'undetermined';
  },

  async requestMicPermission(): Promise<boolean> {
    if (nativeModule) return nativeModule.requestMicPermission();
    if (Platform.OS === 'web' && typeof navigator !== 'undefined' && navigator.mediaDevices) {
      try {
        const s = await navigator.mediaDevices.getUserMedia({ audio: true });
        s.getTracks().forEach((t) => t.stop());
        return true;
      } catch {
        return false;
      }
    }
    return false;
  },

  async startListening(config?: ToneDSPConfig): Promise<boolean> {
    if (config) webConfig = { ...webConfig, ...config };
    if (nativeModule) return nativeModule.startListening(config);

    if (Platform.OS === 'web' && typeof navigator !== 'undefined' && navigator.mediaDevices) {
      try {
        const ctx = getWebAudioContext();
        if (!ctx) return false;
        const stream = await navigator.mediaDevices.getUserMedia({
          audio: {
            echoCancellation: Boolean(config?.aec),
            noiseSuppression: false,
            autoGainControl: false,
          },
        });
        webMicStream = stream;
        const src = ctx.createMediaStreamSource(stream);
        const analyser = ctx.createAnalyser();
        analyser.fftSize = 2048;
        src.connect(analyser);
        webAnalyser = analyser;
        const buf = new Float32Array(2048);
        let lastTs = 0;

        const loop = (ts: number) => {
          if (!webAnalyser) return;
          if (ts - lastTs >= 35) {
            lastTs = ts;
            webAnalyser.getFloatTimeDomainData(buf);
            const frame = webDetectYin(buf, ctx.sampleRate);
            webPitchListeners.forEach((cb) => cb(frame));
          }
          webRafId = requestAnimationFrame(loop);
        };
        webRafId = requestAnimationFrame(loop);
        return true;
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Không mở được micro trình duyệt.';
        webErrorListeners.forEach((cb) => cb({ message: msg }));
        return false;
      }
    }
    return false;
  },

  stopListening(): void {
    if (nativeModule) {
      nativeModule.stopListening();
      return;
    }
    if (webRafId !== null) {
      cancelAnimationFrame(webRafId);
      webRafId = null;
    }
    if (webMicStream) {
      webMicStream.getTracks().forEach((t) => t.stop());
      webMicStream = null;
    }
    webAnalyser = null;
  },

  updateConfig(config: ToneDSPConfig): void {
    webConfig = { ...webConfig, ...config };
    if (nativeModule) nativeModule.updateConfig(config);
  },

  playNote(midi: number, instrument: InstrumentId = 'piano', duration = 1.2, velocity = 0.85): void {
    if (nativeModule) {
      nativeModule.playNote(midi, instrument, duration, velocity);
      return;
    }
    webPlayNote(midi, instrument, duration, velocity, 0);
  },

  playChord(
    midis: number[],
    instrument: InstrumentId = 'guitar',
    strumMs = 36,
    duration = 1.6,
    velocity = 0.8
  ): void {
    const clean = midis.filter((m) => Number.isFinite(m));
    if (nativeModule) {
      nativeModule.playChord(clean, instrument, strumMs, duration, velocity);
      return;
    }
    clean.forEach((m, i) => webPlayNote(m, instrument, duration, velocity, (i * strumMs) / 1000));
  },

  playTick(accent: boolean, volume = 0.8): void {
    if (nativeModule) {
      nativeModule.playTick(accent, volume);
      return;
    }
    webPlayNote(accent ? 90 : 83, accent ? 'clickAccent' : 'click', 0.06, volume, 0);
  },

  stopAllAudio(): void {
    if (nativeModule) nativeModule.stopAllAudio();
  },

  addPitchListener(listener: (frame: PitchFrame) => void): () => void {
    if (nativeModule) {
      const sub = nativeModule.addListener('onPitchFrame', listener);
      return () => sub.remove();
    }
    webPitchListeners.add(listener);
    return () => {
      webPitchListeners.delete(listener);
    };
  },

  addErrorListener(listener: (err: { message: string }) => void): () => void {
    if (nativeModule) {
      const sub = nativeModule.addListener('onAudioError', listener);
      return () => sub.remove();
    }
    webErrorListeners.add(listener);
    return () => {
      webErrorListeners.delete(listener);
    };
  },
};
