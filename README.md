# SFCK Native

A React Native app built with Expo (managed workflow).

## Prerequisites

- [Node.js](https://nodejs.org) (LTS) and npm
- A phone with the **Expo Go** app installed (Android: Play Store, iOS: App Store) — for quick local testing
- For real installable builds (APK/IPA, TestFlight, Play Store):
  - [EAS CLI](https://docs.expo.dev/build/setup/): `npm install -g eas-cli`
  - An Expo account with access to this project
  - For iOS builds specifically: a Mac with Xcode + CocoaPods, or rely entirely on EAS's cloud build servers (no local Xcode required)

## Step 1 — Clone the Repository

```
git clone https://github.com/Ajith-cloudstick/SFCK-native.git
cd SFCK-native
```

## Step 2 — Install Dependencies

```
npm install
```

## Step 2b — The SFCK API

Nothing to set while developing. Start the API (`go run .` in `sfck-erp/backend`, port 8095), then start the app as usual:

```
npx expo start --tunnel --clear
```

`metro.config.js` forwards every `/api/v1/*` request from the phone to the API on this computer, so the API works through the same Expo tunnel (or over Wi-Fi without `--tunnel`). Leave `EXPO_PUBLIC_API_URL` empty in `.env`: release builds use the live server `https://sfck.susmitha.site/api/v1` (set in `src/common/services/httpClient.ts`). Set the variable only to point a build at another server. If the API runs on another port, start Metro with `SFCK_API_TARGET=http://127.0.0.1:<port>`.

If Expo prints "failed to start tunnel" (session closed / remote gone away), ngrok dropped the connection — run the same command again.

Sign in with a field account, for example `cc.worker.ma.cc.i` / `sfck@123` on the dev database (see `LOGINS.md` at the repo root). The account's role needs the "can sync mobile device" permission.

Everything the user does (attendance, block and muster assignments, collection) is saved to SQLite on the phone first and pushed to `/sync/push` when there is a connection, so the app keeps working offline. Open the account menu (avatar, top right) → Sync centre to see pending or rejected records.

## Step 3 — Run the App Locally (Expo Go)

Use this for day-to-day development and quick testing on your own device.

```
npm start
```

This runs `expo start` and prints a QR code in the terminal.

- **On your phone**: open Expo Go and scan the QR code (phone and computer must be on the same Wi-Fi network).
- **Android emulator**: press `a` in the terminal after `npm start`.
- **iOS simulator** (Mac only): press `i` in the terminal after `npm start`.
- **If your phone can't reach your computer's network** (VPN, restricted Wi-Fi, etc.):
  ```
  npm start -- --tunnel
  ```

Other available scripts (see `package.json`):
```
npm run android   # expo start --android
npm run ios        # expo start --ios
```

## Step 3b — Run in a Browser (Web Preview)

For presentations only: the real app, inside an Android phone frame in the browser. Run `npx expo start --tunnel --clear`, then press `w` or open **http://localhost:8081**.

All of the web preview lives in [`web/`](web/README.md), which also explains how to remove it.

## Step 4 — Git Workflow Before Any Build

Always make sure the latest code is committed and pushed before taking a build:

```
git status
git add .
git commit -m "Build ready changes"
git push origin <your-branch>
```

Confirm the latest commit is visible on GitHub before triggering a build, and that you're building the branch you mean to. GitHub Actions builds the branch you pick when you press **Run workflow**.

## Releasing and in-app updates

The app is **not** published on Google Play or the App Store. Users install it once from an APK link; after that every new version reaches them inside the app, from **More → App update**. The app also checks by itself after sign-in, and again when it returns to the foreground (at most every 5 minutes).

The version users see is `expo.version` in `app.json`. **Raise it on every release**: the app only offers a version higher than the one it runs.

| What changed | Release | What users do |
|---|---|---|
| JavaScript only: screens, design, text, bug fixes, API calls | Raise `expo.version`, then run `npm run update:preview` (or GitHub Actions → **Mobile build** → `ota-update`) | Tap **Download**, then **Restart** |
| Native: a new native library, permission, icon, splash or Expo SDK | Raise `runtimeVersion` **and** `expo.version`, then GitHub Actions → **Mobile build** → `build`, `android`, `preview` | Tap **Download**, then **Install**; Android asks "Update this app?" and the data stays |

Rules:
- Never run a bare `eas update`. `npm run update:preview` copies the profile's env into the update; a bare one can leave phones on the wrong setup.
- Raise `runtimeVersion` for any native change. An update that needs a native module the installed app lacks will crash it.
- Only `preview` builds are offered to users. Do not build `production`: it is set up for the stores, which this app does not use.

### Building the APK and a development build

GitHub Actions → **Mobile build** → **Run workflow**:

| action | platform | profile | Result |
|---|---|---|---|
| `build` | `android` | `preview` | The installable APK, published to this repo's Releases with a `latest.json`. Share `https://github.com/Ajith-cloudstick/SFCK-native/releases/latest/download/sfck.apk` once. Installed apps then offer it themselves. |
| `build` | `android` | `development` | A development-client APK for developers. Download it from the run page → **Artifacts** (`sfck-dev-apk`). It is **not** published, so users are never offered it. Start the app with `npx expo start --dev-client`. It has the same app id as the real app, so installing it replaces the installed app (the data stays). |
| `ota-update` | any | any | The in-app update only (same as `npm run update:preview`). |
| `build` | `ios` or `all` | `preview` | A TestFlight build. Off by default; see below. |

One-time setup in this repo's **Settings → Secrets and variables → Actions**:
- Secret `EXPO_TOKEN`: an Expo robot token.
- Secret `RELEASES_TOKEN`: a fine-grained token with Contents read and write on this repo.
- The repo must be **public**, or the phones cannot read `latest.json`. If it must stay private, move the APK and `latest.json` to a separate public releases repo and change `RELEASES` in `src/common/utils/appUpdate.ts` and `RELEASES_REPO` in `.github/workflows/mobile.yml` to match.
- iPhone only: variable `TESTFLIGHT_URL` (the public TestFlight link), `ascAppId` under `submit.preview-testflight` in `eas.json`, and Apple credentials from `npx eas credentials -p ios`.

Test an update on a real installed build: updates do not run in Expo Go or a development client. Install version 1.0.0, publish 1.0.1 with `npm run update:preview`, then open the app and check **More → App update**.

## Step 5 — Login to Expo/EAS

```
eas login
```

Use the team's shared Expo account credentials.

## Step 6 — Development Build

Use a development build (installable app with dev tools) for simulator/device testing, QA, and debugging beyond what Expo Go supports:

```
eas build --platform android --profile development
eas build --platform ios --profile development
```

If updates aren't reflecting properly, clear the cache:

```
eas build --platform android --profile development --clear-cache
eas build --platform ios --profile development --clear-cache
```

## Step 7 — Preview Build

Distributed internally (e.g. for QA/testers) without dev tools:

```
eas build --platform android --profile preview
eas build --platform ios --profile preview
```

## Step 8 — Production Build

> **Not used for SFCK.** The app is not published on the stores; releases go out as APK + in-app updates (see "Releasing and in-app updates" above). Steps 8, 10 and 11 stay here only in case that changes.

Use for App Store / Play Store submission:

```
eas build --platform android --profile production
eas build --platform ios --profile production
```

With cache cleared, if needed:

```
eas build --platform android --profile production --clear-cache
eas build --platform ios --profile production --clear-cache
```

Build numbers/versions are managed automatically (`appVersionSource: "remote"`, `autoIncrement: true` in `eas.json`) — no manual Xcode build-number bump should be needed.

## Step 9 — View Build Details

Build logs, status, download links, and errors can be checked at [expo.dev](https://expo.dev) under this project's Expo account, or by running:

```
eas build:list
```

## Step 10 — Submit to App Store / Play Store

```
eas submit --platform ios
eas submit --platform android
```

Select the desired build during submission. Note: store credentials are not yet configured in `eas.json` (`submit.production` is empty) — you'll be prompted to provide them, or configure them ahead of time.

## Step 11 — TestFlight / Internal Testing (iOS)

In [App Store Connect](https://appstoreconnect.apple.com):
1. Open the app
2. Go to **TestFlight**
3. Select the tester group:
   - **Internal Testers** — in-house/developer/QA testing
   - **External Testers** — client testing, public beta

## Final Checklist Before a Production Build

- [ ] On the branch you mean to release, with the latest code pulled
- [ ] All changes committed and pushed to GitHub
- [ ] Expo login successful (`eas login`)
- [ ] Correct build profile selected (`development` / `preview` / `production`)
- [ ] Build completed successfully (check on expo.dev)
- [ ] Tested before sharing with clients or external testers
