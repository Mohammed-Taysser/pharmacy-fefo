# pharmacy-fefo — Discovery & Requirements

> **⛔ No implementation begins until every question below is answered and confirmed.**
> Answer inline next to each `▸ Answer:` (you can also just reply in chat and I'll fill these in).
> Items marked **(asked in chat)** are the 4 foundational picks surfaced as buttons.

---

## 0. Project snapshot

| Field                | Value                                                                                                     |
| -------------------- | --------------------------------------------------------------------------------------------------------- |
| Working name         | `pharmacy-fefo` (rename? ▸ Answer: \_\_\_\_ )                                                             |
| One-line goal        | Stock & dispensing system with FEFO + expiry control                                                      |
| The non-trivial core | Batch/lot tracking · FEFO dispensing · near-expiry/low-stock alerts · reorder · drug-interaction warnings |
| Region / currency    | ▸ Answer: \_\_\_\_ (assume Egypt / EGP?)                                                                  |
| Language(s)          | ✅ English only, **i18n-ready** (Arabic can be added later)                                               |

---

## 1. Foundational decisions **(asked in chat)**

| #   | Decision      | Options                                                                        | ▸ Answer                           |
| --- | ------------- | ------------------------------------------------------------------------------ | ---------------------------------- |
| 1   | Backend stack | NestJS+Prisma / Express5+Prisma / Fastify+Prisma                               | ✅ **NestJS + Prisma**             |
| 2   | v1 scope      | Core (stock+FEFO+alerts) / +Sales-POS / +Purchasing / Full(+Rx & interactions) | ✅ **Core: stock + FEFO + alerts** |
| 3   | Frontend      | API-only / Minimal React admin / Full-stack React                              | ✅ **API-first, no UI yet**        |
| 4   | Tenancy       | Single pharmacy / Multi-branch / Multi-tenant SaaS                             | ✅ **Multi-tenant SaaS**           |

> **Implication of Core + Multi-tenant SaaS:** lean feature set, but **tenant isolation is a
> cross-cutting concern** baked into every entity, query, and the auth layer from day one.
> Sales/POS, purchasing, prescriptions, and drug-interactions are **deferred to later phases**.
>
> **Repo shape:** **monorepo** (pnpm workspaces) — `backend/` (NestJS API, v1 focus) +
> `frontend/` (React UI, later phase) + `packages/shared`. "API-first" means the API is built
> first; the UI lives in the **same repo** from day one.

---

## 2. Tech stack details

- **2.1 Database** — PostgreSQL + Prisma (matches your other apps)? ▸ Answer: \_\_\_\_
- **2.2 Cache / queues** — Redis + BullMQ for alerts & background jobs? ▸ Answer: \_\_\_\_
- **2.3 Auth** — email+password, JWT access + refresh (like foody/trust-node)? ▸ Answer: \_\_\_\_
- **2.4 Validation** — ✅ **class-validator + class-transformer** (NestJS-idiomatic DTOs).
- **2.5 API style** — REST + OpenAPI? (or GraphQL?) ▸ Answer: \_\_\_\_
- **2.6 Testing** — ✅ **Jest + Supertest**; unit-test FEFO/expiry/settings logic, e2e the key
  API flows. Pragmatic coverage (not 100%); integration tests on a disposable test DB.
- **2.7 Real-time** — ✅ **No websockets/SSE in v1**; in-app notifications are stored and fetched
  via API (polling). (Per §10.1.)
- **2.8 Monorepo & tooling** — ✅ **Monorepo (pnpm workspaces)**: `backend/` (NestJS) + `frontend/`
  (React, later) + `packages/shared`. Tooling: **ESLint (flat) + Prettier + Husky + lint-staged +
  commitlint** (Conventional Commits); `eslint-plugin-boundaries` enforces layer boundaries.
- **2.9 Git workflow** — ✅ **Every change is a commit** (Conventional Commits). History starts on
  `main` (repo init); feature work can branch later.

---

## 3. Domain & business rules _(the meat — keeps it non-trivial)_

- **3.1 Product/catalog model** — what identifies a product (name, generic name, brand,
  form e.g. tablet/syrup, strength, barcode, ATC code)? Need generic↔brand mapping? ▸ Answer: \_\_\_\_
- **3.2 Units of measure** — ✅ **Pack + loose units with pack→unit conversion** (e.g. box =
  10 strips × 10 tablets). Dispense whole packs **or** loose units; partial-pack dispensing allowed.
- **3.3 Batch/lot attributes** — confirm: batch no, expiry date, qty on hand, cost price,
  sale price, supplier, received date. Anything else? ▸ Answer: \_\_\_\_
- **3.4 FEFO rule** — ✅ **Strict FEFO + hard-block expired**: always dispense the
  earliest-expiry batch; expired batches cannot be dispensed. No manual override in v1.
- **3.5 Expiry handling** — ✅ near-expiry thresholds are a **configurable per-tenant
  setting** (not hardcoded) — see §3.12. Auto-quarantine on expiry: default **on** (expired
  excluded from dispensable stock). Write-off owner: default **Manager**. (Confirm defaults: ▸ \_\_\_\_)
- **3.6 Reorder** — per-product reorder point / min & max stock? Auto-suggest purchase
  orders? (depends on scope incl. purchasing) ▸ Answer: \_\_\_\_
- **3.7 Stock movements (v1)** — ✅ **Receive (goods-in), Dispense (stock-out), Write-off
  (expired/damaged).** Excluded from v1: count-adjust, customer/supplier returns, transfers.
- **3.8 Drug interactions** _(⏸ DEFERRED — post-v1)_ — source of truth: curated static ruleset you
  maintain (pairwise) vs external dataset/API? Severity levels? Block vs warn? ▸ Answer: \_\_\_\_
- **3.9 Prescriptions** _(⏸ DEFERRED — post-v1)_ — capture prescriber, Rx items, validity, refills?
  Controlled-substance register / special audit? ▸ Answer: \_\_\_\_
- **3.10 Pricing & tax** _(⏸ DEFERRED — post-v1)_ — price per unit/pack, discounts, VAT %,
  currency. ▸ Answer: \_\_\_\_
- **3.11 Audit trail** — ✅ **Full audit log**: who/when/what + before→after for every stock-affecting action & setting change.
- **3.12 Tenant settings (configurable)** — ✅ per your call, settings are **user-configurable
  per tenant**, not hardcoded. Implement a typed settings store with sensible defaults, designed
  to grow. Initial settings:
  - Near-expiry alert thresholds — default **90 / 60 / 30 days** (confirm: ▸ \_\_\_\_)
  - Low-stock reorder point — **per product** (default value: ▸ \_\_\_\_)
  - Daily-digest send time + timezone — default **08:00**, tz ▸ \_\_\_\_
  - Auto-quarantine expired stock — default **on**
  - _(more settings to come — keep the store extensible)_

---

## 4. Users, roles & permissions

- **4.1 Roles** — ✅ **Admin (tenant owner), Pharmacy Manager, Pharmacist.** No cashier/clerk in v1 (goods-receipt handled by Manager/Pharmacist).
- **4.2 Permissions** — what can each role do (e.g. only pharmacist dispenses; only
  manager writes-off / adjusts stock; only admin manages users)? ▸ Answer: \_\_\_\_
- **4.3 Onboarding** — ✅ **Self-service tenant signup**: a pharmacy registers itself, first
  user becomes tenant **Admin**; further users are **Admin-invited** (no public user self-signup).

---

## 5. Non-functional / SLA

- **5.1 Scale (for sizing/indexing)** — approx # products, # batches, dispenses/day? ▸ Answer: \_\_\_\_
- **5.2 Alert SLA** — ✅ **Daily digest** at a per-tenant scheduled time (default 08:00
  tenant-local) via **email + in-app**. Send-time & timezone are tenant settings (§3.12).
- **5.3 Availability & latency targets** — real targets (e.g. 99.5%, API p95 < 300ms) or
  portfolio best-effort? ▸ Answer: \_\_\_\_
- **5.4 Audit-log & data retention** — how long to keep movement/audit history? ▸ Answer: \_\_\_\_
- **5.5 Backups / durability** — any expectation, or out of scope for v1? ▸ Answer: \_\_\_\_

---

## 6. Documentation deliverables

Confirm which docs to produce (you asked for: manual usage, user guides, dev docs w/ SLA & business needs). Tick to keep:

- [ ] `README.md` — overview & quickstart
- [ ] `ARCHITECTURE.md` — layers, components, data flow
- [ ] `DOMAIN_MODEL.md` — entities, aggregates, value objects, ERD
- [ ] `BUSINESS_RULES.md` — FEFO, expiry, reorder, interactions (the business needs)
- [ ] `SLA.md` — service levels & non-functional targets
- [ ] `API.md` + `OPENAPI.yaml` — API reference
- [ ] `DEV_GUIDE.md` — **developer docs**: setup, env, run, test, contribute
- [ ] `MANUAL.md` — **operations runbook / manual usage**: jobs, alerts, admin tasks
- [ ] `USER_GUIDE.md` — **end-user guide per role** (pharmacist / cashier / manager)
- [ ] `ADR/` — architecture decision records
- [ ] `CHANGELOG.md`

▸ Anything to add/remove: \_\_\_\_

---

## 7. Ops, deployment & repo

- **7.1 Local dev** — ✅ **Docker Compose** (Postgres + Redis).
- **7.2 Deployment** — ✅ **GitHub Actions CI** (lint/test/build). No cloud deploy in v1 (local-only).
- **7.3 Git** — init a new repo here? license? ▸ Answer: \_\_\_\_

---

## 8. Out of scope (proposed — to keep it "not too big")

Proposed **excluded** from v1; confirm or pull any back in:
e-prescription/insurance integrations · accounting/GL · multi-currency ·
hardware POS/printer drivers · native mobile app · loyalty programs.

▸ Adjust: \_\_\_\_

---

## 9. Decision log

_(filled as answers come in — single source of truth before build)_

| Date       | Question             | Decision                                                                                        |
| ---------- | -------------------- | ----------------------------------------------------------------------------------------------- |
| 2026-06-05 | Project selected     | B1 Pharmacy stock & dispensing (FEFO + expiry)                                                  |
| 2026-06-05 | Backend stack        | NestJS + Prisma                                                                                 |
| 2026-06-05 | v1 scope             | Core: stock + FEFO + expiry/low-stock alerts                                                    |
| 2026-06-05 | Frontend             | API-first, no UI yet (UI is a later phase)                                                      |
| 2026-06-05 | Tenancy              | Multi-tenant SaaS (tenant isolation cross-cutting)                                              |
| 2026-06-05 | FEFO policy          | Strict + hard-block expired (no override in v1)                                                 |
| 2026-06-05 | Expiry thresholds    | Configurable per-tenant setting (default 90/60/30)                                              |
| 2026-06-05 | Alert delivery       | Daily digest (default 08:00 local) — email + in-app                                             |
| 2026-06-05 | Roles                | Admin, Pharmacy Manager, Pharmacist                                                             |
| 2026-06-05 | Settings             | Typed per-tenant settings store (extensible)                                                    |
| 2026-06-05 | Tenant onboarding    | Self-service signup; first user = Admin; users invited                                          |
| 2026-06-05 | Validation           | class-validator + class-transformer                                                             |
| 2026-06-05 | Stock movements (v1) | Receive, Dispense, Write-off                                                                    |
| 2026-06-05 | Audit                | Full audit log (who/when/what + before→after)                                                   |
| 2026-06-05 | Unit model           | Pack + loose units, partial-pack dispensing                                                     |
| 2026-06-05 | Testing              | Jest + Supertest (domain unit + e2e)                                                            |
| 2026-06-05 | Ops                  | Docker Compose (local) + GitHub Actions CI                                                      |
| 2026-06-05 | Localization         | English only, i18n-ready                                                                        |
| 2026-06-05 | §10 defaults         | ✅ CONFIRMED ("go") — name=`pharmacy-fefo`, scale=proposed, SLA=best-effort/documented          |
| 2026-06-05 | Discovery            | ✅ COMPLETE — documentation phase started                                                       |
| 2026-06-05 | Repo shape           | Monorepo (pnpm workspaces): backend + frontend + packages/shared                                |
| 2026-06-05 | Tooling              | ESLint(flat)+Prettier+Husky+lint-staged+commitlint; eslint-plugin-boundaries                    |
| 2026-06-05 | Git workflow         | Conventional Commits, one commit per change; CLAUDE.md + CHANGELOG.md added                     |
| 2026-06-05 | JWT revocation       | Keep RefreshToken table (per-session revoke + rotation); token versioning considered & declined |

---

## 10. Proposed defaults for remaining items — please confirm

These supersede the `▸ Answer: ____` placeholders above. Reply **"go"** to accept all, or
call out any to change. Only three really need your input: **project name**, a rough **scale guess**, and **any SLA numbers you care about**.

### 10.1 Tech (confirm)

- DB **PostgreSQL + Prisma**; cache/queue **Redis + BullMQ** (powers the daily-digest scheduler + email queue).
- API **REST + OpenAPI** via `@nestjs/swagger`. Auth **JWT access + refresh**, password hashing via `argon2`.
- In-app notifications = stored **Notification** records via API (`GET /notifications`, mark-read); email via queue. **No websockets in v1.**

### 10.2 Product / catalog model (strawman — confirm fields)

- **Product**: name, genericName, brand, form (tablet/syrup/…), strength, barcode, atcCode?, unitsPerPack, reorderPoint, isActive.
- **Batch/Lot** (per product): batchNumber, expiryDate, quantityUnits (on hand), costPrice, supplierName, receivedAt.
- **StockMovement** (immutable ledger): type (RECEIVE|DISPENSE|WRITE_OFF), productId, batchId, quantityUnits, reason, actorUserId, createdAt.
- Plus: **Tenant, User(role), Invite, TenantSettings, Notification, AuditLog.**

### 10.3 Reorder (purchasing deferred)

- Per-product **reorderPoint**; on-hand ≤ reorderPoint → **low-stock alert** in the daily digest. No PO generation in v1.

### 10.4 Non-functional / SLA (proposed; portfolio best-effort, documented in SLA.md)

- Scale guess (confirm ▸ \_\_\_\_): ~2–5k products, ~20k batches, ~500 dispenses/day per tenant.
- Availability best-effort; API p95 < 300ms reads. Digest delivered within the tenant's scheduled hour.
- Audit-log retention **2 years** (confirm). Backups out of scope for v1 (noted as a gap).

### 10.5 Documentation set to produce (all, per your request)

README · ARCHITECTURE · DOMAIN_MODEL(+ERD) · BUSINESS_RULES · SLA · API/OPENAPI · DEV_GUIDE · MANUAL (ops runbook) · USER_GUIDE (per role).

### 10.6 Repo & misc

- **git init** in `pharmacy-fefo/`, license **MIT**.
- **Name**: keep `pharmacy-fefo` or pick a brand (e.g. **Apothiq**, **RxShelf**, **Expira**) → ▸ \_\_\_\_.
- Currency **N/A for v1** (pricing deferred).
- Confirmed out-of-scope: sales/POS, purchasing/PO, prescriptions, drug-interactions, returns, transfers, multi-currency, hardware, mobile.
