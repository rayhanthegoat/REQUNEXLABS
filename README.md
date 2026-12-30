# REQUNEX Trading Simulator

**Powered by REQUNEXLABS** (`requnexlabs.com`)

A full-stack, gamified 3D virtual trading simulator built with React, TypeScript, Vite, Tailwind CSS, Three.js, Recharts, Express.js, PostgreSQL, and Drizzle ORM.

> **Disclaimer:** All market prices, assets, balances, trades, and leaderboard figures in this project are **simulated demo data** for learning and entertainment only. This application does not connect to live financial exchanges or facilitate real-money trading.

---

## Key Features

- **Interactive 3D Market Nexus (`Three.js`):** Procedural PBR centerpiece and 12 orbital market towers reflecting live simulated price changes across Stocks, Crypto, and Forex (with drag-to-orbit camera and software-WebGL fallback).
- **Virtual Trading Engine:** Server-verified buy/sell order execution inside atomic PostgreSQL transactions (`$10,000` starting balance, weighted average entry cost basis, simulated fees, realized/unrealized P&L).
- **Authentication & RBAC:** Email/password registration and login (`scrypt` salted password hashing, HMAC-signed `HttpOnly` session cookies + in-memory Bearer token), Google Sign-In (Firebase Auth), password reset request flow, and clearly labeled one-click **Demo Account**.
- **Gamification System:** Balanced 10-level rank progression (`Beginner Trader` → `Trading Champion`), daily login streak rewards, capped daily trading XP, daily missions, weekly challenges, achievements, reward history, and global leaderboard.
- **Administrator Console:** Role-protected dashboard for managing users, simulated assets and prices, missions, achievements, simulation settings, and sanitized JSON database backup export / settings restore.
- **Optional Sound Effects:** Procedural Web Audio API chimes (disabled by default; user-controlled in the header or Settings).
- **Dual Theme:** Dark obsidian flagship interface plus high-contrast Light mode toggle.

---

## Application Routes (15 Views)

1. `/` — Landing Page (3D Market Nexus hero + simulated markets overview)
2. `/login` — Login Page (Email/Password, Google Sign-In, Demo Account)
3. `/register` — Registration Page
4. `/forgot-password` — Forgot Password Request Page
5. `/dashboard` — User Dashboard
6. `/terminal` — Trading Terminal (charts, order ticket, confirmation modal, open positions)
7. `/markets` — Market Explorer (search, category tabs, watchlist)
8. `/portfolio` — Portfolio Allocation & 3D Market Visualization
9. `/history` — Trading History & CSV Export
10. `/missions` — Daily Login Bonus, Daily/Weekly Missions & Reward History
11. `/achievements` — Achievement Badges & 10-Level Roadmap
12. `/leaderboard` — Global Rankings (demo profiles clearly labeled)
13. `/profile` — User Profile & Avatar Selection
14. `/settings` — Account Settings, Theme, Sound & Source ZIP Download
15. `/admin` — Role-Protected Admin Panel & Backup/Restore
16. `*` — 404 Not Found Page

---

## Tech Stack

- **Frontend:** React 19, TypeScript, Vite, Tailwind CSS v4, Three.js, Recharts, Lucide Icons
- **Backend:** Node.js, TypeScript (`tsx`), Express.js, Zod validation
- **Database:** PostgreSQL + Drizzle ORM (`drizzle-orm`, `drizzle-kit`, `pg`)
- **Note on ORM:** This build uses **Drizzle ORM** for native compatibility with AI Studio Cloud SQL for PostgreSQL (rather than Prisma).

---

## Local Development Setup

1. **Install dependencies:**
   ```bash
   npm install
   ```

2. **Configure environment variables:**
   Copy `.env.example` to `.env` and fill in your PostgreSQL connection details:
   ```bash
   cp .env.example .env
   ```
   Required variables:
   - `SQL_HOST`
   - `SQL_USER`
   - `SQL_PASSWORD`
   - `SQL_DB_NAME`
   - `SQL_ADMIN_USER` / `SQL_ADMIN_PASSWORD` (for Drizzle schema migrations)

   Optional variables:
   - `ADMIN_EMAIL` (grants admin role automatically to this email on Google Sign-In)
   - `ADMIN_PASSCODE` (overrides the inline first-run admin setup claim)
   - `SESSION_SECRET` (random signing key; ephemeral key generated automatically if unset)
   - `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD`, `SMTP_FROM` (for outbound password reset emails)

3. **Push database schema & seed demo data:**
   ```bash
   npm run db:push
   npm run db:seed
   ```

4. **Run pure logic unit tests:**
   ```bash
   npm test
   ```

5. **Start the full-stack dev server:**
   ```bash
   npm run dev
   ```
   Open `http://localhost:3000`.

6. **Build for production:**
   ```bash
   npm run build
   npm start
   ```

---

## Demo Accounts & Admin Setup

- **Demo Trader:** Click **Try Demo** on the Landing Page or **Demo Account · Simulated Funds** on `/login` to enter the seeded `DemoTrader` sandbox with simulated funds and starter positions.
- **Administrator Access:** No production admin password is hardcoded. Navigate to `/admin` after signing in:
  - If `ADMIN_PASSCODE` is set in your environment, enter that passcode.
  - Otherwise, use the inline **first-run admin setup/claim** form to set your own passcode (8+ characters), which is hashed with `scrypt` and stored securely in PostgreSQL.

---

## Free-Tier Hosting Recommendations

- **Database:** Neon, Supabase, or Google Cloud SQL (PostgreSQL). Set discrete `SQL_HOST`, `SQL_USER`, `SQL_PASSWORD`, and `SQL_DB_NAME` variables.
- **Web App (Full-Stack Node.js):** Render (Free Web Service), Railway, Fly.io, or Google Cloud Run.
  - Build command: `npm install && npm run build`
  - Start command: `npm start`
  - Note: For external deployment, configure your own Firebase Web config (`firebase-applet-config.json`) if enabling Google Sign-In.

---

## Testing Notes

- Pure trading math, weighted average entry, fees, realized P&L, level progression, daily XP caps, streaks, and bounded price simulation are tested via `node:test` (`npm test`).
- Outbound SMTP password-reset email delivery is logged safely in the database in demo mode and requires SMTP credentials in production to send actual emails.
- Database backup export downloads a sanitized JSON snapshot (excluding password hashes and secrets). Settings snapshots can be restored safely through the admin panel.

---

© REQUNEXLABS · `requnexlabs.com`
