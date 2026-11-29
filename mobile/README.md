# ALPINOSS Mobile

Android-first mobile application built with React Native, Expo SDK 54 and TypeScript.

## Included
- ALPINOSS home dashboard and tab navigation
- Community, Marketplace and Business workspace entry points
- Account registration, login, logout and account deletion through the ALPINOSS API
- Local Payment Integrity demonstration (ACCEPT / REVIEW / REJECT)
- EUR checkout interface scaffold and payment-order status lookup

## Run locally
```bash
cd mobile
npm install
npx expo start
```

## Android build
- Application ID: `com.alpinoss.app`
- Version: `0.5.1` (versionCode `6`)
- GitHub Actions workflow: `.github/workflows/android-apk.yml`
- The workflow performs a production dependency audit, TypeScript check, Android release build, APK signature verification and package-metadata verification.
- The resulting APK is an installable test build. It is not a Google Play Store release.

## Backend configuration
Set `EXPO_PUBLIC_ALPINOSS_API_URL` as a GitHub Actions repository variable when a non-default API URL is required. The application retains the legacy `EXPO_PUBLIC_NEXORA_API_URL` variable as a compatibility fallback. The default endpoint is the ALPINOSS API hosted on Render.

## Operational boundaries
- This is a pre-production prototype, not a production banking or payment application.
- Payment Integrity uses illustrative rules and does not move money.
- Live payments and payouts are disabled. Mollie checkout requires approved merchant onboarding and a server-side API key in Render.
- Never put bank credentials, card data, API secrets or payout details in the mobile client.
- Production monetization requires appropriate legal/business setup, provider onboarding/KYC, server-side price validation, webhook verification, idempotency, refunds/disputes handling and payout configuration.
- Digital subscriptions distributed through Google Play must follow applicable Google Play Billing requirements. Marketplace transactions require a separately assessed marketplace payment flow and provider approval.
- Secrets belong in server-side environment variables, never in this repository or the app bundle.
