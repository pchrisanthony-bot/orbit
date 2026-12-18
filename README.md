# ORBIT — Personal Finance & Smart Shopping Assistant (India MVP)

**ORBIT** connects take-home income, essentials, EMIs, commute costs, savings targets, and safety buffers to budget-aware shopping, explainable price timing, and zero-cost quick-commerce tracking.

> **Disclaimer:** Built-in shopping listings (`DemoKart`, `ShopSphere Demo`, `StyleLoop Demo`, `UrbanCart Demo`) and their 180-day price histories are clearly labelled simulated demo data (`DEMO DATA — NOT A LIVE RETAILER OFFER`). Live retailer adapters remain disabled until approved commercial credentials are configured.

## Features

- **Financial Calculation Engine (`src/lib/engine/`):** Computes reliable monthly income, essentials, commute estimator, EMIs, planned savings, safety buffer, and safe-to-spend across 10 flexible lifestyle categories.
- **Dashboard, My Money, Goals & Monthly Review:** Live recalculation, custom category allocations, emergency fund sizing (3/6/12 months), dated goals, and planned-vs-actual variance reviews.
- **Smart Shopping & Price Watch:** Budget-fit checks, multi-retailer demo comparisons, rule-based `BUY_NOW` / `WAIT` / `TRACK_PRICE` / `INSUFFICIENT_DATA` calls, wishlist save-for-it calculator, and target alerts.
- **Zero-Cost Quick Commerce (`/quick-commerce`):**
  - Client-side **Tesseract.js OCR** screenshot capture with full user review/correction before saving privately.
  - Manual price entry with explicit provenance (`User-reported` vs `Historical`), pincode, timestamp, and verification status.
  - **Open Food Facts** (ODbL) & **Open Prices** historical lookups with caching and rate limiting.
  - Outbound **Compare Live Prices** link to `https://www.smartprix.com/grocery` (zero scraping).
  - Historical price charts gated on ≥ 3 observations and target-price + manual-recheck reminders.
- **Deterministic Ask ORBIT Assistant (`src/lib/assistant/`):** Answers affordability and budget questions directly from the financial engine without inventing numbers.

## Getting Started

```bash
npm install
cp .env.example .env.local
npm run dev
```

Open `http://localhost:3000`. Use `/login?demo=1` to explore the seeded sample profile (**Aarav Mehta**, `demo@orbit.money`).

## Scripts

- `npm run dev` — Start Next.js dev server
- `npm run build` — Build production app
- `npm run typecheck` — Run `tsc --noEmit`
- `npm test` — Run Vitest unit & integration suite

## Documentation & Deployment Notes

- See [`docs/INTEGRATIONS.md`](docs/INTEGRATIONS.md) for the zero-cost quick-commerce architecture, retailer adapter contracts, and database migration path.
- See [`docs/ZEPTO_MCP_EXPERIMENT.md`](docs/ZEPTO_MCP_EXPERIMENT.md) for boundaries around the developer-only Zepto MCP experiment.
- **Persistence note:** Local deployments persist to `./data/orbit.db` via SQLite (`better-sqlite3`). On ephemeral serverless platforms such as Vercel without an external Postgres/Turso database, SQLite defaults to `/tmp/orbit.db` (state resets across cold starts).
