# Chess — Classic Online & Offline (vs Bot) with Next.js

Classic chess with full rules, click-to-move legal highlights, multi-room online play, and an offline AI bot with 4 difficulty levels. Ready for Vercel deployment.

## Features

- Full chess rules via `chess.js` (castling, en passant, promotion, check, mate, stalemate, draw)
- Click-to-move with legal destination dots/capture rings + drag-and-drop
- **Online multiplayer (unlimited parallel rooms)**: create a room with any unique code (warns if already taken) and share it with your opponent to join
- **Offline vs Bot**: 4 difficulty levels (Minimax + Alpha-Beta + Piece-Square Tables + MVV-LVA ordering), color choice, and undo
- Zero-database storage (in-memory + JSON persistence in `os.tmpdir()` with 12h TTL cleanup)

## Local setup

```bash
cp .env.example .env.local
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

## Deploy on Vercel

1. Connect the repository to Vercel.
2. Optionally set `SESSION_SECRET` in Environment Variables.
3. Deploy.

> Note: Rooms are stored in memory + `/tmp/chess-rooms-v1.json` without an external database. On Vercel serverless, requests hitting the same warm instance share rooms seamlessly; for strict cross-region/multi-instance persistence at very high scale, swap `src/lib/game-store.ts` to Upstash Redis / Vercel KV.

## Scripts

- `npm run dev` — development
- `npm run build` — production build
- `npm start` — run production build
