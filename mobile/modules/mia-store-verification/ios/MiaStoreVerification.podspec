Pod::Spec.new do |s|
  s.name = 'MiaStoreVerification'
  s.version = '1.0.0'
  s.summary = 'Verified StoreKit installation environment'
  s.description = 'Returns only verified StoreKit app transaction metadata.'
  s.license = { :type => 'MIT' }
  s.author = 'Mia Home AI'
  s.homepage = 'https://miahomeai.com'
  s.platforms = { :ios => '16.0' }
  s.source = { :git => 'https://github.com/Csper001/MIA.git' }
  s.static_framework = true
  s.swift_version = '5.9'
  s.dependency 'ExpoModulesCore'
  s.source_files = '**/*.{h,m,mm,swift,hpp,cpp}'
end
