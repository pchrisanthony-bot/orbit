# ORBIT — Integrations & Zero-Cost Quick Commerce Architecture

## 1. Zero-Cost Quick Commerce Data Strategy (₹0–₹500 Budget)

ORBIT's Quick Commerce tracker (`/quick-commerce`) is built on **free, open-source, and user-controlled sources** with zero paid API subscriptions, zero paid proxies, and zero unauthorized scraping:

| Capability | Implementation | Cost | Data Classification |
|---|---|---|---|
| **External Live Comparison** | Outbound link (`Compare Live Prices`) to `https://www.smartprix.com/grocery` | ₹0 | External destination (never scraped) |
| **Product Metadata** | Open Food Facts API v2 (`world.openfoodfacts.org/api/v2`) with custom `User-Agent`, 10-min cache, and per-user rate limiting | ₹0 | Open Data (ODbL attribution) |
| **Supplementary History** | Open Prices API (`prices.openfoodfacts.org/api/v1/prices`) | ₹0 | `Historical` · `Community open data` |
| **Screenshot OCR** | Client-side `tesseract.js` in the browser; candidate fields (`productName`, `retailer`, `listedPrice`, `mrp`, `quantity`, `discountText`, `pincode`) reviewed & corrected by user before saving | ₹0 | `User-reported` · Private by default |
| **Manual Price Entry** | User-submitted platform, variant, pincode, price, MRP, and timestamp | ₹0 | `User-reported` · Private by default |
| **Target Alerts & Reminders** | Evaluated on newly saved eligible observations + scheduled manual recheck reminders | ₹0 | Honest manual/event-driven alerts |

### Strict Separation of Simulated vs. Real Data

- ORBIT's **Demo Shopping** (`/shopping`, `/watch`) uses `products`, `retailer_listings`, and `price_history` tables seeded with fictional products and deterministic simulated histories (`DEMO DATA — NOT A LIVE RETAILER OFFER`).
- ORBIT's **Quick Commerce** (`/quick-commerce`) uses separate user-scoped tables (`qc_items`, `qc_observations`, `qc_alerts`). Demo simulated prices are **never** inserted into Quick Commerce tables, and Open Food Facts / Open Prices records are **never** labelled as live quick-commerce prices.

---

## 2. Live Retailer Adapters (`src/lib/providers/`)

Authorized retail integrations implement `ShoppingProvider` in `src/lib/providers/types.ts`:

- `searchProducts()`
- `getProductDetails()`
- `getProductPrice()`
- `getAvailableOffers()`
- `getProductAvailability()`
- `getPriceHistory()`
- `subscribeToPriceTracking()`
- `getCategoryTrends()`

Currently, `AmazonAdapter`, `FlipkartAdapter`, `MyntraAdapter`, and `AjioAdapter` in `src/lib/providers/adapters.ts` extend `UnavailableRetailerProvider` and intentionally fail closed (`ProviderNotConfiguredError`) until approved commercial credentials (`AMAZON_API_KEY`, `AMAZON_API_SECRET`, `FLIPKART_API_KEY`, `AFFILIATE_PROVIDER_API_KEY`) are configured.

---

## 3. Zepto MCP Experiment

See [ZEPTO_MCP_EXPERIMENT.md](./ZEPTO_MCP_EXPERIMENT.md) for the technical assessment of `https://github.com/zeptonow/mcp`. It remains disabled in ORBIT's multi-user application and must not be used for real orders/payments or shared backend scraping.

---

## 4. Database & Deployment

- **Local MVP:** Zero-config SQLite via `better-sqlite3` (`DATABASE_PATH=./data/orbit.db`, migrations in `src/lib/db/schema.ts`).
- **Managed Postgres / Supabase:** Set `DATABASE_URL`, `SUPABASE_URL`, `SUPABASE_ANON_KEY`, and `SUPABASE_SERVICE_ROLE_KEY` (never exposed to browser code) when migrating from the single-node SQLite adapter (`src/lib/db/client.ts`) to Postgres with user-scoped Row-Level Security.
