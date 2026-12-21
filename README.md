# Phone Monitizor

Consent-first cross-platform parental device assistance platform built around two focused capabilities: **Remote Camera Assistance** and **Authorized Live Location Sharing**.

Built with **Next.js 16**, **React Native / Expo Development Builds**, **TypeScript**, **Tailwind CSS**, **Supabase**, **PostgreSQL RLS**, **Leaflet + OpenStreetMap**, and **WebRTC (STUN/TURN)**.

> **Privacy Boundary:** Devices pair once with explicit device-owner review, camera assistance uses native OS camera permissions and foreground indicators with an immediate Stop control, and location is never collected when sharing is turned off.

## Quick Start

```cmd
npm install
npm test
npm run dev:web
```

See:
- [docs/architecture.md](docs/architecture.md)
- [docs/security.md](docs/security.md)
- [docs/setup.md](docs/setup.md)
