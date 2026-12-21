# Local Setup & Deployment Guide

## Prerequisites
- Node.js 20+ LTS (`node -v`) — verified `v24.19.0`
- npm 10+ (`npm -v`) — verified `11.17.0`
- Git (`git --version`) — verified `2.56.0`
- For Android native builds: **Android Studio** (Android SDK, Platform Tools, Build Tools, Emulator) + JDK 17 — or use **Expo EAS Build** in the cloud.
- For iOS native builds: macOS with Xcode — or **Expo EAS Build** in the cloud.

## 1. Run the Web Dashboard (`apps/web`)
From the project root:
```cmd
cd /d C:\Users\jaide\.gemini\antigravity\scratch\guardian
npm install
copy .env.example apps\web\.env.local
npm run dev:web
```
Open `http://localhost:3000`.
- Without Supabase keys in `apps/web/.env.local`, the app runs in **Local Preview Mode** so you can inspect every screen, generate QR pairing codes, test OpenStreetMap, and test local browser camera/location prompts safely.
- With Supabase keys configured, full Auth, PostgreSQL RLS, Realtime sync, and cross-network WebRTC camera signaling activate automatically.

## 2. Apply Supabase Schema & Migrations
1. Create a Supabase project (or open SQL Editor on your existing project).
2. Run migrations in order:
   - `supabase/migrations/20261220000001_guardian_schema.sql`
   - `supabase/migrations/20261221000001_remove_screen_sharing.sql`
3. Copy your Project URL and Publishable Key (`sb_publishable_...`) into `apps/web/.env.local` and `apps/mobile/.env`.
4. Deploy the push notification Edge Function:
   ```cmd
   supabase functions deploy send-push-notification
   ```

## 3. Configure Cross-Network WebRTC (STUN / TURN)
- Default STUN (`stun:stun.l.google.com:19302`) works out of the box on most Wi-Fi networks.
- For strict mobile carrier CGNAT or symmetric corporate NATs, add server-only TURN variables in `apps/web/.env.local` and Vercel Project Settings (served through the authenticated `/api/webrtc/ice` route):
  - `TURN_SERVER_URL` (e.g. `turn:turn.example.com:3478,turns:turn.example.com:5349`)
  - `TURN_SERVER_USERNAME`
  - `TURN_SERVER_CREDENTIAL`

## 4. Run the Mobile App (`apps/mobile`)
```cmd
cd /d C:\Users\jaide\.gemini\antigravity\scratch\guardian\apps\mobile
npm install
npx expo prebuild --platform android
npx expo run:android
```
Or build an installable APK in the cloud via EAS:
```cmd
npm install -g eas-cli
eas login
eas build --platform android --profile development
```

## 5. Deploy `apps/web` to Vercel
1. Push this repo to GitHub:
   ```cmd
   git remote add origin https://github.com/YOUR_USERNAME/phone-monitizor.git
   git branch -M main
   git push -u origin main
   ```
2. In Vercel, import the GitHub repo and set **Root Directory** to `apps/web`.
3. Add `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, and `NEXT_PUBLIC_APP_URL` (plus optional `TURN_SERVER_*`).
4. Deploy.
