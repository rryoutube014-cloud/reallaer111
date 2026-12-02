# NIGHTFALL — The Village of Shadows Deployment Guide

## 1. Real-Time Full-Stack Server (Out-of-the-Box Production Ready)
The application runs an authoritative Node.js + Express + WebSocket (`ws`) server in `server.ts` on port `3000` (or `process.env.PORT`).
All game states, secret role isolation, 4 chat channels, voting, and match history are persisted atomically to `./data/nightfall-state.json` and synchronized in real time via WebSockets (`/ws`).

### Environment Variables
- `PORT`: Server port (defaults to `3000`)
- `NODE_ENV`: Set to `production` in deployment

### Build & Run
```bash
npm install
npm run build
npm start
```
Hosting providers supporting Node.js + WebSockets (e.g., Cloud Run, Railway, Render, Fly.io) expose a single permanent URL (e.g. `https://nightfall-village.example.com`) that all 7–12 friends open directly on their phones without registration.

## 2. Optional Supabase + Vercel Architecture
If you want to back the game with Supabase PostgreSQL:
1. Run `supabase/migrations/001_nightfall_schema.sql` in the Supabase SQL Editor.
2. Add `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` to server environment variables (never expose `SUPABASE_SERVICE_ROLE_KEY` to the browser).
3. Keep all role assignment, night resolution, voting, and chat projection inside server API routes / Edge Functions so clients never query secret roles directly.
