# Phone Monitizor — Architecture

## Overview
Phone Monitizor is a **consent-first**, cross-platform parental device assistance platform focused on:
1. **Remote Camera Assistance** — encrypted WebRTC camera streaming with native OS camera permissions, foreground service visibility, and explicit active-session controls.
2. **Live Location Sharing** — native Android/iOS location updates displayed on an interactive OpenStreetMap dashboard with accuracy radius, timestamp, and instant revocation.

```
guardian/
├── apps/
│   ├── web/              # Next.js 16 (App Router, TypeScript, Tailwind CSS)
│   │                     # Parent Dashboard + Child Web Interface + WebRTC ICE API + Signaling
│   └── mobile/           # React Native + Expo Development Build (Android & iOS)
│                         # expo-camera, expo-location, expo-notifications,
│                         # Android camera/location foreground service plugin
├── packages/
│   └── shared/           # Shared TypeScript types, Zod schemas, constants, theme tokens & tests
├── supabase/
│   ├── migrations/       # PostgreSQL schema, triggers, RPCs, indexes, RLS
│   ├── functions/        # Edge Function: Expo Push Notification dispatch
│   └── seed.sql
└── docs/                 # Architecture, Security & Setup guides
```

## Real-Time Cross-Network Communication
1. **Control Plane:** Supabase PostgreSQL with Row Level Security (`devices`, `device_pairings`, `device_permissions`, `session_requests`, `monitoring_sessions`, `location_updates`, `activity_logs`, `notification_preferences`).
2. **Signaling:** Supabase Realtime Broadcast channels scoped per approved camera session (`guardian:session:{sessionId}`).
3. **Media Plane:** Peer-to-peer encrypted **WebRTC** (DTLS-SRTP) configured via `/api/webrtc/ice` (STUN + optional server-configured TURN relay) so parent and child devices connect reliably across separate Wi-Fi and mobile carrier networks.
4. **Maps:** **Leaflet + OpenStreetMap** on the web dashboard (zero API key required, pulsing exact-location pin, accuracy circle, and light/dark styling).

## Important Hosting Boundary
- **Vercel** hosts `apps/web` (the Next.js dashboard and `/api/webrtc/ice` route).
- **Android APK/AAB** and **iOS IPA** are built separately via **Android Studio / Xcode / Expo EAS Build**. Deploying the website to Vercel does **not** deploy native mobile apps.
