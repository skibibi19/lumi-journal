import AVFoundation
import ExpoModulesCore

public struct ToneDSPConfigRecord: Record {
  @Field public var aec: Bool?
  @Field public var a4Hz: Double?
  @Field public var noiseGateRms: Double?
  @Field public var minClarity: Double?
  @Field public var minFreq: Double?
  @Field public var maxFreq: Double?

  public init() {}
}

public class ToneDSPModule: Module {
  private let dspQueue = DispatchQueue(label: "com.tonelab.dsp", qos: .userInteractive)
  private let pitchDetector = PitchDetector()
  private let synthEngine = SynthEngine()

  private var audioEngine: AVAudioEngine?
  private var synthAttached = false
  private var isListening = false
  private var lastEmitTime: TimeInterval = 0
  private var a4Hz: Double = 440.0
  private var configObserver: NSObjectProtocol?
  private var interruptionObserver: NSObjectProtocol?

  public func definition() -> ModuleDefinition {
    Name("ToneDSP")

    Events("onPitchFrame", "onAudioError")

    Function("isAvailable") { () -> Bool in
      return true
    }

    Function("getMicPermissionStatus") { () -> String in
      if #available(iOS 17.0, *) {
        switch AVAudioApplication.shared.recordPermission {
        case .granted: return "granted"
        case .denied: return "denied"
        case .undetermined: return "undetermined"
        @unknown default: return "undetermined"
        }
      } else {
        switch AVAudioSession.sharedInstance().recordPermission {
        case .granted: return "granted"
        case .denied: return "denied"
        case .undetermined: return "undetermined"
        @unknown default: return "undetermined"
        }
      }
    }

    AsyncFunction("requestMicPermission") { (promise: Promise) in
      if #available(iOS 17.0, *) {
        AVAudioApplication.requestRecordPermission { granted in
          promise.resolve(granted)
        }
      } else {
        AVAudioSession.sharedInstance().requestRecordPermission { granted in
          promise.resolve(granted)
        }
      }
    }

    AsyncFunction("startListening") { (config: ToneDSPConfigRecord?) -> Bool in
      self.applyConfig(config)
      let aec = config?.aec ?? false
      return try self.startMicPipeline(aec: aec)
    }

    Function("stopListening") { () in
      self.stopMicPipeline()
    }

    Function("updateConfig") { (config: ToneDSPConfigRecord) in
      self.applyConfig(config)
    }

    Function("playNote") { (midi: Double, instrument: String, duration: Double, velocity: Double) in
      self.ensurePlaybackEngine()
      self.synthEngine.triggerNote(
        midi: midi,
        instrument: instrument,
        duration: duration,
        velocity: velocity,
        delaySeconds: 0.0,
        a4Hz: self.a4Hz
      )
    }

    Function("playChord") { (midis: [Double], instrument: String, strumMs: Double, duration: Double, velocity: Double) in
      self.ensurePlaybackEngine()
      let stepSec = max(0.0, min(0.18, strumMs / 1000.0))
      for (index, midi) in midis.enumerated() {
        self.synthEngine.triggerNote(
          midi: midi,
          instrument: instrument,
          duration: duration,
          velocity: velocity,
          delaySeconds: Double(index) * stepSec,
          a4Hz: self.a4Hz
        )
      }
    }

    Function("playTick") { (accent: Bool, volume: Double) in
      self.ensurePlaybackEngine()
      self.synthEngine.triggerTick(accent: accent, volume: volume)
    }

    Function("stopAllAudio") { () in
      self.synthEngine.stopAll()
    }

    OnCreate {
      self.installObservers()
    }

    OnDestroy {
      self.teardownEngine()
      self.removeObservers()
    }
  }

  // MARK: - Config

  private func applyConfig(_ config: ToneDSPConfigRecord?) {
    guard let config else { return }
    dspQueue.sync {
      if let a4 = config.a4Hz, a4 >= 415, a4 <= 466 {
        self.a4Hz = a4
        self.pitchDetector.a4Hz = a4
      }
      if let gate = config.noiseGateRms, gate >= 0.002, gate <= 0.2 {
        self.pitchDetector.noiseGateRms = gate
      }
      if let clarity = config.minClarity, clarity >= 0.3, clarity <= 0.98 {
        self.pitchDetector.minClarity = clarity
      }
      if let minF = config.minFreq, minF >= 40, minF <= 400 {
        self.pitchDetector.minFreq = minF
      }
      if let maxF = config.maxFreq, maxF >= 300, maxF <= 2000 {
        self.pitchDetector.maxFreq = maxF
      }
    }
  }

  // MARK: - Audio Engine Management

  private func ensurePlaybackEngine() {
    if let engine = audioEngine, engine.isRunning, synthAttached {
      return
    }
    do {
      let session = AVAudioSession.sharedInstance()
      if isListening {
        try session.setCategory(
          .playAndRecord,
          mode: .measurement,
          options: [.defaultToSpeaker, .allowBluetoothA2DP, .mixWithOthers]
        )
      } else {
        try session.setCategory(
          .playback,
          mode: .default,
          options: [.mixWithOthers]
        )
      }
      try session.setActive(true)

      let engine = audioEngine ?? AVAudioEngine()
      self.audioEngine = engine

      if !synthAttached {
        let outRate = engine.outputNode.outputFormat(forBus: 0).sampleRate
        let sr = outRate > 8000 ? outRate : 44100.0
        let node = synthEngine.buildSourceNode(sampleRate: sr)
        engine.attach(node)
        engine.connect(node, to: engine.mainMixerNode, format: node.outputFormat(forBus: 0))
        synthAttached = true
      }

      if !engine.isRunning {
        engine.prepare()
        try engine.start()
      }
    } catch {
      emit(event: "onAudioError", payload: [
        "message": "Không thể khởi động âm thanh: \(error.localizedDescription)"
      ])
    }
  }

  private func startMicPipeline(aec: Bool) throws -> Bool {
    if isListening, let engine = audioEngine, engine.isRunning {
      return true
    }

    let session = AVAudioSession.sharedInstance()
    let mode: AVAudioSession.Mode = aec ? .voiceChat : .measurement
    do {
      try session.setCategory(
        .playAndRecord,
        mode: mode,
        options: [.defaultToSpeaker, .allowBluetoothA2DP, .mixWithOthers]
      )
      try? session.setPreferredIOBufferDuration(0.015)
      try session.setActive(true)
    } catch {
      throw Exception(name: "AudioSessionError", description: error.localizedDescription)
    }

    // Rebuild engine cleanly when toggling microphone mode
    teardownEngine()

    let engine = AVAudioEngine()
    self.audioEngine = engine

    let outRate = engine.outputNode.outputFormat(forBus: 0).sampleRate
    let synthRate = outRate > 8000 ? outRate : 44100.0
    let node = synthEngine.buildSourceNode(sampleRate: synthRate)
    engine.attach(node)
    engine.connect(node, to: engine.mainMixerNode, format: node.outputFormat(forBus: 0))
    synthAttached = true

    let inputNode = engine.inputNode
    let inputFormat = inputNode.inputFormat(forBus: 0)
    guard inputFormat.sampleRate > 8000 && inputFormat.channelCount > 0 else {
      throw Exception(name: "NoMicInput", description: "Thiết bị chưa có nguồn micro hợp lệ.")
    }

    let sampleRate = inputFormat.sampleRate
    dspQueue.sync {
      self.pitchDetector.reset()
    }
    self.lastEmitTime = 0

    inputNode.removeTap(onBus: 0)
    inputNode.installTap(onBus: 0, bufferSize: 1024, format: inputFormat) { [weak self] buffer, _ in
      guard let self else { return }
      guard let channelData = buffer.floatChannelData else { return }
      let frameLength = Int(buffer.frameLength)
      guard frameLength > 0 else { return }

      // Copy mono samples immediately to avoid retaining AVAudioPCMBuffer
      let src = channelData[0]
      var mono = [Float](repeating: 0, count: frameLength)
      mono.withUnsafeMutableBufferPointer { dst in
        dst.baseAddress?.update(from: src, count: frameLength)
      }

      self.dspQueue.async {
        let result = mono.withUnsafeBufferPointer { ptr -> PitchAnalysis? in
          guard let base = ptr.baseAddress else { return nil }
          return self.pitchDetector.pushSamples(base, count: frameLength, sampleRate: sampleRate)
        }
        guard let analysis = result else { return }
        let now = Date().timeIntervalSince1970
        if now - self.lastEmitTime < 0.032 { // ~30Hz throttle for silky 60fps React Native UI
          return
        }
        self.lastEmitTime = now
        self.emit(event: "onPitchFrame", payload: [
          "frequency": analysis.frequency,
          "midi": analysis.midi,
          "nearestMidi": analysis.nearestMidi,
          "noteName": analysis.noteName,
          "noteNameVi": analysis.noteNameVi,
          "octave": analysis.octave,
          "cents": analysis.cents,
          "rms": analysis.rms,
          "clarity": analysis.clarity,
          "timestamp": now * 1000.0,
          "chroma": analysis.chroma
        ])
      }
    }

    engine.prepare()
    try engine.start()
    isListening = true
    return true
  }

  private func stopMicPipeline() {
    guard isListening else { return }
    isListening = false
    if let engine = audioEngine {
      engine.inputNode.removeTap(onBus: 0)
    }
    dspQueue.async {
      self.pitchDetector.reset()
    }
  }

  private func teardownEngine() {
    isListening = false
    synthEngine.stopAll()
    if let engine = audioEngine {
      engine.inputNode.removeTap(onBus: 0)
      if engine.isRunning {
        engine.stop()
      }
    }
    audioEngine = nil
    synthAttached = false
  }

  // MARK: - System Observers

  private func installObservers() {
    let nc = NotificationCenter.default
    configObserver = nc.addObserver(
      forName: .AVAudioEngineConfigurationChange,
      object: nil,
      queue: .main
    ) { [weak self] _ in
      guard let self, self.isListening else { return }
      self.stopMicPipeline()
      self.emit(event: "onAudioError", payload: [
        "message": "Thiết bị âm thanh vừa thay đổi (tai nghe/Bluetooth). Hãy bấm nghe lại."
      ])
    }
    interruptionObserver = nc.addObserver(
      forName: AVAudioSession.interruptionNotification,
      object: nil,
      queue: .main
    ) { [weak self] note in
      guard let self,
            let info = note.userInfo,
            let typeVal = info[AVAudioSessionInterruptionTypeKey] as? UInt,
            let type = AVAudioSession.InterruptionType(rawValue: typeVal) else { return }
      if type == .began && self.isListening {
        self.stopMicPipeline()
        self.emit(event: "onAudioError", payload: [
          "message": "Micro tạm dừng do cuộc gọi hoặc app khác."
        ])
      }
    }
  }

  private func removeObservers() {
    let nc = NotificationCenter.default
    if let obs = configObserver {
      nc.removeObserver(obs)
      configObserver = nil
    }
    if let obs = interruptionObserver {
      nc.removeObserver(obs)
      interruptionObserver = nil
    }
  }
}
