# Color Clash

Competitive 2–8 player online multiplayer territory-capture arcade game built with **Phaser 3**, **React**, **TypeScript**, **Vite**, **Express**, and **Socket.IO**.

## Architecture

- **`src/shared/`** — Single source of truth for game rules, constants, Zod schemas, Socket.IO contracts, and the deterministic `ColorClashSimulation` engine (shared identically between the authoritative Node.js server and local Solo Practice mode).
  - `types.ts` — Shared entities, REST contracts, and typed Socket.IO event maps.
  - `constants.ts` — Configurable 30×30 arena rules, 180s default duration, 8 distinct cartoon characters, 4 power-ups, and 3 symmetric obstacle maps.
  - `validation.ts` — Zod validation for all client inputs and REST/socket payloads.
  - `simulation.ts` — Fixed-step movement, obstacle collision, tile painting, Paint Shield locking, Paint Bomb explosion, Paint Magnet aura, AI bot steering, scoring, and winner calculation.
- **`server/` & `server.ts`** — Full-stack Express + Socket.IO server attached to port 3000 with Vite middleware in dev and static `dist/` serving in production.
  - `server/gameRoom.ts` — Authoritative 20Hz match loop, token-based reconnection, host migration, optional AI bots, and rematch voting.
  - `server/roomManager.ts` — Private room code lifecycle, public matchmaking queue, in-memory match history repository (ready to swap to PostgreSQL in Phase 4), and stale room cleanup.
- **`src/game/`** — Isolated Phaser 3 rendering engine and procedural Web Audio synthesizer.
  - `ColorClashScene.ts` — Live title showcase, Solo Practice, and interpolated online Socket.IO modes with 3D-extruded obstacles, ripple effects, particles, squash-and-stretch characters, and camera shake/hitstop.
  - `arenaTextures.ts` — Procedural high-DPI canvas textures for characters and power-ups.
  - `audio.ts` — Zero-asset Web Audio synth for paint pops, power-up FX, countdown tones, victory fanfare, and optional background groove.
- **`src/components/`** — Full-viewport Game Shell UI (`TitleMenu`, `RoomLobby`, `JoinRoomModal`, `MatchmakingOverlay`, `GameplayHud`, `ResultsModal`, `SettingsModal`).

## Scripts

- `npm run dev` — Starts Express + Socket.IO + Vite middleware on `http://localhost:3000`
- `npm run build` — Builds the Vite client (`dist/`) and bundles the server (`dist-server/server.js`)
- `npm start` — Runs the production server
- `npm run lint` — TypeScript type check (`tsc --noEmit`)
- `npm test` — Runs Vitest unit tests (`tests/simulation.test.ts`)

## Testing Real Multiplayer Locally

1. Run `npm run dev` (or open the running preview URL).
2. Open the app in **two separate browser tabs or devices** (per-tab `sessionStorage` keeps each tab's player session independent).
3. Either click **Quick Match Online** on both tabs, or click **Create Room** on Tab 1 and **Join Code** on Tab 2.
