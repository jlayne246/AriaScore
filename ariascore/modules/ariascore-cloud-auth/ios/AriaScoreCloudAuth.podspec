Pod::Spec.new do |s|
  s.name = 'AriaScoreCloudAuth'
  s.version = '1.0.0'
  s.summary = 'AriaScore Google Drive authorization'
  s.homepage = 'https://ariascore.layneinteractive.com'
  s.author = 'Layne Interactive'
  s.source = { :git => '' }
  s.ios.deployment_target = '16.4'
  s.static_framework = true
  s.dependency 'ExpoModulesCore'
  s.dependency 'GoogleSignIn', '10.0.0'
  s.pod_target_xcconfig = { 'DEFINES_MODULE' => 'YES' }
  s.source_files = '**/*.swift'
end
