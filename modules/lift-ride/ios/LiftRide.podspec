Pod::Spec.new do |s|
  s.name           = 'LiftRide'
  s.version        = '1.0.0'
  s.summary        = 'Outdoor rides and walks for Lift'
  s.description    = 'Tracks a ride or walk with GPS, the barometer and the step counter, auto-pauses at stops, keeps the Lock Screen card up to date, and reads Apple Weather.'
  s.author         = ''
  s.homepage       = 'https://docs.expo.dev/modules/'
  s.platforms      = { :ios => '15.1' }
  s.source         = { git: '' }
  s.static_framework = true

  s.dependency 'ExpoModulesCore'
  s.frameworks = 'CoreLocation', 'CoreMotion'
  s.weak_frameworks = 'ActivityKit', 'WeatherKit'

  s.pod_target_xcconfig = {
    'DEFINES_MODULE' => 'YES',
  }

  s.source_files = "**/*.{h,m,mm,swift}"
end
