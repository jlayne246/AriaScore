Pod::Spec.new do |s|
  s.name = 'AriaScoreAudio'
  s.version = '1.0.0'
  s.summary = 'Native audio utilities for AriaScore'
  s.description = 'Sample scheduled metronome playback'
  s.author = 'AriaScore'
  s.homepage = 'https://github.com/jlayne246/AriaScore'
  s.platforms = { :ios => '16.4' }
  s.source = { :git => '' }
  s.static_framework = true
  s.dependency 'ExpoModulesCore'
  s.source_files = '**/*.{h,m,mm,swift,hpp,cpp}'
  s.pod_target_xcconfig = { 'DEFINES_MODULE' => 'YES' }
end
