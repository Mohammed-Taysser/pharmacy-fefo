# Build From Scratch — a learning guide

> A reference for re-implementing the **pharmacy-fefo** backend by hand to learn the NestJS
> ecosystem. It points at the specs (the "business need"), suggests a phased build order, and
> collects the non-obvious gotchas. Specs are the source of truth — if this guide and a spec
> disagree, the spec wins.

---

## 1. Read in this order (source of truth)

| #   | Doc                                                                                              | What to extract                                                                                                |
| --- | ------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------- |
| 1   | [DISCOVERY.md](DISCOVERY.md)                                                                     | Problem framing + **§9 decision log** (every "why we chose X"). Start here.                                    |
| 2   | [BUSINESS_RULES.md](BUSINESS_RULES.md)                                                           | The behavioural contract — every **BR-1…BR-30**. This is what the code must satisfy; each BR is a test target. |
| 3   | [DOMAIN_MODEL.md](DOMAIN_MODEL.md)                                                               | Entities, ERD, enums, invariants → your Prisma schema.                                                         |
| 4   | [API.md](API.md) + [OPENAPI.yaml](OPENAPI.yaml)                                                  | Every endpoint, role, request/response shape, error codes.                                                     |
| 5   | [ARCHITECTURE.md](ARCHITECTURE.md)                                                               | Module layout, layering, which module owns what.                                                               |
| 6   | [../CLAUDE.md](../CLAUDE.md)                                                                     | Repo rules condensed (tenancy, ledger immutability, invariants §5, conventions §6).                            |
| 7   | [SLA.md](SLA.md) · [DEV_GUIDE.md](DEV_GUIDE.md) · [FUTURE_DISCUSSIONS.md](FUTURE_DISCUSSIONS.md) | Targets, env/setup, parked decisions.                                                                          |

[../CHANGELOG.md](../CHANGELOG.md) is the phase-by-phase play-by-play of how it was actually built —
a useful "what to do next" checklist.

**Working rhythm:** read a phase's BRs → implement → make its BR-tagged tests green → commit → repeat.
Don't start a phase before reading its rules.

---

## 2. Suggested build order (and the NestJS concept each phase teaches)

### Phase 1 — Foundation

- `@nestjs/config` with **env validation** (`class-validator` + `validateSync`).
- Prisma 7 with `@prisma/adapter-pg`; full schema from DOMAIN_MODEL.
- `GET /health` via `@nestjs/terminus` (DB + Redis indicators).
- **Learn:** modules, providers, dependency injection, global config.

### Phase 2 — Auth & multi-tenancy

- signup / login / refresh / logout / me; centralize JWT in a `TokenService` (`@nestjs/jwt`).
- `JwtAuthGuard` + `RolesGuard` registered as `APP_GUARD`; `@Public()` / `@Roles()` / `@CurrentUser()` decorators.
- Passwords via `@node-rs/argon2` (prebuilt — no native toolchain needed).
- Tenant context with **AsyncLocalStorage** + a **Prisma `$extends`** extension that injects/filters `tenantId`.
- **Learn:** guards, custom param/metadata decorators, middleware, ALS, Prisma client extensions, refresh-token rotation.

### Phase 3 — Catalog & inventory + FEFO

- Products CRUD + search; receive stock (packs↔base units); the **FEFO dispense engine**; write-offs; immutable `StockMovement` ledger.
- Keep the **allocation** logic a pure function; keep **locking + writes** in the service.
- **Learn:** DTOs + `ValidationPipe`, interactive transactions, raw SQL for `SELECT … FOR UPDATE`, enforcing domain invariants.

### Phase 4 — Settings, alerts & digest

- `TenantSettings` (per-tenant tunables); near-expiry / low-stock scan engine.
- Daily digest: `@nestjs/schedule` cron → BullMQ queue → nodemailer (→ Mailpit in dev); auto-quarantine expired lots.
- **Learn:** queues + workers, scheduling, transactional email, running per-tenant jobs without a JWT (open an ALS context manually).

### Phase 5 — Hardening & tests

- Global **exception filter** → problem-shape errors; audit **read** API; `nestjs-pino` structured logging.
- e2e with **Supertest** against a throwaway test DB.
- **Learn:** exception filters, interceptors, observability, unit vs e2e testing.

---

## 3. NestJS-ecosystem tips & gotchas (the ones that cost real time)

### Prisma + multi-tenancy

- The tenant-scoping extension auto-filters **reads**, but `create` / `upsert` still need `tenantId`
  passed **explicitly** — the extension injects it at runtime, but the static types don't know that.
  Read it from the request context.
- ALS-based tenant scoping is **fail-open**: if the context middleware isn't applied, `prisma.scoped`
  silently runs **unscoped** (cross-tenant leak). Apply the middleware in `main.ts` **and** in the e2e
  bootstrap — or move to `nestjs-cls` / make it fail-closed. An e2e test is how you catch this.
- Stock = **integers in base units**; money = **`Decimal`**. Never floats.

### FEFO / concurrency

- Prisma can't express `SELECT … FOR UPDATE`, so the lock is **raw SQL inside an interactive
  `$transaction`**. Quote identifiers to match Prisma's table/column names (no `@@map` ⇒ `"Batch"`,
  `"quantityUnits"`, …).
- "No oversell" only holds because of that row lock — prove it with a **concurrent-dispense e2e test**
  (two parallel requests that together exceed stock; exactly one should succeed).

### Auth

- Email is **unique per tenant**, so login needs `{ tenantSlug, email, password }`. Decide this early —
  it shapes signup (return the generated slug).

### Infra packages

- **BullMQ:** pass **plain connection options** (`{ host, port, … }` parsed from `REDIS_URL`), _not_ a
  `new IORedis()` instance — cross-version type clashes otherwise.
- **`cron`** isn't importable under pnpm (transitive dep) — use the **`@Cron()` decorator** from
  `@nestjs/schedule`, not manual `CronJob`. (Add `cron` as a direct dep only if you need a dynamic schedule.)
- **`@nestjs/swagger` CLI plugin** (auto DTO schemas) runs only under `nest build` / `nest start`
  (configured in `nest-cli.json`) — not under `ts-node`/`tsx`. Run dev via `nest start`.

### HTTP edge

- Global `ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true })`.
  Query-param DTOs need `@Type(() => Number)` and a `@Transform` for booleans (they arrive as strings).
- One **global exception filter** → `{ statusCode, code, message, details? }`. A small
  `DomainException(status, code, message)` lets services raise coded errors (e.g. `INSUFFICIENT_STOCK`).
- **Audit inline in services** (before→after snapshots) beats a generic interceptor — the interceptor
  can't see the domain change.

### Quality gates

- `pnpm lint` (root `eslint .`) lints **everything**, including config files (`vite.config.ts`, etc.);
  `eslint src` misses them. The pre-commit hook lints all **staged** files — run the root lint first.
- Tag each test with its **BR-id** so coverage maps back to the rules.
- Conventional Commits (commitlint); **no AI/attribution trailers**; the human runs the commit.

### Local-env footguns

- A shell that exports `NODE_ENV=production` makes test runners load production React builds and silences
  dev logging; a stray `PORT` can collide on boot. Unset or scope per-command when something behaves oddly.

---

## 4. Definition of done (per change)

Code + tests pass · lint/format clean · docs updated · dated CHANGELOG entry · Conventional Commit
message prepared (human commits) · business invariants (CLAUDE §5) preserved.
