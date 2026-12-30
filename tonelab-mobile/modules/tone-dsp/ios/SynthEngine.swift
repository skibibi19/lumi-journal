import AVFoundation
import Foundation
import os

enum SynthInstrument: Int32 {
  case piano = 0
  case guitar = 1
  case ukulele = 2
  case kalimba = 3
  case click = 4
  case clickAccent = 5

  static func from(_ name: String) -> SynthInstrument {
    switch name.lowercased() {
    case "guitar": return .guitar
    case "ukulele": return .ukulele
    case "kalimba": return .kalimba
    case "click": return .click
    case "clickaccent": return .clickAccent
    default: return .piano
    }
  }
}

private struct SynthVoice {
  var active: Bool = false
  var instrument: SynthInstrument = .piano
  var frequency: Double = 440.0
  var phase: Double = 0.0
  var ageSamples: Int = 0
  var delaySamples: Int = 0
  var totalSamples: Int = 44100
  var velocity: Double = 0.8
}

/// Allocation-free polyphonic AVAudioSourceNode synthesizer.
/// Supports sample-accurate chord strums across piano, guitar, ukulele, kalimba, and metronome click.
final class SynthEngine {
  private let maxVoices = 24
  private var voices: [SynthVoice]
  private var lock: os_unfair_lock_t
  private var sampleRate: Double = 44100.0
  private(set) var sourceNode: AVAudioSourceNode!

  init() {
    voices = [SynthVoice](repeating: SynthVoice(), count: maxVoices)
    lock = os_unfair_lock_t.allocate(capacity: 1)
    lock.initialize(to: os_unfair_lock_s())
  }

  deinit {
    lock.deinitialize(count: 1)
    lock.deallocate()
  }

  func buildSourceNode(sampleRate: Double) -> AVAudioSourceNode {
    os_unfair_lock_lock(lock)
    self.sampleRate = max(8000.0, sampleRate)
    os_unfair_lock_unlock(lock)

    let format = AVAudioFormat(standardFormatWithSampleRate: self.sampleRate, channels: 1)!
    let node = AVAudioSourceNode(format: format) { [weak self] _, _, frameCount, audioBufferList -> OSStatus in
      guard let self else { return noErr }
      let abl = UnsafeMutableAudioBufferListPointer(audioBufferList)
      guard let outBuf = abl.first, let outPtr = outBuf.mData?.assumingMemoryBound(to: Float.self) else {
        return noErr
      }
      self.render(into: outPtr, frameCount: Int(frameCount))
      return noErr
    }
    self.sourceNode = node
    return node
  }

  func triggerNote(midi: Double, instrument: String, duration: Double, velocity: Double, delaySeconds: Double = 0.0, a4Hz: Double = 440.0) {
    let freq = a4Hz * pow(2.0, (midi - 69.0) / 12.0)
    let inst = SynthInstrument.from(instrument)
    let clampedDur = max(0.05, min(6.0, duration))
    let clampedVel = max(0.05, min(1.0, velocity))

    os_unfair_lock_lock(lock)
    let sr = sampleRate
    var slot = -1
    var oldestAge = -1
    var oldestIdx = 0

    for i in 0..<maxVoices {
      if !voices[i].active {
        slot = i
        break
      }
      if voices[i].ageSamples > oldestAge {
        oldestAge = voices[i].ageSamples
        oldestIdx = i
      }
    }
    let idx = slot >= 0 ? slot : oldestIdx
    voices[idx] = SynthVoice(
      active: true,
      instrument: inst,
      frequency: freq,
      phase: 0.0,
      ageSamples: 0,
      delaySamples: max(0, Int(delaySeconds * sr)),
      totalSamples: max(128, Int(clampedDur * sr)),
      velocity: clampedVel
    )
    os_unfair_lock_unlock(lock)
  }

  func triggerTick(accent: Bool, volume: Double) {
    let midi = accent ? 90.0 : 83.0 // F#6 / B5
    triggerNote(
      midi: midi,
      instrument: accent ? "clickAccent" : "click",
      duration: 0.06,
      velocity: max(0.1, min(1.0, volume))
    )
  }

  func stopAll() {
    os_unfair_lock_lock(lock)
    for i in 0..<maxVoices {
      voices[i].active = false
    }
    os_unfair_lock_unlock(lock)
  }

  private func render(into output: UnsafeMutablePointer<Float>, frameCount: Int) {
    let twoPi = 2.0 * Double.pi
    os_unfair_lock_lock(lock)
    let sr = sampleRate
    let invSr = 1.0 / sr

    for n in 0..<frameCount {
      var mix = 0.0
      for i in 0..<maxVoices {
        guard voices[i].active else { continue }
        if voices[i].delaySamples > 0 {
          voices[i].delaySamples -= 1
          continue
        }

        let age = voices[i].ageSamples
        let total = voices[i].totalSamples
        if age >= total {
          voices[i].active = false
          continue
        }

        let t = Double(age) * invSr
        let remain = Double(total - age) * invSr
        let p = voices[i].phase
        let vel = voices[i].velocity
        let releaseFade = remain < 0.04 ? (remain / 0.04) : 1.0

        let sample: Double
        switch voices[i].instrument {
        case .piano:
          let atk = min(1.0, t / 0.006)
          let env1 = exp(-t * 2.2)
          let env2 = exp(-t * 3.8)
          let env3 = exp(-t * 5.6)
          let env4 = exp(-t * 8.2)
          let body =
            0.58 * sin(p) * env1 +
            0.24 * sin(2.0 * p) * env2 +
            0.12 * sin(3.0 * p) * env3 +
            0.06 * sin(4.0 * p) * env4
          sample = body * atk * releaseFade * vel * 0.62

        case .guitar:
          let atk = min(1.0, t / 0.003)
          let body =
            0.52 * sin(p) * exp(-t * 2.0) +
            0.28 * sin(2.0 * p) * exp(-t * 3.4) +
            0.16 * sin(3.0 * p) * exp(-t * 5.2) +
            0.10 * sin(4.0 * p) * exp(-t * 7.6) +
            0.06 * sin(5.0 * p) * exp(-t * 10.5)
          sample = body * atk * releaseFade * vel * 0.56

        case .ukulele:
          let atk = min(1.0, t / 0.0025)
          let body =
            0.56 * sin(p) * exp(-t * 3.0) +
            0.26 * sin(2.0 * p) * exp(-t * 4.8) +
            0.14 * sin(3.0 * p) * exp(-t * 7.5) +
            0.06 * sin(4.0 * p) * exp(-t * 11.0)
          sample = body * atk * releaseFade * vel * 0.58

        case .kalimba:
          let atk = min(1.0, t / 0.003)
          let body =
            0.78 * sin(p) * exp(-t * 2.6) +
            0.20 * sin(2.98 * p) * exp(-t * 13.0) +
            0.08 * sin(5.4 * p) * exp(-t * 26.0)
          sample = body * atk * releaseFade * vel * 0.62

        case .click:
          let env = exp(-t * 95.0)
          sample = sin(p) * env * vel * 0.65

        case .clickAccent:
          let env = exp(-t * 75.0)
          sample = (0.75 * sin(p) + 0.25 * sin(2.0 * p)) * env * vel * 0.80
        }

        mix += sample
        voices[i].phase += twoPi * voices[i].frequency * invSr
        if voices[i].phase > twoPi * 1024.0 {
          voices[i].phase = voices[i].phase.truncatingRemainder(dividingBy: twoPi)
        }
        voices[i].ageSamples += 1
      }

      // Soft limiter to prevent clipping on big chords
      let limited = tanh(mix * 0.92)
      output[n] = Float(limited)
    }
    os_unfair_lock_unlock(lock)
  }
}
