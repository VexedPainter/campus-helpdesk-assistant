# Campus Helpdesk Assistant — Web Frontend (`helpdesk-web`)

Next.js 15.5 + React 19 App Router frontend for the **Campus Helpdesk Assistant** (*Greenfield Institute of Technology* — fictional demo college), built on `jks-engine` (`glass-dark` concept with Manrope & JetBrains Mono).

## Windows Setup & Prerequisites

- **Node.js:** `20+` (verified on `v24.14.0`).
- **Windows cross-platform scripts:** `npm run pack-engine` (`scripts/pack-engine.mjs`) and `npm run fonts` (`scripts/fonts.mjs`) use Node `fs`/`path`/`fileURLToPath` rather than POSIX `mkdir -p` / `mv`.
- **IPv4 Backend URL:** Always use `http://127.0.0.1:8000` (not `localhost`) on Windows to avoid IPv6 `::1` resolution delays/failures against FastAPI.

## Ports

- `3000`: Next.js dev server (`npm run dev`)
- `3200`: Next.js production server (`npm run start`)
- `8000`: FastAPI backend (managed externally; never touched by frontend scripts)
- `5678`: n8n workflow server (managed externally)

## Environment Variables

Copy `.env.local.example` to `.env.local` (`.env.local` is git-ignored):

```env
HELPDESK_API_URL=http://127.0.0.1:8000
HELPDESK_API_KEY=your-backend-api-key
STAFF_PASSCODE=your-staff-passcode
SESSION_SECRET=replace-with-long-random-secret
```

## How It Talks to the Backend

- The browser **never** sees `HELPDESK_API_KEY`.
- All backend calls go through Next.js App Router handlers (`app/api/**`) which attach `X-API-Key` server-side.
- Public routes: `POST /api/enquiries`, `GET /api/track/[ticket]` (returns only `{ ticket_id, status, stages, created_at, updated_at, emailDelivered }`), `GET /api/health` (`{ online }`), `GET /api/documents`, `GET /api/documents/[id]/file`.
- Staff routes (`/api/staff/**`): `login`, `logout`, `queue`, `tickets`, `tickets/[id]`, `tickets/[id]/decision`, `tickets/[id]/verify-email`, `stats`, `a2a`, `documents`, `documents/[id]/file`.

## Security Notes

- **Demo-grade Staff Auth:** `/staff/*` and `/api/staff/*` are protected by [middleware.js](./middleware.js) and [lib/auth.js](./lib/auth.js) using an `httpOnly`, `sameSite=lax` cookie (`hd_staff_session`) signed with HMAC-SHA256 (`SESSION_SECRET`, 8-hour expiry) and constant-time passcode verification (`crypto.timingSafeEqual`). This is demo-grade single-passcode authentication for Assignment 2, not production multi-user IAM.
- **Rate Limiting:** `POST /api/enquiries` enforces an in-memory 5 requests/minute/IP rate limit (`lib/rateLimit.js`) to protect LLM quota.
- **Unverified Browsers:** Browser checks were run in headless Chromium only. **Safari (WebKit) and Firefox (Gecko) are untested** on real devices (`npm run compat` checks documented MDN support only).

## Scripts & Verification

Inside `helpdesk-web/`:
- `npm run pack-engine` — Pack `../` into `.pack/jks-engine.tgz`
- `npm run fonts` — Build `.design/` tokens and copy self-hosted `.woff2` fonts into `public/fonts/`
- `npm run build` / `npm run start` — Production build and server on port `3200`
- `npm test` — Unit tests (`tests/*.test.mjs`)

From `JKs-Engine/` root:
- `node scripts/e2e-next.mjs --url=http://127.0.0.1:3200`
- `node scripts/vitals.mjs --url=http://127.0.0.1:3200 --profile=good`
- `npm run facts -- check --file=helpdesk-web/FACTS.json`
- `npm run facts -- scan --url=http://127.0.0.1:3200 --file=helpdesk-web/FACTS.json`
