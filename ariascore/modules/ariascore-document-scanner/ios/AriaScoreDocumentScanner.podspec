Pod::Spec.new do |s|
  s.name = 'AriaScoreDocumentScanner'
  s.version = '1.0.0'
  s.summary = 'Native VisionKit document capture for AriaScore'
  s.description = 'Scans sheet music and returns ordered JPEG files for the shared review workflow.'
  s.author = 'AriaScore'
  s.homepage = 'https://github.com/jlayne246/AriaScore'
  s.platforms = { :ios => '15.5' }
  s.source = { :git => '' }
  s.static_framework = true
  s.swift_version = '5.0'
  s.dependency 'ExpoModulesCore'
  s.frameworks = 'VisionKit', 'AVFoundation', 'UIKit'
  s.source_files = '**/*.{h,m,mm,swift,hpp,cpp}'
  s.pod_target_xcconfig = { 'DEFINES_MODULE' => 'YES' }
end
