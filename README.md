# Chess — classic two-player with Next.js

Two-player classic chess with full rules. Deployable on Vercel.

## Features

- Full chess rules via `chess.js` (castling, en passant, promotion, check, mate, stalemate, draw)
- Shared password gate from `.env`
- Live sync between two players
- Persian UI

## Local setup

```bash
cp .env.example .env.local
npm install
npm run dev
```

In `.env.local`:

```env
CHESS_PASSWORD=your-shared-password
SESSION_SECRET=a-long-random-secret
```

If the password contains `$`, escape it as `\$` (Next.js expands `$VAR` in env files).

Open [http://localhost:3000](http://localhost:3000). Both players use the same password; first is White, second is Black.

## Deploy on Vercel

1. Connect the repo to Vercel.
2. Set Environment Variables:
   - `CHESS_PASSWORD`
   - `SESSION_SECRET`
3. Deploy.

Game state is kept in server memory, which is fine for casual two-player games. If the board resets after a long idle, click "شروع مجدد".

## Scripts

- `npm run dev` — development
- `npm run build` — production build
- `npm start` — run production build
