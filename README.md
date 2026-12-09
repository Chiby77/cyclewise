# CycleWise

A private, offline-first period, fertility and pregnancy tracker built with Expo / React Native by Bluewave Technologies.

## Features

- **Today screen**: a cycle ring showing your period, fertile window, ovulation and today's position, with a countdown to your next period. It also warns you when your period is late.
- **Predictions that learn from you**: the averages come from your last 6 cycles, and outliers are ignored. Regularity and variation are reported.
- **Calendar** with logged, predicted, fertile and ovulation days. Tap any day to see or edit what you logged.
- **Fast daily log**: flow, mood, symptoms, discharge, digestion, sex and drive, pregnancy and ovulation tests, activity, notes, temperature, weight, sleep and water. Every field is optional, nothing is pre-selected, and you can move to the previous or next day.
- **Insights**: average cycle and period length, cycle history bars, cycle-length chart, your most common symptoms (overall, during your period and before it), mood frequency, a basal-temperature chart and a weight trend.
- **Three goals**: tracking your cycle, trying to conceive (best days to try) and pregnancy mode (weeks and days, due date, trimester, baby size).
- **Reminders**: period coming, period day, fertile window, ovulation, daily check-in, birth-control pill and water. There are also pad, tampon and cup change reminders with quiet hours and an 8-hour tampon safety alert.
- **AI assistant** that knows your cycle context and keeps your name and email out of what it sends. It runs through a Supabase Edge Function so the API key never ships in the app.
- **Doctor report**: a shareable 3, 6 or 12-month summary, with notes and sexual activity optional.
- **Privacy**: App Lock (biometrics or PIN), offline mode with no account, JSON export and one-tap delete of all data.
- Metric and US units, light and dark themes, and accessibility labels throughout.

## Getting started

```bash
npm install
cp .env.example .env   # then fill in the values below
npx expo start         # needs a dev client build (expo-dev-client)
```

| Variable | Purpose |
| --- | --- |
| `EXPO_PUBLIC_SUPABASE_URL` / `EXPO_PUBLIC_SUPABASE_ANON_KEY` | Cloud accounts and backup. Leave them empty to run fully offline. |
| `EXPO_PUBLIC_SENTRY_DSN` | Optional crash reporting. |
| `EXPO_PUBLIC_GROQ_API_KEY` | **Development only.** A direct Groq key for the assistant. Anything `EXPO_PUBLIC_` is bundled into the app, so production should use the Edge Function. |
| `EXPO_PUBLIC_AI_VIA_SUPABASE` | Set to `false` to skip the Edge Function. |

### Supabase setup

1. Run `supabase/schema.sql` in the SQL editor. You can run it again safely: it adds the v2 profile columns and the row-level security policies.
2. Under **Authentication → URL configuration**, add these redirect URLs: `cyclewise://auth-callback` and `cyclewise://reset-password`.
3. Deploy the assistant:
   ```bash
   supabase secrets set GROQ_API_KEY=gsk_...
   supabase functions deploy ai-chat
   ```

If the server hasn't been migrated yet, sync keeps working: it detects the missing columns and leaves them out.

## Scripts

- `npm run typecheck` runs the TypeScript checks.
- `npm run test:engine` runs the unit tests for the prediction engine and the date maths.

## Android APK releases

`.github/workflows/android-release.yml` builds a release APK on GitHub Actions and attaches it to a GitHub Release. No Expo account is needed.

- **Bump `version` in `app.json`** and push to `main` to publish release `v<version>`. Re-runs for the same version replace its APK.
- **Push a tag** such as `v2.0.1` (`git tag v2.0.1 && git push origin v2.0.1`) to publish release `v2.0.1`.
- **Or run it by hand:** open the **Actions** tab, choose **Android APK release**, then **Run workflow**. The release is named `v<version>-build<n>`.

Every build gets a higher `versionCode`, so each new APK installs over the previous one.

**Build settings:** Settings → Secrets and variables → Actions → **Variables**: `EXPO_PUBLIC_SUPABASE_URL`, `EXPO_PUBLIC_SUPABASE_ANON_KEY` and, if you use Sentry, `EXPO_PUBLIC_SENTRY_DSN`.

**Signing:** without signing secrets the APK is signed with the debug key. That is fine for testing, but Android refuses to update an app when the signing key changes, so set up a release key before sharing widely:

```bash
keytool -genkeypair -v -keystore cyclewise.keystore -alias cyclewise -keyalg RSA -keysize 2048 -validity 10000
base64 -w0 cyclewise.keystore   # paste the output into the ANDROID_KEYSTORE_BASE64 secret
```

Then add these secrets: `ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS` and `ANDROID_KEY_PASSWORD`. Keep the keystore file somewhere safe: if you lose it, you can't ship updates to people who already installed the app.

## Architecture

```
src/
  lib/cycleEngine.ts   Pure prediction engine (periods → cycles → predictions, day info, pregnancy)
  lib/dates.ts         Timezone-safe yyyy-MM-dd helpers
  lib/units.ts         Metric ↔ US conversions (storage is always metric)
  lib/report.ts        Doctor report builder
  db/sqlite.ts         Local database, migrations (PRAGMA user_version)
  services/            Sync, notifications, pad reminders, biometrics
  context/             Auth, Health (single source of truth for logs + predictions), Theme
  components/ui.tsx    Design system: Screen, Header, Card, Button, ListRow, Sheet, Chip, …
  screens/             One file per screen
supabase/              schema.sql + ai-chat Edge Function
scripts/               Engine tests
```

Data is always written to SQLite first and pushed to Supabase in the background. Sync is incremental and uses the newest server timestamp it has seen as a watermark. Edits you haven't synced are never overwritten by older server data, and deletions are synced too.

## What changed in 2.0

**Logic fixes**

- Calendar colours and fertile days were hard-coded to the same dates every month (for example, the 19th–23rd was always shown as a period). Every screen now uses the real engine.
- Empty history showed made-up 2026 cycles and invented weight, temperature, sleep and water values.
- Opening the log and pressing Save recorded a "Light" period plus cramps and diarrhoea that the user never picked.
- Late periods were silently rolled forward, so "late" could never show.
- The calendar always showed and edited *today's* log, whatever day you tapped.
- Dark mode set in Settings never applied, because NativeWind was never told the colour scheme.
- App Lock could get stuck in an unlock loop on iOS, and the lock was skipped entirely on phones without biometrics.
- Offline mode lost the user at every restart, and sign-up with email confirmation turned on failed silently.
- Sync could overwrite local edits, used the device clock as its watermark, shared one watermark across accounts and pushed rows belonging to other users.
- The assistant could return empty answers (a reasoning model given too few tokens) and showed a canned fake reply when it wasn't configured.

**Removed**

- The language picker: it saved nothing and translated nothing.
- The "Widgets" screen: there is no native widget code in the project yet, so it only showed mock-ups.
