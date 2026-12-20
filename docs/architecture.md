# Phone Monitizor — Architecture

## Overview
Phone Monitizor is a **consent-first**, cross-platform parental device assistance platform designed to connect parent and child devices across different Wi-Fi and cellular networks over the internet.

```
guardian/
├── apps/
│   ├── web/              # Next.js 16 (App Router, TypeScript, Tailwind CSS)
│   │                     # Parent Dashboard + Child Web Interface + WebRTC signaling
│   └── mobile/           # React Native + Expo Development Build (Android & iOS)
│                         # expo-camera, expo-location, expo-notifications,
│                         # Android MediaProjection plugin, iOS ReplayKit bridge
├── packages/
│   └── shared/           # Shared TypeScript types, Zod schemas, constants, theme tokens
├── supabase/
│   ├── migrations/       # PostgreSQL schema, triggers, RPCs, indexes, RLS
│   ├── functions/        # Edge Function: Expo Push Notification dispatch
│   └── seed.sql
└── docs/                 # Architecture, Security, Setup & Native Screen Sharing guides
```

## Real-Time Cross-Network Communication
1. **Control Plane:** Supabase PostgreSQL with Row Level Security (`devices`, `device_pairings`, `device_permissions`, `session_requests`, `monitoring_sessions`, `location_updates`, `activity_logs`, `notification_preferences`).
2. **Signaling:** Supabase Realtime Broadcast channels scoped per approved session (`guardian:session:{sessionId}`).
3. **Media Plane:** Peer-to-peer encrypted **WebRTC** (DTLS-SRTP) using STUN/TURN so parent and child devices connect reliably across separate Wi-Fi or mobile carrier networks.
4. **Maps:** **Leaflet + OpenStreetMap** on the web dashboard (zero API key required, works out of the box with light/dark tile styling). Optional Google Maps or Mapbox providers can be swapped in cleanly later.

## Important Hosting Boundary
- **Vercel** hosts `apps/web` (the Next.js dashboard and server route handlers).
- **Android APK/AAB** and **iOS IPA** are built separately via **Android Studio / Xcode / Expo EAS Build**. Deploying the website to Vercel does **not** deploy native mobile apps.
