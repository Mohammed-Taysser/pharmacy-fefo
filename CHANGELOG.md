# Changelog — pharmacy-fefo

All notable work is tracked here by **phase** and **date** (format inspired by
[Keep a Changelog](https://keepachangelog.com); the project is pre-release, version `0.0.0`).
Each phase is a trackable unit of work; completed items are dated. Decisions live in
[docs/DISCOVERY.md](docs/DISCOVERY.md) §9; rules in [CLAUDE.md](CLAUDE.md).

## Phase overview

| Phase | Goal                                                                                                  | Status  | Date       |
| ----- | ----------------------------------------------------------------------------------------------------- | ------- | ---------- |
| 0     | Ideation & project selection                                                                          | ✅ Done | 2026-06-05 |
| 1     | Discovery & requirements                                                                              | ✅ Done | 2026-06-05 |
| 2     | Documentation set                                                                                     | ✅ Done | 2026-06-05 |
| 3     | Project rules, changelog & monorepo decision                                                          | ✅ Done | 2026-06-05 |
| 4     | **Tooling & repo scaffold** (pnpm workspaces, ESLint, Prettier, Husky + commitlint, lint-staged, CI)  | ✅ Done | 2026-06-05 |
| 5     | Backend foundation (NestJS, config, Prisma schema + migrations, Postgres/Redis, health)               | ✅ Done | 2026-06-05 |
| 6     | Auth & multi-tenancy — 6a auth + 6b tenant Prisma extension, users & invites                          | ✅ Done | 2026-06-06 |
| 7     | Catalog & inventory + **FEFO engine** (products, receive, dispense, write-off, ledger)                | ✅ Done | 2026-06-06 |
| 8     | Settings, alerts & notifications (settings, expiry/low-stock scan, daily digest, email queue, in-app) | ✅ Done | 2026-06-06 |
| 9     | Audit, hardening & tests (audit log + interceptor, e2e coverage, error model, observability)          | ✅ Done | 2026-06-06 |
| 10    | Frontend (React UI in `frontend/` workspace)                                                          | ✅ Done | 2026-06-06 |

> Phase 4 deliberately comes **before** any backend code: ESLint + Prettier + pre-commit
> (Husky/lint-staged) + commitlint are set up first so every later commit is clean and conventional.

---

## Log

### [Unreleased]

#### 2026-06-06 — Phase 10.2 — Gap-closing, polish, tests + dashboard visuals

- **Idempotency (backend)**: `IdempotencyInterceptor` (Redis-backed) on `POST /dispense` + `/write-offs` — the first request with an `Idempotency-Key` runs and its response is cached (24h); identical retries replay it instead of re-applying the mutation; an in-flight key returns 409. No header → no-op. (API.md convention.)
- **Frontend functional gaps**: reusable `Pagination` wired into products/inventory/movements/audit/notifications (with `keepPreviousData`); a public **accept-invite** page + route + `acceptInvite` auth flow (invite creation now copies the accept link to the clipboard); **edit-product** dialog + active toggle; a **mobile nav drawer** (`Sheet`) so the app is usable on phones; and real **query error states** (`TableState` + a product-load error guard) instead of misleading "empty".
- **Polish**: unread-count badge on the notifications bell, a styled 404 page, and a persisted **dark-mode toggle** (the apothecary palette has a full dark theme).
- **Dashboard visuals**: ambient blurred gradient blobs (emerald/honey/sage) behind the hero for depth.
- **Frontend tests**: Vitest + Testing Library — API client (problem-shape error mapping, query encoding, session), `cn`, and a `Pagination` render test. 9 tests. `test` script pins `NODE_ENV=test` (the ambient `production` made Vitest load React's prod build, where `act` is undefined).
- Self-verified: backend `tsc`/`eslint`/`jest` (39) + e2e (5); frontend `tsc`/`eslint`/`vitest` (9)/`vite build` all green.

#### 2026-06-06 — Phase 10.1 — UI design pass + shared types split

- **"Apothecary" design system**: replaced the default slate/shadcn look with a distinctive aesthetic — warm cream paper background, deep-emerald ink/primary, honey + terracotta accents; **Fraunces** display serif + **Hanken Grotesk** body + JetBrains Mono for figures; atmospheric layered gradients + grain texture, premium shadows, larger radii, and staggered entrance motion (`rise`/`fade-in`). All via design tokens, so every screen benefits.
- **Redesigned showcases**: split-screen branded auth (login/signup) with a feature panel; a refined sidebar shell (grouped nav, active accent, avatar, glass topbar); a dashboard hero with greeting + gradient stat cards + empty states; elevated tables (tinted uppercase headers, card containers), inputs (focus ring), and pill badges using semantic success/warning/destructive tints.
- **Shared types split** ("ys split"): moved the API contract into `@pharmacy-fefo/shared`; `frontend/src/lib/types.ts` now re-exports it (single source of truth, FE/BE drift-proof). Frontend resolves it to source via a Vite alias + tsconfig path (no build-order coupling); declared as a `workspace:*` dep.
- Self-verified: `tsc --noEmit` (shared + frontend), `vite build`, and monorepo `eslint .` all clean (2 benign shadcn fast-refresh warnings).

#### 2026-06-06 — Phase 10: Frontend (React + shadcn/ui) — full UI

- **Stack**: Vite + React 19 + TypeScript, Tailwind + **shadcn/ui** (Radix primitives), TanStack Query (server state), React Router 7. Auth = access token in memory/`localStorage` + refresh token with an auto-refresh fetch interceptor (matches `RefreshToken` rotation). API client mirrors the backend problem-shape errors (`ApiError` with `code`).
- **Screens** (all features): login/signup, dashboard (stock-health cards + soonest-expiring lots), products (search + create), product detail (lots + **receive / FEFO dispense / write-off** dialogs), inventory (on-hand + low-stock/near-expiry filters), movements ledger, alerts (findings + notifications), settings (ADMIN), team (users + invites), audit log. Role-gated nav + actions.
- **UI kit**: hand-pulled shadcn components (button, input, card, table, dialog, select, dropdown, tabs, switch, toast, badge, skeleton, …) + `cn` util + theme tokens.
- **Tooling**: added a frontend block to the root flat ESLint config (browser globals, JSX, `react-hooks`/`react-refresh`); `frontend/.env.example` (`VITE_API_URL`). Self-verified: `tsc --noEmit`, `vite build`, and monorepo `eslint .` all clean (2 benign shadcn fast-refresh warnings).
- Notes: API types live in `frontend/src/lib/types.ts` (the `packages/shared` contract package stays a placeholder for now); the prod bundle is a single ~470 kB chunk (code-splitting deferred). ✅ Phase 10 complete — all phases done.

- **Structured logging** (`nestjs-pino`): [`LoggingModule`](backend/src/common/logging/logging.module.ts) routes all framework + app logs through pino with a per-request id (honours/echoes `x-request-id`) and `tenantId` (CLAUDE §6); `authorization`/`cookie` headers redacted, bodies not logged (no PII/secrets). `pino-pretty` in `development`, JSON otherwise, silent in `test`. Wired via `app.useLogger` + `bufferLogs` in `main.ts`.
- **E2E suite** (Supertest, isolated `pharmacy_fefo_test` DB via `pnpm test:e2e:setup`): the harness boots the real `AppModule` mirroring `main.ts` (incl. the tenant-context middleware). 5 specs, all green — **FEFO across lots + depletion (BR-7/10/12)**, **oversell rejected, no mutation (BR-9)**, **no oversell under concurrent dispenses (BR-11 — the `FOR UPDATE` lock, proven against real Postgres)**, **tenant isolation (cross-tenant → 404)**, and the problem-shape error model. Validates the DB-level rules that unit tests can't.
- **Finding**: the e2e initially exposed that `prisma.scoped` is _fail-open_ — without the tenant-context middleware it silently runs unscoped (cross-tenant leak). Production (`main.ts`) applies the middleware, but this reinforces the parked `nestjs-cls` / fail-closed discussion (FUTURE_DISCUSSIONS §2).
- Totals: 39 unit + 5 e2e tests. Self-verified: `tsc`, `eslint`, unit + e2e all green. ✅ Phase 9 complete — only Phase 10 (frontend) remains.

#### 2026-06-06 — Phase 9a/9b: Global error model + audit read API

- **Global error model** ([`ProblemExceptionFilter`](backend/src/common/errors/problem.filter.ts), `APP_FILTER`): every error now leaves the API in the problem shape `{ statusCode, code, message, details? }` (docs §6). `DomainException` codes pass through; plain Nest exceptions get a status-derived code; class-validator arrays fold into `VALIDATION_ERROR` + `details`; unknown errors become `500 INTERNAL_ERROR` (logged server-side, never leaked). Generalises the `DomainException` foundation from Phase 7c across all endpoints.
- **Audit read API**: `GET /audit` (ADMIN/MANAGER, BR-30) — `AuditService.list` queries the append-only log by `?action`/`?entityType`/`?actorUserId`/`?from`/`?to`, newest first, paginated. (Audit _writes_ stay inline in the services — chosen over a generic interceptor so before→after snapshots are captured accurately.)
- **Tests**: filter mapping (DomainException passthrough, validation arrays, plain exceptions, 500 hiding) — 5 new (39 total). Self-verified: `tsc`, `eslint`, `jest` all clean.
- **First live boot + smoke test** (against the running Postgres/Redis): `GET /health` (db+redis up) → signup → create product → receive 5 packs (=500 units, BR-1/2) → FEFO dispense 120 (BR-7/10) → on-hand 380 (BR-3) → oversell rejected `409 INSUFFICIENT_STOCK` (BR-9) → unknown product `404 NOT_FOUND` → write-off w/o reason `422 REASON_REQUIRED` (BR-16) → `GET /audit` shows `product.create`/`inventory.receive`/`inventory.dispense` (BR-29). All problem-shape errors confirmed. (Note: app honours `PORT`; the local `.env`/shell sets `PORT=8080` which collided — run on a free port.)

#### 2026-06-06 — Phase 8c: Daily digest + auto-quarantine — completes Phase 8

- **New deps**: `@nestjs/schedule`, `@nestjs/bullmq` + `bullmq`, `nodemailer` (+ `@types/nodemailer`). New env: `MAIL_HOST`/`MAIL_PORT`/`MAIL_FROM` (default to the Mailpit container).
- **MailModule** ([common/mail](backend/src/common/mail)): a BullMQ `email` queue (Redis-backed, retried) + `MailProcessor` worker that delivers via `nodemailer` → Mailpit. `MailService.enqueue` is the producer.
- **DigestService** ([modules/digest](backend/src/modules/digest)): an `@Cron` hourly tick iterates active tenants, opening a tenant context via `TenantContextService.run()` so `prisma.scoped` + the AlertsService scan work without a JWT. Per tenant, only at its local `digestSendHour` (BR-20): **auto-quarantine** expired ACTIVE lots → `QUARANTINED` (BR-15, audited, non-destructive); compute findings; if none, no email but logged (BR-22); else create `NEAR_EXPIRY`/`LOW_STOCK` in-app notifications for ADMIN/MANAGER (BR-21) and enqueue a digest email each.
- **Tests**: BR-20 cadence, BR-22 empty-skip, BR-15 quarantine query — 3 new (34 total). Self-verified: `tsc`, `eslint`, `jest` all clean.
- Note: end-to-end delivery (Redis queue + SMTP) needs the running stack — covered by Phase 9 e2e / manual verify. ✅ Phase 8 complete.

#### 2026-06-06 — Phase 8b: Alerts engine + in-app notifications

- **Alerts scan** (`AlertsService.computeFindings`, reused by the 8c digest): near-expiry = `ACTIVE` lots within the largest configured window (BR-14); low-stock = active products at/below reorder point, gated by `lowStockEnabled` (BR-18). **`GET /alerts/preview`** (ADMIN/MANAGER) exposes it on demand (BR-23).
- **Timezone-correct "today"**: new [`date.util`](backend/src/common/time/date.util.ts) resolves the tenant-local date via `Intl` (no library) so expiry windows respect `settings.timezone` (BR-14) — verified across the date line (Sydney vs UTC).
- **Notifications module** (BR-21): `GET /notifications` (`?unread`, paginated, own + tenant scoped), `POST /notifications/:id/read`, `POST /notifications/read-all`. Records are system-generated by the digest (8c); `NotificationsService` is exported for it.
- **Tests**: date util (tz/day-math) + alerts BR-14/BR-18 — 6 new (31 total). Self-verified: `tsc`, `eslint`, `jest` all clean.

#### 2026-06-06 — Phase 8a: Tenant settings

- **Settings module**: `GET /settings` (ADMIN/MANAGER) returns the tenant's settings or schema defaults when no row exists yet; `PATCH /settings` (ADMIN only, BR-25) upserts a partial update.
- **BR-26 validation**: `nearExpiryThresholdsDays` non-empty positive ints, stored sorted descending; `digestSendHour ∈ [0,23]`; `timezone` validated against the runtime IANA set → `422 INVALID_SETTING` (`DomainException`) on a bad zone. **BR-28**: every change audited (`settings.update`, before→after).
- **`SettingsService.getEffective()`**: always-populated effective settings (row merged over defaults) for alerts/digest (8b/8c) to consume.
- **Tests**: BR-26 (timezone reject/accept, thresholds sorted) + defaults fallback — 4 new (25 total). Self-verified: `tsc`, `eslint`, `jest` all clean.

#### 2026-06-06 — Phase 7d: Write-offs — completes Phase 7

- **`POST /write-offs`** (`{ batchId, quantityUnits, reason }`, ADMIN/MANAGER per BR-8): removes stock from a single lot with a mandatory reason.
- **BR-16**: reason required → `422 REASON_REQUIRED` (`DomainException`); allowed only on `ACTIVE`/`QUARANTINED` lots (depleted → 422); over-quantity → 422. Decrements under a `SELECT … FOR UPDATE` row lock so stock can't go negative; a lot hitting zero → `DEPLETED` (BR-12). Writes a `WRITE_OFF` movement carrying the reason; audited (`inventory.write_off`, before→after).
- **Tests**: BR-16 reason guard (blank + missing) — 2 new (21 total). Self-verified: `tsc`, `eslint`, `jest` all clean. ✅ Phase 7 (catalog, receiving, FEFO dispense, write-offs, ledger) complete.

#### 2026-06-06 — Phase 7c: FEFO dispense engine

- **`POST /dispense`** (`{ productId, quantity, unit }`, any authenticated role): the core FEFO engine. Returns `{ dispenseId, productId, requestedUnits, allocations[] }`.
- **Pure allocator** [`fefo.ts`](backend/src/modules/inventory/fefo.ts) `planFefo`: greedily allocates soonest-expiry-first across batches (BR-7), spanning multiple lots (BR-10), reporting any `shortfall` (BR-9). No framework deps — fully unit-tested.
- **Locking transaction** (BR-8/BR-11): a `SELECT … FOR UPDATE` raw query locks `ACTIVE`, non-expired lots in FEFO order (`expiryDate, receivedAt, id`) before reading on-hand, so concurrent dispenses can't oversell. Short stock → `409 INSUFFICIENT_STOCK`, nothing decremented (BR-9). Each consumed lot gets one `DISPENSE` movement sharing a `dispenseId` (BR-10); a lot hitting zero → `DEPLETED` (BR-12). Audited (`inventory.dispense`).
- **Inactive products** rejected with `409 PRODUCT_INACTIVE` (BR-13).
- **Error model foundation**: new [`DomainException`](backend/src/common/errors/domain.exception.ts) carries a machine-readable `code` in a problem-shape body (`{ statusCode, code, message }`) — first use of the docs §6 error model (generalised across all errors in Phase 9).
- **Tests**: `planFefo` BR-7/9/10 worked example + edge cases, plus dispense BR-13 guard — 6 new (19 total). Self-verified: `tsc`, `eslint`, `jest` all clean. (BR-11 locking + BR-12 depletion are DB-level — covered by Phase 9 e2e.)

#### 2026-06-06 — Phase 7b: Receiving + inventory reads

- **Inventory module** (`modules/inventory` — will also house dispense/write-off): `POST /products/:id/batches` (receive), `GET /products/:id/batches` (lots, soonest-expiry first), `GET /inventory` (on-hand per product), `GET /movements` (ledger). All open to any authenticated role per BR-8.
- **Receive (BR-4–6)**: packs→base units via `toBaseUnits` (BR-1/BR-2); rejects past expiry (BR-5, 422) and a lot number re-received with a different expiry (BR-6, 422); otherwise upserts the `(product, batchNumber)` lot (tops up + reactivates a depleted lot) and writes a `RECEIVE` movement atomically in one transaction. Audited (`inventory.receive`, before→after).
- **`GET /inventory`**: on-hand via a single `groupBy` over `ACTIVE` batches (BR-3); `?lowStock` = on-hand ≤ reorderPoint (BR-18), `?nearExpiry` = has an `ACTIVE` batch within the largest configured window (BR-14, falls back to `[90,60,30]` until settings ship in Phase 8). Paginated `{ data, page, limit, total }`.
- **`GET /movements`**: immutable ledger, filterable by `?productId`/`?type`/`?dispenseId`/`?from`/`?to`, newest first, paginated.
- **Tests**: BR-1/BR-2 conversion + BR-5/BR-6 receive validation — 5 new (13 total). Self-verified: `tsc`, `eslint`, `jest` all clean.
- Notes: "today" is computed in UTC for now (tenant-timezone-correct dates land with the Phase 8 digest); error `code`s (`EXPIRY_IN_PAST`, `BATCH_EXPIRY_CONFLICT`) come with the Phase 9 error model — 7b throws standard Nest 422s.

#### 2026-06-06 — Phase 7a: Catalog (products)

- **Products module**: `POST /products` + `PATCH /products/:id` (ADMIN/MANAGER), `GET /products` (paginated search via `?q`/`?isActive`, `{ data, page, limit, total }`) and `GET /products/:id` (detail + derived on-hand). All tenant-scoped via `prisma.scoped`.
- **On-hand (BR-3)**: `ProductsService.onHandUnits` sums `quantityUnits` over `ACTIVE` batches only (excludes `QUARANTINED`/`DEPLETED`); exported for reuse by inventory (7b).
- **Validation**: `unitsPerPack ≥ 1` (BR-1), `reorderPoint ≥ 0` (BR-17), barcode uniqueness `(tenantId, barcode)` → 409 on conflict.
- **AuditService** (BR-29): new `@Global` service writing append-only `AuditLog` entries (actor + tenant from request context); wired into product create/update (`product.create` / `product.update`, before→after). Generalised into an interceptor in Phase 9.
- **Tests** (first in the repo): BR-1 DTO validation + BR-3 on-hand derivation — 8 tests, all green. Self-verified: `tsc --noEmit`, `eslint src`, `jest` all clean. Added explicit `"types": ["node", "jest"]` to `backend/tsconfig.json` so editors resolve jest globals in specs (build still excludes `*.spec.ts`).
- Note: docs' problem-shape error model (`code` field) remains a Phase 9 deliverable; 7a uses standard Nest exceptions, consistent with auth/users.

#### 2026-06-06 — Phase 6b (part 2): Invites — completes Phase 6

- **Invites module** (`InvitesModule`): `POST /invites` (ADMIN) issues a single-use, hashed, 7-day invite for the caller's tenant; `POST /invites/accept` (public) consumes the token, creates the user (`ACTIVE`), and logs them straight in (returns the token pair + `tenantSlug`).
- **Single-use tokens**: a random 32-byte token is returned once; only its SHA-256 hash is stored (`Invite.tokenHash`, reusing `TokenService.hash`). Re-issuing supersedes any earlier unaccepted invite for the same email; accept is atomic (user-create + invite-burn in one transaction).
- **Guards**: ADMIN role cannot be invited (promote via `PATCH /users/:id`); duplicate emails rejected (409, incl. a `P2002` race fallback); invalid/used/expired/ suspended-tenant tokens return 404. `AuthService.issueTokens` made public and reused for auto-login on accept.
- Until `MailModule` lands, `POST /invites` returns the raw token in its response so the admin can deliver the accept link manually (logged, never stored in plaintext).
- Self-verified: `tsc --noEmit` + `eslint src` both clean. ✅ Phase 6 (auth & multi-tenancy) complete.

#### 2026-06-05 — Phase 6b (part 1): Tenant isolation + user management

- **AsyncLocalStorage tenant context** (`TenantContextService`): opened per request via a functional middleware in `main.ts` (runs before guards); `JwtAuthGuard` fills it after verifying the token.
- **Prisma tenant-scoping extension**: auto-injects/filters `tenantId` for all tenant-scoped models; exposed as `prisma.scoped.<model>` (named `scoped`, not `tenant`, to avoid the `Tenant` model-delegate collision). Passes through when there is no tenant context (public auth routes).
- **Users module**: `GET /users` + `PATCH /users/:id` (ADMIN-only), auto-scoped to the caller's tenant; guards against demoting/disabling the last active admin.
- Self-verified: `tsc --noEmit` + `eslint` both clean. ⏭️ Invites (public accept flow) remains to complete Phase 6.

#### 2026-06-05 — Phase 6a: Auth core

- **JWT auth** (`@nestjs/jwt`): self-service `POST /auth/signup` (creates tenant + first ADMIN), `POST /auth/login`, `POST /auth/refresh` (rotating refresh tokens), `POST /auth/logout` (revoke), `GET /auth/me`.
- **Password hashing** via `@node-rs/argon2` (prebuilt — no native build / pnpm approval).
- **RBAC**: global `JwtAuthGuard` (+ `@Public()`) and `RolesGuard` (`@Roles()`), `@CurrentUser()` param decorator; `/health` marked `@Public`.
- **Schema**: `RefreshToken` model (rotation + revocation); `User.email` is **per-tenant unique** (`@@unique([tenantId, email])`); login takes `{ tenantSlug, email, password }` so one person can belong to multiple pharmacies.
- **Env**: `JWT_ACCESS_SECRET` / `JWT_REFRESH_SECRET` / `JWT_*_TTL` added + validated.
- ⏭️ **6b next**: tenant-scoping Prisma extension (AsyncLocalStorage) + invites + user management.
- ⚠️ Needs `pnpm install` then `prisma migrate dev` (new `RefreshToken` table + `User.email` unique) before running.

#### 2026-06-05 — Phase 5: Backend foundation

- **NestJS app** in `backend/` — `main.ts` bootstrap (Helmet, CORS, global `ValidationPipe`, `/api/v1` prefix with `/health` excluded, Swagger at `/docs`, shutdown hooks).
- **Config** via `@nestjs/config` + class-validator env validation (`NODE_ENV`, `PORT`, `DATABASE_URL`, `REDIS_URL`); the app refuses to boot on invalid env.
- **Prisma**: full schema (`backend/prisma/schema.prisma`) — all domain models + enums incl. the FEFO index; `PrismaService` / `PrismaModule`.
- **Redis**: global `ioredis` provider (`REDIS_CLIENT`) with graceful shutdown.
- **Health**: `GET /health` via `@nestjs/terminus` (Prisma `SELECT 1` + Redis `ping`).
- **Infra**: root `docker-compose.yml` (Postgres 16, Redis 7, Mailpit); CI gains a `test` job with Postgres/Redis services.
- ⚠️ Unverified until `pnpm install` + `prisma generate` (run by you); first migration via `prisma migrate dev`.

#### 2026-06-05 — Phase 4: Tooling & repo scaffold

- Established **pnpm workspaces** (`pnpm-workspace.yaml` + root `package.json`): `backend`, `frontend`, `packages/*`.
- **ESLint** flat config (house plugin set: typescript-eslint, prettier, import, boundaries, check-file, sonarjs, security-node) + **Prettier**, plus `.editorconfig`, `.nvmrc`, `.npmrc`, `tsconfig.base.json`.
- **Husky** hooks: `pre-commit` → lint-staged (eslint --fix, prettier --write); `commit-msg` → **commitlint** (Conventional Commits). Root `lint-staged` config.
- Scaffolded **`packages/shared`** (`@pharmacy-fefo/shared`) + placeholder `backend`/`frontend` workspaces so the graph resolves.
- **GitHub Actions CI**: install → format → lint → typecheck → build (a `test` job with Postgres/Redis arrives in Phase 5).
- ⚠️ Pending `pnpm install` (run by the user) to install deps + activate Husky; not yet verified.

#### 2026-06-05 — Phase 3: Project rules, changelog & monorepo decision

- Added [CLAUDE.md](CLAUDE.md) — normative rules (workflow, monorepo, architecture, invariants, tooling).
- Added this `CHANGELOG.md` with a phased, dated plan.
- **Decision: repository is a monorepo** (pnpm workspaces) — `backend/` (NestJS, v1) +
  `frontend/` (React, later) + `packages/shared`. Both API and UI live in one repo.
- **Decision: tooling** = ESLint (flat) + Prettier + Husky + lint-staged + commitlint
  (Conventional Commits), `eslint-plugin-boundaries` for layer enforcement (house convention).
- **Decision: git workflow** = one Conventional Commit per change; **Claude prepares the message
  but never commits automatically — the user commits after verifying; no `Co-Authored-By`/
  attribution trailers**; history on `main`.
- Updated `docs/` (README, ARCHITECTURE, DEV_GUIDE, DISCOVERY) to reflect the monorepo layout.
- Initialised git history with the documentation set.

#### 2026-06-05 — Phase 2: Documentation set

- Wrote the full spec/guide set in `docs/`: ARCHITECTURE, DOMAIN_MODEL (+ERD), BUSINESS_RULES
  (`BR-1…30`), SLA, API, OPENAPI.yaml (starter), DEV_GUIDE, MANUAL (ops runbook), USER_GUIDE
  (per role). Upgraded README to a full overview.

#### 2026-06-05 — Phase 1: Discovery & requirements

- Ran 4 rounds of structured Q&A; locked all decisions in [docs/DISCOVERY.md](docs/DISCOVERY.md).
- Key outcomes: NestJS + Prisma; Core scope (stock + FEFO + alerts); API-first; **multi-tenant
  SaaS**; strict FEFO + block-expired; configurable per-tenant settings; daily digest (email +
  in-app); roles Admin/Manager/Pharmacist; self-service signup; movements Receive/Dispense/
  Write-off; pack + loose units; full audit log; Jest + Supertest; Docker Compose + GitHub
  Actions; English (i18n-ready). Confirmed remaining defaults via §10.

#### 2026-06-05 — Phase 0: Ideation & project selection

- Selected **pharmacy stock & dispensing (FEFO + expiry)** from a 12-idea backlog
  (`../PROJECT_IDEAS.md`) as a non-trivial, real-problem, portfolio-unique build.
