import Accelerate
import Foundation

struct PitchAnalysis {
  let frequency: Double
  let midi: Double
  let nearestMidi: Int
  let noteName: String
  let noteNameVi: String
  let octave: Int
  let cents: Double
  let rms: Double
  let clarity: Double
  let chroma: [Double]
}

/// Real-time YIN pitch detector + vDSP 12-bin chromagram analyzer.
/// Always invoke `process(samples:)` from a single serial DSP queue.
final class PitchDetector {
  static let noteNames = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"]
  static let noteNamesVi = ["Đô", "Đô#", "Rê", "Rê#", "Mi", "Pha", "Pha#", "Sol", "Sol#", "La", "La#", "Si"]

  let windowSize: Int = 2048
  private let fftLog2n: vDSP_Length = 11 // 2^11 = 2048
  private var fftSetup: FFTSetup?

  private var ringBuffer: [Float]
  private var ringWriteIndex: Int = 0
  private var samplesSinceHop: Int = 0
  private let hopSize: Int = 1024

  private var frame: [Float]
  private var windowed: [Float]
  private var hannWindow: [Float]
  private var diffBuffer: [Float]
  private var cmndBuffer: [Float]

  private var fftReal: [Float]
  private var fftImag: [Float]
  private var magnitudes: [Float]

  // Smoothing for transient octave-jump suppression
  private var midiHistory: [Double] = []
  private let maxHistory: Int = 3

  // Tunable parameters
  var a4Hz: Double = 440.0
  var noiseGateRms: Double = 0.015
  var minClarity: Double = 0.72
  var minFreq: Double = 55.0   // A1
  var maxFreq: Double = 1400.0 // F6

  init() {
    ringBuffer = [Float](repeating: 0, count: windowSize)
    frame = [Float](repeating: 0, count: windowSize)
    windowed = [Float](repeating: 0, count: windowSize)
    hannWindow = [Float](repeating: 0, count: windowSize)
    diffBuffer = [Float](repeating: 0, count: windowSize / 2 + 2)
    cmndBuffer = [Float](repeating: 0, count: windowSize / 2 + 2)

    let halfN = windowSize / 2
    fftReal = [Float](repeating: 0, count: halfN)
    fftImag = [Float](repeating: 0, count: halfN)
    magnitudes = [Float](repeating: 0, count: halfN)

    vDSP_hann_window(&hannWindow, vDSP_Length(windowSize), Int32(vDSP_HANN_NORM))
    fftSetup = vDSP_create_fftsetup(fftLog2n, FFTRadix(kFFTRadix2))
  }

  deinit {
    if let setup = fftSetup {
      vDSP_destroy_fftsetup(setup)
    }
  }

  func reset() {
    for i in 0..<ringBuffer.count { ringBuffer[i] = 0 }
    ringWriteIndex = 0
    samplesSinceHop = 0
    midiHistory.removeAll()
  }

  /// Feeds arbitrary-length mono Float32 samples. Returns PitchAnalysis whenever a hop completes.
  func pushSamples(_ samples: UnsafePointer<Float>, count: Int, sampleRate: Double) -> PitchAnalysis? {
    var latest: PitchAnalysis?
    var i = 0
    while i < count {
      ringBuffer[ringWriteIndex] = samples[i]
      ringWriteIndex += 1
      if ringWriteIndex >= windowSize {
        ringWriteIndex = 0
      }
      samplesSinceHop += 1
      i += 1

      if samplesSinceHop >= hopSize {
        samplesSinceHop = 0
        latest = analyzeCurrentWindow(sampleRate: sampleRate)
      }
    }
    return latest
  }

  private func analyzeCurrentWindow(sampleRate: Double) -> PitchAnalysis {
    guard sampleRate > 8000 else {
      return silentAnalysis(rms: 0)
    }

    // Copy ring buffer chronologically into contiguous `frame`
    let firstPart = windowSize - ringWriteIndex
    for i in 0..<firstPart {
      frame[i] = ringBuffer[ringWriteIndex + i]
    }
    for i in 0..<ringWriteIndex {
      frame[firstPart + i] = ringBuffer[i]
    }

    // DC removal
    var mean: Float = 0
    vDSP_meanv(frame, 1, &mean, vDSP_Length(windowSize))
    var negMean = -mean
    vDSP_vsadd(frame, 1, &negMean, &frame, 1, vDSP_Length(windowSize))

    // RMS amplitude
    var rmsF: Float = 0
    vDSP_rmsqv(frame, 1, &rmsF, vDSP_Length(windowSize))
    let rms = Double(rmsF)

    if rms < noiseGateRms {
      midiHistory.removeAll()
      return silentAnalysis(rms: rms)
    }

    // Compute 12-bin chroma via vDSP FFT
    let chroma = computeChroma(sampleRate: sampleRate)

    // YIN pitch estimation
    let tauMin = max(2, Int(floor(sampleRate / maxFreq)))
    let tauMax = min(windowSize / 2, Int(ceil(sampleRate / minFreq)))
    let integrationWindow = windowSize - tauMax - 1

    guard tauMax > tauMin + 2, integrationWindow > 64 else {
      return PitchAnalysis(
        frequency: 0, midi: 0, nearestMidi: 0, noteName: "--", noteNameVi: "--",
        octave: 0, cents: 0, rms: rms, clarity: 0, chroma: chroma
      )
    }

    diffBuffer[0] = 0
    for tau in 1...tauMax {
      var sum: Float = 0
      frame.withUnsafeBufferPointer { ptr in
        guard let base = ptr.baseAddress else { return }
        var diffSq: Float = 0
        // diff = frame[0..W] - frame[tau..tau+W]
        // Compute sum of squared differences using vDSP_distancesq
        vDSP_distancesq(base, 1, base.advanced(by: tau), 1, &diffSq, vDSP_Length(integrationWindow))
        sum = diffSq
      }
      diffBuffer[tau] = sum
    }

    // Cumulative Mean Normalized Difference (CMND)
    cmndBuffer[0] = 1.0
    var runningSum: Float = 0
    for tau in 1...tauMax {
      runningSum += diffBuffer[tau]
      if runningSum > 1e-9 {
        cmndBuffer[tau] = diffBuffer[tau] * Float(tau) / runningSum
      } else {
        cmndBuffer[tau] = 1.0
      }
    }

    // Absolute threshold search (first local dip below 0.16)
    let threshold: Float = 0.16
    var tauEstimate = -1
    var tau = tauMin
    while tau <= tauMax {
      if cmndBuffer[tau] < threshold {
        while tau + 1 <= tauMax && cmndBuffer[tau + 1] < cmndBuffer[tau] {
          tau += 1
        }
        tauEstimate = tau
        break
      }
      tau += 1
    }

    // Fallback to global minimum if no dip below threshold
    if tauEstimate == -1 {
      var bestVal: Float = 1.0
      var bestTau = -1
      for t in tauMin...tauMax {
        if cmndBuffer[t] < bestVal {
          bestVal = cmndBuffer[t]
          bestTau = t
        }
      }
      tauEstimate = bestTau
    }

    guard tauEstimate > tauMin - 1 && tauEstimate <= tauMax else {
      return PitchAnalysis(
        frequency: 0, midi: 0, nearestMidi: 0, noteName: "--", noteNameVi: "--",
        octave: 0, cents: 0, rms: rms, clarity: 0, chroma: chroma
      )
    }

    let clarity = max(0.0, min(1.0, Double(1.0 - cmndBuffer[tauEstimate])))
    if clarity < minClarity {
      return PitchAnalysis(
        frequency: 0, midi: 0, nearestMidi: 0, noteName: "--", noteNameVi: "--",
        octave: 0, cents: 0, rms: rms, clarity: clarity, chroma: chroma
      )
    }

    // Parabolic interpolation for sub-sample accuracy
    var refinedTau = Double(tauEstimate)
    if tauEstimate > 1 && tauEstimate < tauMax {
      let s0 = Double(cmndBuffer[tauEstimate - 1])
      let s1 = Double(cmndBuffer[tauEstimate])
      let s2 = Double(cmndBuffer[tauEstimate + 1])
      let denom = 2.0 * (2.0 * s1 - s2 - s0)
      if abs(denom) > 1e-9 {
        let delta = (s0 - s2) / denom
        if abs(delta) < 1.0 {
          refinedTau += delta
        }
      }
    }

    let frequency = sampleRate / refinedTau
    if !frequency.isFinite || frequency < minFreq || frequency > maxFreq {
      return PitchAnalysis(
        frequency: 0, midi: 0, nearestMidi: 0, noteName: "--", noteNameVi: "--",
        octave: 0, cents: 0, rms: rms, clarity: clarity, chroma: chroma
      )
    }

    let rawMidi = 69.0 + 12.0 * log2(frequency / a4Hz)
    midiHistory.append(rawMidi)
    if midiHistory.count > maxHistory {
      midiHistory.removeFirst()
    }
    let smoothedMidi: Double
    if midiHistory.count == 3 {
      let sorted = midiHistory.sorted()
      smoothedMidi = sorted[1]
    } else {
      smoothedMidi = rawMidi
    }

    let smoothedFreq = a4Hz * pow(2.0, (smoothedMidi - 69.0) / 12.0)
    let nearestMidi = Int(smoothedMidi.rounded())
    let cents = (smoothedMidi - Double(nearestMidi)) * 100.0
    let pc = ((nearestMidi % 12) + 12) % 12
    let octave = (nearestMidi / 12) - 1

    return PitchAnalysis(
      frequency: smoothedFreq,
      midi: smoothedMidi,
      nearestMidi: nearestMidi,
      noteName: PitchDetector.noteNames[pc],
      noteNameVi: PitchDetector.noteNamesVi[pc],
      octave: octave,
      cents: cents,
      rms: rms,
      clarity: clarity,
      chroma: chroma
    )
  }

  private func computeChroma(sampleRate: Double) -> [Double] {
    var chroma = [Double](repeating: 0, count: 12)
    guard let setup = fftSetup else { return chroma }

    vDSP_vmul(frame, 1, hannWindow, 1, &windowed, 1, vDSP_Length(windowSize))
    let halfN = windowSize / 2

    fftReal.withUnsafeMutableBufferPointer { rPtr in
      fftImag.withUnsafeMutableBufferPointer { iPtr in
        guard let rBase = rPtr.baseAddress, let iBase = iPtr.baseAddress else { return }
        var split = DSPSplitComplex(realp: rBase, imagp: iBase)
        windowed.withUnsafeBufferPointer { wPtr in
          guard let wBase = wPtr.baseAddress else { return }
          wBase.withMemoryRebound(to: DSPComplex.self, capacity: halfN) { cPtr in
            vDSP_ctoz(cPtr, 2, &split, 1, vDSP_Length(halfN))
          }
        }
        vDSP_fft_zrip(setup, &split, 1, fftLog2n, FFTDirection(FFT_FORWARD))
        vDSP_zvmags(&split, 1, &magnitudes, 1, vDSP_Length(halfN))
      }
    }

    let binHz = sampleRate / Double(windowSize)
    let minBin = max(1, Int(ceil(65.0 / binHz)))
    let maxBin = min(halfN - 1, Int(floor(2100.0 / binHz)))

    guard maxBin > minBin else { return chroma }

    for k in minBin...maxBin {
      let mag = sqrt(Double(magnitudes[k]))
      if mag < 1e-4 { continue }
      let freq = Double(k) * binHz
      let midi = 69.0 + 12.0 * log2(freq / a4Hz)
      let pc = ((Int(midi.rounded()) % 12) + 12) % 12
      chroma[pc] += mag
    }

    let maxVal = chroma.max() ?? 0
    if maxVal > 1e-6 {
      for i in 0..<12 {
        chroma[i] /= maxVal
      }
    }
    return chroma
  }

  private func silentAnalysis(rms: Double) -> PitchAnalysis {
    PitchAnalysis(
      frequency: 0, midi: 0, nearestMidi: 0, noteName: "--", noteNameVi: "--",
      octave: 0, cents: 0, rms: rms, clarity: 0, chroma: [Double](repeating: 0, count: 12)
    )
  }
}
