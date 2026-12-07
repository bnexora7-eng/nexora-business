# ALPINOSS Mobile

Android-first mobile application built with React Native, Expo SDK 54 and TypeScript.

## Current Android build identity
- Application ID: `com.alpinoss.app`
- App version: `0.5.2`
- Android versionCode: `7`
- Android validation: GitHub Actions workflow `.github/workflows/android-mobile-check.yml`
- Installable release APK workflow: `.github/workflows/android-apk.yml`
- Google Play App Bundle workflow: `.github/workflows/android-play-aab.yml`

## Included
- ALPINOSS home dashboard and tab navigation
- Community, Marketplace and Business workspace entry points
- Account registration, login, logout and account deletion through the ALPINOSS API
- Local Payment Integrity demonstration (ACCEPT / REVIEW / REJECT)
- EUR checkout interface scaffold and payment-order status lookup

## Local development
```bash
cd mobile
npm ci
npm run typecheck
npx expo config --type public
npx expo start
```

## Mobile acceptance tests
The CI APK build verifies dependency installation, production dependency audit, TypeScript, Expo configuration and Android compilation. It does **not** replace testing on a physical Android phone.

Before marking mobile acceptance complete, install the validation APK on a physical Android device and verify:
1. App installs, opens and remains usable after force-close/reopen.
2. Registration, email verification, login, session restoration and logout.
3. Community, Marketplace and Business screens load; verify save/read flows where enabled.
4. Account deletion confirmation and server response (use a dedicated test account only).
5. Network loss, slow API response, empty/error states and Android back navigation.
6. Payment Integrity remains explicitly demonstrational; no live payment or payout is initiated.

Record device model, Android version, build SHA and pass/fail for each case. Do not use real customer, card, bank or payout data during acceptance testing.

## Google Play build
The signed Play AAB workflow requires the existing Android upload signing secrets in GitHub Actions. It builds and verifies an AAB artifact; it does not upload or publish the app to Google Play. Play Console registration, owner review, store listing, declarations, testing track and final release approval remain separate steps.

## Backend configuration and security boundaries
Set `EXPO_PUBLIC_ALPINOSS_API_URL` as a GitHub Actions repository variable when a non-default API URL is required. The legacy `EXPO_PUBLIC_NEXORA_API_URL` variable remains a compatibility fallback. The default endpoint is the ALPINOSS API hosted on Render.

- Payment Integrity uses illustrative rules and does not move money.
- Live payments and payouts remain disabled.
- Never put bank credentials, card data, API secrets or payout details in the mobile client.
- Secrets belong in server-side environment variables, never in this repository or app bundle.
