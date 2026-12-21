Pod::Spec.new do |s|
  s.name           = 'SuiteMusic'
  s.version        = '1.0.0'
  s.summary        = 'Shared no-repeat music shuffle for Brian\'s apps'
  s.description    = 'Plays a library playlist through the system music player, with one shuffle shared across apps through an App Group.'
  s.author         = ''
  s.homepage       = 'https://docs.expo.dev/modules/'
  s.platforms      = { :ios => '15.1' }
  s.source         = { git: '' }
  s.static_framework = true

  s.dependency 'ExpoModulesCore'
  s.frameworks = 'MediaPlayer', 'UIKit'

  s.pod_target_xcconfig = {
    'DEFINES_MODULE' => 'YES',
  }

  s.source_files = "**/*.{h,m,mm,swift}"
end
