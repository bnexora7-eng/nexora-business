# ALPINOSS — mobile acceptance and Google Play release gates

This checklist separates automated build checks, physical-device acceptance and actions that require the Play Console owner.

## 1. Automated mobile build
- [ ] Locked dependency install (`npm ci`)
- [ ] Production dependency audit
- [ ] TypeScript check
- [ ] Expo public configuration validation
- [ ] ALPINOSS package/version and safe payment-default checks
- [ ] Android debug APK build and artifact verification

A green CI run proves that the project compiles and packages. It does not prove that the app behaves correctly on a physical phone.

## 2. Physical Android phone tests
- [ ] Install and launch the exact CI APK
- [ ] Registration and email verification with a dedicated test account
- [ ] Login, session restoration, logout
- [ ] Community load and publish/read where enabled
- [ ] Marketplace load and publish/read where enabled
- [ ] Business workspace save/load
- [ ] Account deletion using a dedicated test account
- [ ] Offline, slow-network, API error and Android back-navigation behaviour
- [ ] Confirm payment demo is non-transactional and live payments/payouts remain disabled

Record device model, Android version, APK commit SHA, test result and reproducible defects. Physical-device checks cannot be completed by CI.

## 3. Google Play preparation and release
- [ ] Build and verify signed AAB with the configured upload key
- [ ] Verify package ID and versionCode against the existing Play Console app record
- [ ] Confirm Play Console developer account and app ownership
- [ ] Prepare icon, feature graphic, phone screenshots and support contact
- [ ] Confirm privacy policy and account-deletion URL
- [ ] Complete Data safety, content rating, target audience, ads and app-access declarations
- [ ] Complete required closed testing, if applicable to the developer account
- [ ] Owner uploads AAB to the selected Play testing track
- [ ] Owner reviews Play validation and approves rollout

GitHub Actions can build and verify the AAB. It does not perform Play Console upload or publish a release. Do not publish until physical-device acceptance, legal/privacy review and Play Console declarations are complete.
