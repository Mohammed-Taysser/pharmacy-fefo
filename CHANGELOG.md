# Changelog — pharmacy-fefo

All notable work is tracked here by **phase** and **date** (format inspired by
[Keep a Changelog](https://keepachangelog.com); the project is pre-release, version `0.0.0`).
Each phase is a trackable unit of work; completed items are dated. Decisions live in
[docs/DISCOVERY.md](docs/DISCOVERY.md) §9; rules in [CLAUDE.md](CLAUDE.md).

## Phase overview

| Phase | Goal                                                                                                  | Status             | Date       |
| ----- | ----------------------------------------------------------------------------------------------------- | ------------------ | ---------- |
| 0     | Ideation & project selection                                                                          | ✅ Done            | 2026-06-05 |
| 1     | Discovery & requirements                                                                              | ✅ Done            | 2026-06-05 |
| 2     | Documentation set                                                                                     | ✅ Done            | 2026-06-05 |
| 3     | Project rules, changelog & monorepo decision                                                          | ✅ Done            | 2026-06-05 |
| 4     | **Tooling & repo scaffold** (pnpm workspaces, ESLint, Prettier, Husky + commitlint, lint-staged, CI)  | ✅ Done            | 2026-06-05 |
| 5     | Backend foundation (NestJS, config, Prisma schema + migrations, Postgres/Redis, health)               | ✅ Done            | 2026-06-05 |
| 6     | Auth & multi-tenancy — 6a auth + 6b tenant Prisma extension, users & invites                          | ✅ Done            | 2026-06-06 |
| 7     | Catalog & inventory + **FEFO engine** (products, receive, dispense, write-off, ledger)                | ✅ Done            | 2026-06-06 |
| 8     | Settings, alerts & notifications (settings, expiry/low-stock scan, daily digest, email queue, in-app) | ⏳ Planned         | —          |
| 9     | Audit, hardening & tests (audit log + interceptor, e2e coverage, error model, observability)          | ⏳ Planned         | —          |
| 10    | Frontend (React UI in `frontend/` workspace)                                                          | ⏳ Planned (later) | —          |

> Phase 4 deliberately comes **before** any backend code: ESLint + Prettier + pre-commit
> (Husky/lint-staged) + commitlint are set up first so every later commit is clean and conventional.

---

## Log

### [Unreleased]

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
