# Architecture — pharmacy-fefo

> Scope: v1 Core (stock + FEFO + alerts), API-first, multi-tenant SaaS.
> Source of truth for decisions: [DISCOVERY.md](DISCOVERY.md).

## 1. Style & principles

- **Modular monolith** in NestJS — one deployable, clear module boundaries so a module could
  later be extracted if needed.
- **Layered per module:** Presentation → Application → Domain → Infrastructure. Business rules
  live in the Domain layer and never depend on Nest, Prisma, or HTTP.
- **Tenant isolation is non-negotiable** — every tenant-scoped query is filtered by `tenantId`;
  isolation is enforced centrally, not per-handler.
- **The ledger is the truth** — stock levels are derived from immutable `StockMovement` records
  and the `Batch.quantityUnits` they maintain inside transactions.

## 2. Module map

```mermaid
graph TD
  subgraph Presentation [HTTP / OpenAPI]
    C[Controllers + DTOs + Guards]
  end
  subgraph App [Application layer]
    UC[Use-case services]
  end
  subgraph Domain [Domain layer]
    FEFO[FEFO engine]
    RULES[Expiry / reorder / settings rules]
    ENT[Entities + value objects]
  end
  subgraph Infra [Infrastructure]
    PR[Prisma repositories]
    Q[BullMQ queues]
    MAIL[Mail adapter]
    SCHED[Scheduler]
  end
  C --> UC --> Domain
  UC --> PR
  UC --> Q
  Q --> MAIL
  SCHED --> Q
  PR --> DB[(PostgreSQL)]
  Q --- R[(Redis)]
  SCHED --- R
```

### Modules and responsibilities

| Module                | Responsibility                                                                        |
| --------------------- | ------------------------------------------------------------------------------------- |
| `AuthModule`          | Signup (tenant + first admin), login, JWT access/refresh, password hashing            |
| `TenantsModule`       | Tenant entity & lifecycle, tenant context resolution                                  |
| `UsersModule`         | Users, roles, invite issue/accept                                                     |
| `SettingsModule`      | Per-tenant typed settings (thresholds, digest time, timezone, quarantine)             |
| `CatalogModule`       | Products (name, form, strength, unitsPerPack, reorderPoint…)                          |
| `InventoryModule`     | Batches, stock movements (RECEIVE/DISPENSE/WRITE_OFF), **FEFO engine**, stock queries |
| `AlertsModule`        | Near-expiry & low-stock evaluation, daily digest orchestration                        |
| `NotificationsModule` | In-app notifications (create, list, mark-read)                                        |
| `AuditModule`         | Append-only audit log + interceptor that records mutations                            |
| `MailModule`          | Email delivery via queue (digest emails, invites)                                     |
| `HealthModule`        | Liveness/readiness (DB + Redis checks)                                                |

## 3. Multi-tenancy strategy

**Shared database, shared schema, `tenantId` discriminator** on every tenant-owned table.

- The JWT carries `sub` (userId), `tenantId`, and `role`.
- A `TenantContext` (request-scoped) is populated by `TenantGuard` from the verified JWT.
- A **Prisma client extension** automatically (a) injects `tenantId` on writes and (b) adds a
  `tenantId` filter on reads for tenant-scoped models — so a forgotten `where` clause can't leak
  cross-tenant data.
- Composite uniqueness is always tenant-scoped, e.g. `@@unique([tenantId, barcode])`,
  `@@unique([tenantId, email])`.

> Rejected alternative: schema-per-tenant / DB-per-tenant. More isolation, far more operational
> cost (migrations × N). Overkill for v1; revisit only if a tenant needs hard data residency.

## 4. AuthZ

Three guards compose on protected routes:

1. `JwtAuthGuard` — validates the access token.
2. `TenantGuard` — establishes `TenantContext`, rejects token/tenant mismatch.
3. `RolesGuard` — checks `@Roles(...)` metadata against the user's role.

Role capabilities are defined in [BUSINESS_RULES.md](BUSINESS_RULES.md) and
[USER_GUIDE.md](USER_GUIDE.md).

## 5. Background processing & scheduling

```mermaid
sequenceDiagram
  participant Cron as Scheduler (hourly tick)
  participant Alerts as AlertsModule
  participant DB as PostgreSQL
  participant Q as BullMQ (Redis)
  participant Mail as MailModule
  participant N as NotificationsModule
  Cron->>Alerts: for each tenant whose local time == digestSendHour
  Alerts->>DB: query near-expiry batches + low-stock products
  Alerts->>N: create in-app notifications (Admin, Manager)
  Alerts->>Q: enqueue digest email job
  Q->>Mail: process job → send email
```

- **Queues:** `email` (transactional + digest), `digest` (per-tenant digest assembly).
- **Scheduling:** an hourly cron compares each tenant's `digestSendHour` + `timezone` to “now”,
  so every tenant gets its digest within its chosen hour regardless of server timezone.
- **Reliability:** jobs use retries with backoff; a failed email lands in a dead-letter set and
  is visible via Bull Board (see [MANUAL.md](MANUAL.md)).

## 6. The FEFO dispense path (critical section)

```mermaid
sequenceDiagram
  participant API as POST /dispense
  participant Svc as DispenseService
  participant DB as PostgreSQL (txn)
  API->>Svc: { productId, quantityUnits }
  Svc->>DB: BEGIN
  Svc->>DB: SELECT batches WHERE product, ACTIVE, expiry >= today ORDER BY expiry ASC FOR UPDATE
  Svc->>Svc: allocate qty earliest-expiry first
  alt insufficient non-expired stock
    Svc->>DB: ROLLBACK
    Svc-->>API: 409 InsufficientStock
  else ok
    Svc->>DB: decrement batches, insert StockMovement(s), insert AuditLog
    Svc->>DB: COMMIT
    Svc-->>API: 200 dispensed allocations
  end
```

Row-level locking (`FOR UPDATE` via a Prisma interactive transaction) prevents two concurrent
dispenses from overselling the same batch. Expired batches are never in the candidate set.

## 7. Cross-cutting concerns

- **Validation:** global `ValidationPipe` (whitelist + transform) over class-validator DTOs.
- **Errors:** a global exception filter maps domain errors → RFC-7807-style problem responses.
- **Config:** `@nestjs/config` with schema-validated env (see [DEV_GUIDE.md](DEV_GUIDE.md)).
- **Logging:** `pino` structured logs with request id + tenant id; no PII in logs.
- **Audit:** an interceptor records mutating actions to `AuditLog` with before→after snapshots.

## 8. Planned source layout (monorepo — pnpm workspaces)

```text
pharmacy-fefo/                 # repo root
  backend/                     # @pharmacy-fefo/backend — NestJS API (v1 focus)
    src/
      main.ts
      app.module.ts
      common/                  # guards, interceptors, filters, pipes, tenant-context
      config/                  # env schema, config module
      infra/
        prisma/                # PrismaService + tenant extension
        queue/                 # BullMQ setup
        mail/                  # mail adapter
      modules/
        auth/  tenants/  users/  settings/
        catalog/  inventory/  alerts/  notifications/  audit/  health/
    prisma/
      schema.prisma
      migrations/
    test/                      # e2e (Supertest)
  frontend/                    # @pharmacy-fefo/frontend — React UI (later phase)
  packages/
    shared/                    # @pharmacy-fefo/shared — shared types / API contracts
```

Each backend module folder: `*.controller.ts`, `*.service.ts` (application), `domain/` (entities,
rules), `dto/`, `*.repository.ts` (infrastructure). The Domain layer imports neither Nest nor Prisma.

## 9. Deployment shape (v1)

Local-only via Docker Compose (app optional; Postgres + Redis required). GitHub Actions runs
lint + test + build on PRs. No cloud deploy in v1 (documented in [SLA.md](SLA.md)).
