# pharmacy-fefo

> A multi-tenant **pharmacy stock & dispensing** system whose core is **batch/lot tracking with
> First-Expiry-First-Out (FEFO) dispensing**, expiry & low-stock alerting, and configurable
> per-tenant settings. Delivered as a **monorepo** (NestJS API + React UI in one repo).

**Status: 🟡 Implementation in progress — Phase 6 (auth & multi-tenancy).**
All decisions are locked in [docs/DISCOVERY.md](docs/DISCOVERY.md); rules in [CLAUDE.md](CLAUDE.md);
phased plan in [CHANGELOG.md](CHANGELOG.md). Docs are written **before** code, by request. Code
begins at **Phase 4** (tooling/scaffold) only after these docs are reviewed.

---

## The problem

Pharmacies lose real money to **expired stock** and risk **dispensing mistakes** when stock isn't
tracked at the batch level. Two batches of the same medicine expire on different dates; without
enforcement, staff grab whichever is closest to hand instead of the one expiring soonest.

## The solution (v1)

A backend that makes the correct behaviour the _only_ behaviour:

- **Batch/lot inventory** — every receipt is a dated lot with its own expiry, cost, and supplier.
- **Strict FEFO dispensing** — always consume the earliest-expiring batch first and **hard-block
  dispensing from expired stock**. No silent overrides.
- **Expiry & low-stock alerts** — a daily, per-tenant digest (email + in-app) surfaces batches
  nearing expiry and products below their reorder point.
- **Configurable settings** — alert thresholds, digest time, timezone, and quarantine behaviour
  are per-tenant settings with sensible defaults, not hardcoded.
- **Full audit trail** — who dispensed/received/wrote-off what, when, with before→after values.
- **Multi-tenant SaaS** — every pharmacy is an isolated tenant; self-service signup.

## Out of scope for v1

Sales/POS · purchasing & POs · prescriptions · drug-interaction checks · returns · inter-branch
transfers · multi-currency · hardware/printer drivers · mobile app. (See
[DISCOVERY §8 & §10.6](docs/DISCOVERY.md).) The **UI** ships in a later phase but lives in this repo.

---

## Monorepo layout (pnpm workspaces)

```text
pharmacy-fefo/
  backend/        # NestJS API  ← v1 focus
  frontend/       # React UI    ← later phase, same repo
  packages/
    shared/       # @pharmacy-fefo/shared — shared types / API contracts
  docs/           # specs & guides (source of truth)
  CLAUDE.md  CHANGELOG.md  docker-compose.yml
```

## Tech stack

| Layer         | Choice                                                      |
| ------------- | ----------------------------------------------------------- |
| Language      | TypeScript                                                  |
| Monorepo      | **pnpm workspaces** (`backend`, `frontend`, `packages/*`)   |
| API framework | **NestJS** (modular monolith)                               |
| UI (later)    | React + Tailwind                                            |
| Database      | **PostgreSQL** via **Prisma**                               |
| Cache / queue | **Redis** + **BullMQ**                                      |
| Auth          | JWT (access + refresh), `argon2` hashing                    |
| Validation    | class-validator + class-transformer                         |
| API docs      | OpenAPI via `@nestjs/swagger`                               |
| Testing       | Jest + Supertest                                            |
| Quality       | ESLint (flat) + Prettier + Husky + lint-staged + commitlint |
| Tooling       | Docker Compose (Postgres + Redis), GitHub Actions CI        |

---

## Documentation index

| Doc                                                      | Purpose                                                         |
| -------------------------------------------------------- | --------------------------------------------------------------- |
| [CLAUDE.md](CLAUDE.md)                                   | Normative rules for working in this repo                        |
| [CHANGELOG.md](CHANGELOG.md)                             | Phased, dated plan & history                                    |
| [docs/DISCOVERY.md](docs/DISCOVERY.md)                   | Requirements & decision log (source of truth)                   |
| [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)             | Architecture, modules, multi-tenancy, request flow              |
| [docs/DOMAIN_MODEL.md](docs/DOMAIN_MODEL.md)             | Entities, relationships, ERD, invariants                        |
| [docs/BUSINESS_RULES.md](docs/BUSINESS_RULES.md)         | FEFO, expiry, reorder, settings, audit rules                    |
| [docs/SLA.md](docs/SLA.md)                               | Service levels & non-functional targets                         |
| [docs/API.md](docs/API.md)                               | REST endpoint catalogue                                         |
| [docs/OPENAPI.yaml](docs/OPENAPI.yaml)                   | Machine-readable API contract (starter)                         |
| [docs/DEV_GUIDE.md](docs/DEV_GUIDE.md)                   | Local setup, run, test, contribute                              |
| [docs/MANUAL.md](docs/MANUAL.md)                         | Operations runbook (jobs, alerts, admin tasks)                  |
| [docs/USER_GUIDE.md](docs/USER_GUIDE.md)                 | End-user guide per role                                         |
| [docs/FUTURE_DISCUSSIONS.md](docs/FUTURE_DISCUSSIONS.md) | Parking lot for deferred topics (e.g. JWT revocation evolution) |

---

## Quickstart _(forthcoming — from Phase 4 onward)_

```bash
# planned developer flow — not yet runnable
docker compose up -d              # Postgres + Redis
pnpm install                      # installs all workspaces
cp backend/.env.example backend/.env
pnpm --filter @pharmacy-fefo/backend prisma:migrate
pnpm --filter @pharmacy-fefo/backend start:dev   # API on :3000, Swagger at /docs
```

See [docs/DEV_GUIDE.md](docs/DEV_GUIDE.md) for the real, detailed setup.

## Roadmap

See [CHANGELOG.md](CHANGELOG.md) for the full phase plan. In short: tooling/scaffold →
backend foundation → auth & tenancy → catalog/inventory + FEFO → settings/alerts/notifications →
audit/hardening/tests → frontend UI.

## License

MIT.
