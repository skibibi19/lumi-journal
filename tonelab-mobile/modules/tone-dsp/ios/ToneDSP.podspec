Pod::Spec.new do |s|
  s.name           = 'ToneDSP'
  s.version        = '1.0.0'
  s.summary        = 'Low-latency AVAudioEngine pitch detection, chroma analyzer, and polyphonic instrument synthesizer for ToneLab.'
  s.description    = 'Custom Expo native module providing YIN pitch tracking, vDSP 12-bin chromagram, and zero-latency instrument synthesis.'
  s.license        = 'MIT'
  s.author         = 'ToneLab'
  s.homepage       = 'https://github.com/skibibi19/lumi-journal'
  s.platforms      = { :ios => '16.4' }
  s.swift_version  = '5.9'
  s.source         = { :git => 'https://github.com/skibibi19/lumi-journal.git' }
  s.static_framework = true

  s.dependency 'ExpoModulesCore'
  s.frameworks     = 'AVFoundation', 'Accelerate'

  s.source_files   = '**/*.{h,m,swift}'
  s.pod_target_xcconfig = {
    'DEFINES_MODULE' => 'YES',
    'SWIFT_COMPILATION_MODE' => 'wholemodule'
  }
end
