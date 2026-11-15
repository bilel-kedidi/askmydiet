# AskMyDiet — mobile

Expo (SDK 58) + Expo Router + TypeScript (strict), TanStack Query for server state, Zustand for auth state,
Expo SecureStore for the API token.

```bash
cd mobile
cp .env.example .env      # set EXPO_PUBLIC_API_URL to your Rails server
npm install
npm start                 # then press i (iOS simulator) or a (Android)
npm run typecheck && npm test
```

The API runs from the repo root (`bin/rails server`). Android emulators reach the host at `10.0.2.2`
(used automatically when `EXPO_PUBLIC_API_URL` is unset). If port 3000 is taken: `bin/rails server -p 3100`
and set `EXPO_PUBLIC_API_URL=http://localhost:3100`.

## Structure

- `src/app` — Expo Router routes. `(auth)` for signed-out screens, `(app)` for signed-in ones
  (guarded with `Stack.Protected`); `(app)/(tabs)` holds Today, Meals, Workouts, Weight, Settings.
- `src/api` — fetch client (`client.ts`), response types (`types.ts`), TanStack Query hooks (`hooks.ts`).
- `src/stores/auth.ts` — session lifecycle; 401 anywhere signs the user out.
- `src/ui` — small themed component kit (light/dark).

Sign-in is Google only (`@react-native-google-signin/google-signin`, a native module: needs a dev-client/EAS build, not Expo Go).
Set `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID` and `EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID`, replace the `iosUrlScheme` in `app.json` with the iOS
reversed client id, and set `GOOGLE_CLIENT_IDS` on the API to the web client id (plus any others you want accepted).

## Coach tab

`src/api/coach.ts` sends the message (the server answers 202 and writes the reply in a background job) and then polls the reply every
~600 ms (`pollCoachReply`), so text and tool actions appear as they are written. Reopening the tab while a reply is in flight resumes it.
Tool actions show as "✓ Logged lunch…" lines, and plan suggestions as cards the user accepts or dismisses.
Push notifications need a real device and an EAS project id (`eas init`, then `extra.eas.projectId` in `app.json`).

## Meal photos

`src/lib/photo.ts` picks a photo (camera or library) and downsizes it to a 1280 px JPEG before upload.
Uploads use `expo/fetch`, which only accepts `expo-file-system` `File` objects as multipart file parts
(`{ uri, name, type }` objects fail with "Unsupported FormDataPart implementation").
Stored photos are shown with `AuthImage`, which sends the bearer token, because there are no public photo URLs.

## Photo credits

Welcome screen photos from [Unsplash](https://unsplash.com) (Unsplash License):

- `assets/onboarding/slide-1.jpg`: Ella Olsson, [salmon dinner with quinoa and broccoli](https://unsplash.com/photos/salmon-dinner-with-quinoa-and-broccoli-mmnKI8kMxpc)
- `assets/onboarding/slide-2.jpg`: Joanie Simon, [fruits, seeds and spices in bowls](https://unsplash.com/photos/an-overhead-shot-of-fruits-seeds-and-spices-in-bowls-2r8BzVYZIeo)
- `assets/onboarding/slide-3.jpg`: Alexander Mils, [bowl of cereal with sliced fruits](https://unsplash.com/photos/bowl-of-cereal-with-sliced-fruits-and-spoon-5X8oLkzZ1fI)

Resized and cropped for the app.
