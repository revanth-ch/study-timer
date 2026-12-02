# Our Little Study Space

A private, zero-login, real-time shared study dashboard for two people — a cozy digital desk where one person starts and stops their study clock while their partner sees live progress, study graphs, and sends reactions.

---

## Tech Stack

- **Frontend:** React 19, TypeScript, Vite
- **Styling & UI:** Tailwind CSS, shadcn/ui-style Radix primitives, Lucide React
- **Charts:** Recharts
- **Sync Backend:** Vercel Serverless API (`/api/space`) + Upstash / Vercel Redis (`KV_REST_API_*` or `UPSTASH_REDIS_REST_*`) with atomic Lua CAS concurrency
- **Local Development Persistence:** Automatic local JSON store (`.study-space-data.json`) built into Vite dev middleware — zero external accounts needed to run locally
- **Hosting:** Vercel (`vercel.json` included)

---

## How Synchronization Works (Zero Login, Always in Sync)

- **No authentication required:**
  - Student desk opens directly at `/`
  - Girlfriend's read-only + reaction room opens directly at `/shared` (or `/her`)
- **Server-authoritative timestamps:** Only `start_time` and break timestamps are stored on the backend using server UTC time (`Date.now()`). Clients align their local clock offset (`serverOffsetMs`) on every sync so the timer updates smoothly every second without drifting and never resets on page refresh, browser close, or device switch.
- **Persistent even if closed or offline:**
  - Closing the browser or shutting down the laptop never interrupts a running session because `start_time` is persisted in Redis (production) or `.study-space-data.json` (local dev).
  - Clients also store a resilient local cache snapshot (`localStorage`), so if internet drops mid-session, the live clock continues ticking seamlessly and automatically re-syncs when reconnected or when the tab/phone wakes up.
- **Live cross-device updates:**
  - Active foreground tabs sync via lightweight version checks (`GET /api/space?sinceVersion=...`, returning ~55 bytes when unchanged) every 2 seconds during live sessions (4s when idle), pausing automatically when hidden and syncing immediately on tab focus/wake.
  - Same-device tabs sync instantaneously via `BroadcastChannel`.

---

## Project Structure

```text
our-little-study-space/
├── api/
│   ├── _lib/
│   │   ├── spaceEngine.ts                  # Pure atomic timer, stats & reaction state reducer
│   │   └── storage.ts                      # Redis (Lua CAS) + local JSON persistence adapter
│   └── space.ts                            # Vercel Serverless GET / POST endpoint (/api/space)
├── src/
│   ├── components/
│   │   ├── ui/                             # shadcn/ui Radix primitives & toast system
│   │   ├── MilestonesStrip.tsx             # 10h / 50h / 100h / 7-day streak milestones
│   │   ├── ReactionsPanel.tsx              # Partner reactions, custom notes & reaction history
│   │   ├── SessionHistorySection.tsx       # Study history, CSV export, edit/delete actions
│   │   ├── SessionModal.tsx                # Manual session, edit bounds, custom stop time
│   │   ├── SettingsDialog.tsx              # Names, timezone, goal, custom status messages
│   │   ├── StudyClockCard.tsx              # Server-synced live clock & break timer
│   │   ├── StudyProgressChart.tsx          # Interactive Recharts line chart & weekly comparison
│   │   ├── StudyStatsGrid.tsx              # Today, week, daily avg, total, longest, best day
│   │   └── SyncStatusPill.tsx              # Connection health & last sync indicator
│   ├── hooks/
│   │   └── useStudySpace.ts                # Resilient sync hook, cache & retry logic
│   ├── lib/
│   │   ├── csvExport.ts                    # RFC-4180 CSV export
│   │   ├── errors.ts                       # Friendly error extraction
│   │   ├── format.ts                       # Human-readable duration & clock formatting
│   │   ├── reactions.ts                    # Preset reaction metadata
│   │   ├── studyStats.ts                   # Midnight splitting, streaks, averages & charts
│   │   ├── timezone.ts                     # Exact IANA timezone & DST boundary calculations
│   │   ├── utils.ts                        # Tailwind class merge helper
│   │   └── validation.ts                   # Manual/edit session & overlap checks
│   ├── pages/
│   │   ├── PartnerSharedPage.tsx           # Girlfriend's shared room (/shared)
│   │   └── StudentDashboardPage.tsx        # Student's live control desk (/)
│   └── types/
│       └── database.ts                     # Shared TypeScript models & API contracts
├── .env.example
├── vercel.json
└── package.json
```



## 1. Run Locally (Zero Setup)

```bash
npm install
npm run dev
```

- Open `http://localhost:5173/` for the **Student Desk**
- Open `http://localhost:5173/shared` for the **Girlfriend's Shared View**
- To test across your desktop and phone on the same Wi-Fi, run `npm run dev -- --host` and open `http://<your-computer-ip>:5173` and `/shared`.
- All sessions, breaks, settings, reactions, and notes persist in `.study-space-data.json` even if you close the browser or restart the server.

Run unit tests, linter, and production build:

```bash
npm test
npm run lint
npm run build
```

---

## 2. Deploy to Vercel (2-Click Persistent Cloud Sync)

1. Push this directory to a GitHub repository and import it on [vercel.com](https://vercel.com).
   - **Framework Preset:** Vite
   - **Build Command:** `npm run build`
   - **Output Directory:** `dist`
2. Attach free persistent Redis storage inside Vercel:
   - Open your Vercel project -> **Storage** -> **Create Database** -> **Upstash Redis** (or **Redis / KV**) -> **Connect to Project**.
   - Vercel automatically adds `KV_REST_API_URL` & `KV_REST_API_TOKEN` (or `UPSTASH_REDIS_REST_URL` & `UPSTASH_REDIS_REST_TOKEN`) to your environment variables—zero SQL or auth setup required.
3. Deploy (or redeploy after connecting Redis).
4. Share the two URLs:
   - **For you (controls + clock):** `https://your-app.vercel.app/`
   - **For her (live view + reactions):** `https://your-app.vercel.app/shared` (bookmarkable on Android home screen or desktop)
