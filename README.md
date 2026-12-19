# CreditPath

**Turn credit health insights into financially achievable repayment decisions.**

CreditPath is a local-first full-stack web application for tracking credit card utilization, planning budget-constrained repayments across multiple cards, simulating borrowing goals, and monitoring financial progress alongside manually recorded credit scores.

---

## Problem Statement

Most credit monitoring tools tell users *where* they stand—showing a score, overall utilization, and generic advice such as "keep utilization under 30%." When someone carries balances across multiple credit cards with different limits, APRs, due dates, and a fixed monthly repayment budget, translating that advice into an exact rupee allocation is difficult. Paying cards evenly or ignoring interest-rate and utilization trade-offs wastes limited cash flow without clearly showing the outcome.

## Solution

CreditPath bridges the gap between passive credit monitoring and concrete execution:

1. Enter an available monthly repayment budget.
2. Cover mandatory overdue and minimum payment obligations first without double-counting.
3. Compare three deterministic repayment allocation strategies side by side against the same budget.
4. Inspect card-level explanations, projected utilization, and simplified monthly interest savings.
5. Save a chosen plan and track confirmed external repayments atomically while keeping observed credit scores strictly separate from financial projections.

---

## Key Features

1. **Credit Health Overview (`/`)**
   Displays a 300–900 semicircular gauge for the latest recorded credit score (with same-bureau delta when prior history exists), overall utilization with a target reference marker, outstanding balance, available credit, total minimum dues, upcoming payment obligations, card summaries, backend-generated insights, borrowing goal preview, and a dynamic recommended next action.

2. **Credit Card Portfolio Management (`/cards`)**
   Add, edit, and archive credit card profiles tracking card name, credit limit, outstanding balance (over-limit balances allowed), minimum amount due, overdue amount, annual interest rate (APR), and payment due date. Archival is blocked when a card holds a nonzero balance or pending repayment actions, preserving historical records. Sensitive identifiers (card numbers, CVVs, PAN, credentials) are rejected.

3. **Intelligent Repayment Planner (`/planner`)**
   Provides an interactive budget slider, exact rupee input, and quick shortcuts with debounced live simulation (`POST /api/plans/simulate`). Uses `AbortController` and monotonic request sequencing to prevent stale responses from overwriting newer calculations. Compares all three repayment strategies side by side, breaks down required vs. discretionary allocations, and surfaces explicit shortfall guidance when the budget cannot cover mandatory obligations.

4. **Repayment Action Plan (`/action-plan`)**
   Saves a selected strategy after server-side recomputation (`POST /api/plans`)—never trusting client-submitted allocations. Tracks individual positive-value repayment actions with expandable backend explanations, enforces explicit confirmation before marking external payments complete (`Mark as paid`), prevents duplicate or stale completions, and preserves completed history if an active plan is replaced.

5. **Borrowing Goals and Loan Impact Simulator (`/goals`)**
   Define a borrowing goal (loan type, target amount, target date, target utilization, and tenure) to view required balance reduction, simplified estimated timeline, and target-date feasibility. Includes an interactive hypothetical loan EMI comparison simulator (`POST /api/goals/loan-simulation`) supporting zero-interest loans and displaying principal vs. total interest on a single shared scale.

6. **Financial Progress Tracking (`/progress`)**
   Plots persisted `credit_health_history` snapshots using a responsive SVG chart with an Utilization (%) / Outstanding (INR) toggle on an explicitly labeled sequential event axis. Lists chronologically recorded external repayments, derives milestones solely from persisted state, and summarizes the latest recorded credit score separately from projected improvements.

7. **Credit Score Monitoring and Education (`/credit-score`)**
   Manually record score observations (300–900) per supported bureau (`CIBIL`, `Experian`, `Equifax`, `CRIF High Mark`) with non-future calendar dates and duplicate `(bureau, recordedDate)` prevention. Never averages or compares scores across bureaus. Plots full-scale 300–900 historical observations, separates observable credit card metrics from unavailable bureau report factors, and includes a 9-topic accessible credit education accordion.

---

## Intelligent Repayment Optimization

All repayment calculations run in `server/src/services/repaymentEngine.js` as a pure, deterministic, zero-I/O module with no dependency on Express, SQLite, or the system clock (past-due checks accept an explicit `evaluationDate`).

### Required-Payment Policy & Insufficient Budgets

CreditPath enforces the convention that `overdueAmount` is strictly a **subset** of `minimumDue` (`0 <= overdueAmount <= minimumDue <= outstandingBalance`) so overdue amounts are never double-counted. Before discretionary optimization runs, every strategy applies the same two-stage policy:

1. **Stage A (Overdue obligations):** Allocated first, ordered by earliest due date with deterministic card ID tie-breaking.
2. **Stage B (Remaining minimum obligations):** Allocates `minimumDue - overdueAmount` using the same ordering.

If the available budget cannot cover all required obligations, discretionary optimization is skipped (`discretionaryBudget = 0`), the exact shortfall and uncovered card-level obligations are reported, and the user is advised to contact relevant lenders. Partial payments are never represented as preventing fees or negative bureau reporting.

### Repayment Strategies

| Strategy | Goal | Algorithm |
|---|---|---|
| **Credit Health First** (`credit_health_first`) | Lower the highest individual card utilization | Exact `BigInt` water-filling algorithm. Sorts eligible cards by descending exact rational utilization (`balance / limit`), determines the prefix sharing a common water level `W`, assigns `floor(b_i - l_i * W)` in `BigInt`, and distributes `< k` residual paise one by one to the card with the highest exact projected utilization. Runs in `O(N log N + N^2)` without per-paise loops. |
| **Interest Savings First** (`interest_savings_first`) | Maximize simplified monthly interest savings | Debt avalanche: orders cards by descending APR, then descending exact utilization, earliest due date, and stable card ID, allocating greedily up to each card's remaining balance (`O(N log N)`). |
| **Balanced** (`balanced`) | Balance peak utilization reduction and interest savings | Two-stage 50:50 discretionary split. Runs Credit Health First on `ceil(D / 2)` (receiving the extra 1 paisa for odd-paise budgets), updates intermediate balances, then runs Interest Savings First on `floor(D / 2)` plus any unused Stage 1 funds without rerunning required obligations. |

### Key Financial Invariants

- Total allocation never exceeds the available budget or total outstanding balance.
- No card receives more than its remaining outstanding balance; projected balances are never negative.
- Identical inputs produce identical deterministic outputs without mutating input objects.
- Monthly interest savings (`repayment * APR / 1200`) are summed unrounded, rounded once to integer paise, and reconciled per card via largest-remainder assignment so per-card estimates equal the aggregate total.
- When the full budget is allocated, projected overall utilization is identical across all three strategies—what changes is card-level distribution, peak individual utilization, and estimated interest savings.

---

## Engineering Highlights

- **Deterministic optimization engine:** Pure ESM service using exact `BigInt` rational arithmetic for utilization comparisons and water-filling calculations, eliminating IEEE-754 floating-point drift.
- **Integer-based monetary precision:** All monetary values are stored, computed, and exchanged over REST as safe integer **paise** (`1 INR = 100 paise`). Frontend currency input parsing uses string-based `BigInt` conversion rather than floating-point multiplication.
- **Transactional financial updates:** Card mutations, plan creation/replacement, demo resets, and repayment completions execute inside atomic SQLite transactions. Completing an action updates card balance, overdue/minimum obligations, action status, plan state, and credit health history together.
- **Concurrent duplicate repayment prevention:** Guarded SQL updates (`UPDATE repayment_actions SET status = 'completed', ... WHERE id = ? AND status = 'pending'`) ensure simultaneous completion requests yield `[200, 409]` and deduct a card balance exactly once.
- **Portfolio fingerprinting & stale-plan detection:** Deterministic SHA-256 hashes (via Node's `node:crypto`) over financially relevant card fields detect portfolio drift before saving (`409 STALE_PORTFOLIO`) and invalidate pending actions when cards change externally (`409 ACTION_STALE`). Completing an action inside the active plan refreshes the plan's version atomically so sibling actions stay valid.
- **Persistent financial snapshots:** Every card mutation and confirmed repayment appends a `credit_health_history` snapshot, allowing honest tracking of recorded balance changes separate from simulations.
- **Strict REST API validation:** Structured JSON errors (`{ error: { code, message, details } }`) with appropriate HTTP status codes (`400`, `404`, `409`, `500`), malformed JSON handling, and explicit rejection of sensitive card fields.
- **Relational database design:** Seven normalized SQLite tables (`users`, `credit_cards`, `repayment_plans`, `repayment_actions`, `credit_score_history`, `financial_goals`, `credit_health_history`) with `PRAGMA foreign_keys = ON`, WAL journaling for file DBs, `CHECK` constraints, and `ON DELETE RESTRICT` on historical repayment actions.
- **Responsive offline-ready frontend:** Built with a custom CSS token design system, tabular numerals, accessible dialogs/tabs/radiogroups, system font stack (zero CDN dependencies), and lightweight zero-dependency SVG charts.
- **Strict separation of data types:** Recorded financial balances, user-confirmed repayments, simulated projections, and manually observed bureau scores never overwrite or contaminate one another.

---

## System Architecture

CreditPath is structured as a three-tier modular monolith with zero external infrastructure dependencies:

```mermaid
flowchart LR
  subgraph Client["Presentation Tier (client/)"]
    UI["React 18 + Vite 6 + Tailwind CSS"]
    Ctx["AppContext & Centralized API Client"]
    UI --> Ctx
  end

  subgraph Server["Application Tier (server/)"]
    Routes["Express 4 REST Routes (19 endpoints)"]
    Controllers["Controllers & Error Middleware"]
    Services["Domain Services\n(cards, plans, goals, scores, progress, dashboard)"]
    Engine["Pure Calculation Modules\n(repaymentEngine, financialCalculations,\nloanCalculator, portfolioVersion)"]
    Routes --> Controllers --> Services --> Engine
  end

  subgraph Data["Data Tier"]
    DB["SQLite (better-sqlite3)\n7 tables, FK constraints, WAL mode"]
  end

  Ctx -- "HTTP /api/* (JSON, integer paise)" --> Routes
  Services -- "Parameterized SQL & Transactions" --> DB
```

In development, Vite (`http://127.0.0.1:5173`) proxies `/api` requests to Express (`http://127.0.0.1:5000`). In production, Express serves both the REST API and the compiled frontend bundle (`client/dist`) from `http://127.0.0.1:5000`, returning JSON `404` for unknown `/api/*` routes.

---

## Technology Stack

**Frontend (`client/`)**
- React 18, React Router DOM 6, Vite 6
- Tailwind CSS 3, PostCSS, Autoprefixer
- Lucide React, `clsx`, `tailwind-merge`
- Custom responsive SVG visualizations *(Recharts 2 is installed in workspace dependencies; history and score charts use lightweight zero-dependency SVGs)*

**Backend (`server/`)**
- Node.js (`>= 20.0.0`), Express 4, ESM (`"type": "module"`)
- `better-sqlite3` (embedded SQLite), `dotenv`
- Node built-in `crypto` (SHA-256 portfolio versioning)

**Testing & Tooling**
- Vitest 3, Supertest 7
- npm workspaces, `concurrently`

---

## Project Structure

```text
CreditPath/
  client/
    src/
      components/      # UI primitives, layout shell, and feature modules
      context/         # Shared dashboard refresh, toast, and demo reset state
      pages/           # 7 routed application pages
      services/        # Centralized fetch API client
      styles/          # CSS design tokens
      utils/           # Formatting, BigInt input parsing, validation & helpers
    tests/             # Frontend unit tests (27 tests)
  server/
    src/
      controllers/     # HTTP handlers
      database/        # SQLite connection, migrations, schema.sql, seed/reset CLI
      middleware/      # Centralized error handling
      routes/          # Express route definitions
      services/        # Domain services, repayment engine & EMI calculator
      utils/           # Date, error, financial & versioning utilities
    tests/             # Backend integration, engine & property tests (41 tests)
  .env.example         # Local environment defaults
  package.json         # Root workspace scripts
  package-lock.json
```

---

## Getting Started

### Prerequisites

- **Node.js** `>= 20.0.0` (verified with `v20.16.0`)
- **npm** `>= 10.0.0` (verified with `10.8.1`)
- **Git**

### 1. Clone the repository

```bash
git clone https://github.com/Chiragralhan/CreditPath.git
cd CreditPath
```

### 2. Install dependencies

```bash
npm install
```

### 3. Configure environment (optional)

Copy `.env.example` to `.env` if you want to customize host, port, SQLite path, or automatic seeding:

- `HOST` — defaults to `127.0.0.1`
- `PORT` — defaults to `5000`
- `DATABASE_PATH` — defaults to `server/data/creditpath.db`
- `AUTO_SEED_DEMO` — defaults to `true` (idempotently seeds the demo profile only if missing)

### 4. Initialize or reset the database

```bash
# Idempotently seed the synthetic baseline dataset (safe; preserves local edits)
npm run db:seed

# Restore the clean synthetic baseline dataset (destructive to local changes)
npm run db:reset
```

### 5. Run in development mode

Starts both Express (`http://127.0.0.1:5000`) and Vite (`http://127.0.0.1:5173`) with `/api` proxied to the backend:

```bash
npm run dev
```

### 6. Build and run the production build locally

Compiles the frontend to `client/dist` and serves both the SPA and API from `http://127.0.0.1:5000`:

```bash
npm run build
npm start
```

Once dependencies are installed and built, CreditPath runs entirely offline.

### 7. Run automated tests

All tests run against isolated in-memory or temporary SQLite databases and never modify `server/data/creditpath.db`:

```bash
# Backend integration, concurrency, financial utilities & repayment engine (41 tests)
npm test

# Frontend utilities, validation, chronology & state helpers (27 tests)
node node_modules/vitest/vitest.mjs run --root client
```

---

## REST API Overview

All monetary payloads use integer **paise** (`camelCase` JSON), and dates use ISO `YYYY-MM-DD`.

| Domain | Endpoints |
|---|---|
| Health & Dashboard | `GET /api/health`, `GET /api/dashboard` |
| Credit Cards | `GET /api/cards`, `POST /api/cards`, `PUT /api/cards/:id`, `DELETE /api/cards/:id` |
| Repayment Plans | `POST /api/plans/simulate`, `POST /api/plans`, `GET /api/plans`, `GET /api/plans/:id` |
| Action Execution | `PATCH /api/actions/:id/complete` |
| Credit Scores | `GET /api/scores`, `POST /api/scores` |
| Borrowing Goals & EMI | `GET /api/goals`, `POST /api/goals`, `PUT /api/goals/:id`, `POST /api/goals/loan-simulation` |
| Progress & Demo Reset | `GET /api/progress`, `POST /api/demo/reset` *(requires `{ "confirm": true }`)* |

---

## Testing and Reliability

Automated verification runs via Vitest and Supertest:

- **41 backend automated tests** across four suites:
  - `server/tests/foundation.test.js` (9): schema initialization, foreign key enforcement, health/dashboard baseline, idempotent seeding, SPA fallback.
  - `server/tests/api.test.js` (11): legacy schema migration, card CRUD and archival guards, read-only simulations, plan conflict/replacement, transactional completion, concurrent duplicate completion (`Promise.all` → `[200, 409]`, single deduction), database restart persistence, score validation, goals/EMI, progress, and demo reset.
  - `server/tests/financialCalculations.test.js` (7): utilization, exact `BigInt` rational comparison, ISO date validation, and largest-remainder interest reconciliation.
  - `server/tests/repaymentEngine.test.js` (14): reference scenarios, edge-case validation, tie-breaking, large-amount performance, odd-paise splits, input immutability, plus the verification suites below.
- **27 frontend automated tests** across four suites:
  - `client/tests/frontendUtils.test.js` (9): currency/date formatting, string-based `BigInt` rupee-to-paise parsing, card validation, and API error handling.
  - `client/tests/plannerUtils.test.js` (7): budget validation, adaptive slider sizing, stale-response guards, and save eligibility.
  - `client/tests/goalsProgressUtils.test.js` (6): goal/loan validation, feasibility states, chronological snapshot deltas, and milestones.
  - `client/tests/creditScoreUtils.test.js` (5): score validation, same-bureau delta computation, freshness messaging, and observable vs. unavailable factors.
- **68 total automated tests passing**, plus **660 Mulberry32-seeded randomized financial invariant checks** and **40 exhaustive brute-force minimax optimality checks** executed inside `repaymentEngine.test.js`.

End-to-end API and SPA routing checks were executed against an isolated temporary database and the compiled production bundle (`client/dist`). Automated headless browser screenshot testing was not available in the build environment; final cross-viewport visual QA in a live browser remains a manual step.

---

## Current Scope and Limitations

- **Local-first prototype:** Designed for single-user local execution bound to `127.0.0.1` without authentication, user accounts, or multi-tenant isolation. It is not hardened for public internet deployment.
- **Synthetic demonstration data:** Ships with a seeded synthetic profile (`isDemoData: true` on seeded score observations). The sidebar **Demo Reset** control (and `npm run db:reset`) restore the baseline dataset.
- **No external integrations:** CreditPath does not connect to credit bureaus, banks, or payment rails. It records payments executed externally and scores entered manually, and does not verify user-reported data.
- **No score predictions or guarantees:** Repayment strategies are transparent planning heuristics, not proprietary bureau scoring algorithms. A 30% utilization target is a general planning guideline rather than a guaranteed scoring threshold.
- **Simplified financial estimates:** Monthly interest savings assume repaid balances would otherwise accrue interest at the stated APR; goal timelines assume constant budgets with no new spending, interest, or fees. Hypothetical loan EMI comparisons do not represent lending offers, approvals, or rate reductions.
- **Known dependency advisories:** `npm audit --json --omit=dev` reports 2 production advisories (`react-router` high, `react-router-dom` moderate) originating from `react-router-dom@6.30.6` (related to SSR `deserializeErrors` hydration, open redirects, and `matchPath` ReDoS). CreditPath does not use SSR hydration; resolving these requires a breaking major upgrade to `react-router-dom@7.x`, which has not been applied. Full workspace `npm audit` (including dev dependencies) hits an npm `10.8.1` bulk-endpoint issue on the local workspace package.
- **Privacy design:** Do not enter real credit card numbers, CVVs, PAN, Aadhaar, OTPs, or banking credentials.
