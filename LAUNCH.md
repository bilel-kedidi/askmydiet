# Launch checklist

Things that need your accounts, a device or a real person, so they can't be done from code. Tick them off in order.
Details for each integration are in the README.

## 1. Legal pages and monitoring
- [ ] Fill the placeholders in the website text (legal name, address, country, hosting provider, backup retention days, supervisory
      authority): `python3 website/build.py --check` lists what is left. The Privacy Policy already covers progress photos, saved
      foods, the trial-ending notice and the in-app data export.
- [ ] Publish a Privacy Policy and Terms of Use. The app links to `https://askmydiet.com/privacy` and `/terms` by default
      (Settings, sign-up, paywall); set `EXPO_PUBLIC_PRIVACY_URL` / `EXPO_PUBLIC_TERMS_URL` in `mobile/eas.json` if they live elsewhere.
      The policy must say the coach and meal estimates send text and photos to an AI provider, and that health data (if connected)
      is only sent to the coach after the user opts in. The barcode scanner sends the scanned number (nothing else) straight
      from the phone to Open Food Facts (openfoodfacts.org); mention that too.
- [ ] Create a Sentry project (React Native), put its DSN in `EXPO_PUBLIC_SENTRY_DSN` for the `preview` and `production` profiles.
      Reporting is off without a DSN. It sends no personal data, request bodies or screenshots. To upload source maps later, set
      `SENTRY_AUTH_TOKEN` as an EAS secret and remove `SENTRY_DISABLE_AUTO_UPLOAD` from `eas.json`.

## 2. Subscriptions (RevenueCat)
Follow "Setup checklist" in the README (App Store Connect / Play Console products, RevenueCat entitlement `premium` and offering,
webhook to `/api/v1/webhooks/revenuecat`). Then:
- [ ] Add `EXPO_PUBLIC_REVENUECAT_IOS_KEY` and `EXPO_PUBLIC_REVENUECAT_ANDROID_KEY` (public SDK keys) to the build profiles in `eas.json`.
- [ ] Set `REVENUECAT_WEBHOOK_AUTH` on the server to the same string as the webhook's Authorization header.
- [ ] Build a development build and buy with an Apple sandbox tester / Google licence tester. Check: the paywall shows both prices,
      the purchase turns the plan to premium (Settings), the admin page shows the user as premium, Restore purchases works on a
      second device, and cancelling lets premium run out at the end of the paid period.

## 3. Run on real devices
- [ ] Android: Health Connect connect screen, first sync, a manual weigh-in written back, disconnect (synced data disappears).
- [ ] iOS: Apple Health permission screen (denied types read as empty), sync, disconnect.
- [ ] Coach with the production models (`COACH_MODEL` defaults to Sonnet): `rake 'coach:check_model[claude-sonnet-5-5]'`, then read
      real conversations: a plan change, a plateau, a bad day, and the wellbeing/safety wording.
- [ ] Meal estimates from photos on a phone camera (not simulator images), plus the barcode scanner on a few packaged foods.
- [ ] Limits: use up the free coach messages and estimates; the limit card shows the reset time and the Premium button.
- [ ] Push reminders arrive (needs a development or production build, not Expo Go).
- [ ] Progress photos: take one with the camera and one from the library, check the before/after view, long-press to delete.
- [ ] Offline meals: turn on airplane mode, save a meal (Today shows "will sync"), turn it off and check it appears within 30 s.
- [ ] Trial-ending push: in a production-like build, `TrialEndingJob.perform_now` for a test user whose `trial_ends_at` is under 24 h away; tapping the push opens the paywall.
- [ ] Settings: "Export my data" opens the share sheet with the JSON; "Delete account" removes the account and signs out.

## 4. Store submission
- [ ] Google Play health declaration; Apple HealthKit disclosure and Paid Apps agreement.
- [ ] Ads: none are connected. Either ship without, or follow "Ads (free plan)" in the README (consent form, blocked categories).
- [ ] Production server needs: `RAILS_MASTER_KEY`, `DATABASE_URL`, `ANTHROPIC_API_KEY`, `APP_HOSTS`, a job worker, and an admin
      (`bin/rails 'admin:grant[you@example.com]'`).
