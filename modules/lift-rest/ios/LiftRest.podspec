Pod::Spec.new do |s|
  s.name           = 'LiftRest'
  s.version        = '1.0.0'
  s.summary        = 'Rest timer Live Activity for Lift'
  s.description    = 'Starts, updates and ends the Lock Screen rest countdown, and shares its state with the Lock Screen buttons.'
  s.author         = ''
  s.homepage       = 'https://docs.expo.dev/modules/'
  s.platforms      = { :ios => '15.1' }
  s.source         = { git: '' }
  s.static_framework = true

  s.dependency 'ExpoModulesCore'
  s.weak_frameworks = 'ActivityKit'

  s.pod_target_xcconfig = {
    'DEFINES_MODULE' => 'YES',
  }

  s.source_files = "**/*.{h,m,mm,swift}"
end
