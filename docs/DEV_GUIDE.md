# Developer Guide — pharmacy-fefo

> How to set up, run, test, and contribute to this **monorepo** (pnpm workspaces). Commands become
> live from **Phase 4** onward (see [CHANGELOG.md](../CHANGELOG.md)). Rules: [CLAUDE.md](../CLAUDE.md).
> Architecture: [ARCHITECTURE.md](ARCHITECTURE.md).

## 1. Prerequisites

| Tool             | Version          |
| ---------------- | ---------------- |
| Node.js          | ≥ 20 LTS         |
| pnpm             | ≥ 9 (workspaces) |
| Docker + Compose | latest           |

PostgreSQL and Redis run via Docker — no local install needed.

## 2. Monorepo layout

```text
pharmacy-fefo/                 # repo root (pnpm workspaces)
  package.json                 # workspaces: ["backend", "frontend", "packages/*"]
  docker-compose.yml           # postgres + redis (+ mailpit for local email)
  eslint.config.mjs            # shared flat config (extended per workspace)
  .prettierrc  commitlint.config.js  .husky/
  docs/                        # specs & guides
  backend/                     # @pharmacy-fefo/backend — NestJS API (v1 focus)
  frontend/                    # @pharmacy-fefo/frontend — React UI (later phase)
  packages/
    shared/                    # @pharmacy-fefo/shared — shared types / API contracts
```

## 3. First-time setup

```bash
git clone <repo> pharmacy-fefo && cd pharmacy-fefo
docker compose up -d                         # postgres + redis
pnpm install                                 # installs ALL workspaces
cp backend/.env.example backend/.env         # then edit secrets
pnpm --filter @pharmacy-fefo/backend prisma:migrate
pnpm --filter @pharmacy-fefo/backend prisma:seed   # optional demo data
pnpm --filter @pharmacy-fefo/backend start:dev     # http://localhost:3000 ; Swagger /docs
```

> Husky hooks install automatically via the root `prepare` script on `pnpm install`.

## 4. Environment variables (`backend/.env.example`)

| Var                                        | Example                                             | Purpose                |
| ------------------------------------------ | --------------------------------------------------- | ---------------------- |
| `NODE_ENV`                                 | `development`                                       | Runtime mode           |
| `PORT`                                     | `3000`                                              | HTTP port              |
| `DATABASE_URL`                             | `postgresql://app:app@localhost:5432/pharmacy_fefo` | Prisma connection      |
| `REDIS_URL`                                | `redis://localhost:6379`                            | BullMQ + cache         |
| `JWT_ACCESS_SECRET` / `JWT_REFRESH_SECRET` | `change-me`                                         | Token signing          |
| `JWT_ACCESS_TTL` / `JWT_REFRESH_TTL`       | `15m` / `7d`                                        | Token lifetimes        |
| `MAIL_HOST` / `MAIL_PORT`                  | `localhost` / `1025`                                | SMTP (Mailpit locally) |
| `MAIL_FROM`                                | `no-reply@pharmacy-fefo.test`                       | Digest/invite sender   |
| `DIGEST_TICK_CRON`                         | `0 * * * *`                                         | Hourly scheduler tick  |

Config is schema-validated at boot; the app refuses to start on missing/invalid vars.

## 5. Scripts

Root (run across workspaces):

| Script                      | Does                                        |
| --------------------------- | ------------------------------------------- |
| `pnpm lint` / `pnpm format` | ESLint / Prettier across all workspaces     |
| `pnpm test`                 | Run each workspace's tests (`pnpm -r test`) |
| `pnpm build`                | Build all workspaces (`pnpm -r build`)      |

Backend workspace (`pnpm --filter @pharmacy-fefo/backend <script>`):

| Script                                             | Does                                 |
| -------------------------------------------------- | ------------------------------------ |
| `start:dev`                                        | Watch-mode dev server                |
| `build` / `start:prod`                             | Compile / run compiled               |
| `prisma:migrate` / `prisma:studio` / `prisma:seed` | Prisma tasks                         |
| `test` / `test:e2e` / `test:cov`                   | Jest unit / Supertest e2e / coverage |

## 6. Tooling & quality gates (Phase 4)

- **ESLint (flat config)** + **Prettier** — shared base at the root, extended per workspace.
  Plugins (house set): `typescript-eslint`, `eslint-config-prettier`, `eslint-plugin-prettier`,
  `eslint-plugin-import`, **`eslint-plugin-boundaries`** (enforces the Domain layer is
  framework-free), `eslint-plugin-sonarjs`, `eslint-plugin-security-node`.
- **Husky** `pre-commit` → **lint-staged** (`eslint --fix`, `prettier --write` on staged files).
- **Husky** `commit-msg` → **commitlint** (Conventional Commits).
- **CI (GitHub Actions):** install → lint → typecheck → unit → e2e (Postgres/Redis services) →
  build. Red blocks merge.

## 7. Testing strategy

- **Unit (priority):** FEFO engine, expiry-window math, settings validation, reorder detection.
  Each `BR-*` rule (see [BUSINESS_RULES.md](BUSINESS_RULES.md)) gets ≥ 1 test referencing its ID.
- **e2e:** signup→login, receive→dispense (multi-batch & insufficient-stock), write-off, settings
  update, alerts preview — against a disposable Postgres.

### First test to write (BR-7/8/9)

```text
given product P with batches A(exp+10d,50) B(exp+40d,50) C(expired,80) D(exp+90d,100)
when dispense 120 units
then allocations = A:50, B:50, D:20 ; C untouched ; 3 movements share one dispenseId
and  dispensing 9999 units → 409 INSUFFICIENT_STOCK with no decrements
```

## 8. Conventions

- Domain layer is framework-free (no `@nestjs/*` / Prisma under `modules/*/domain/`).
- Validate at the edge; domain methods assume valid input.
- All tenant-scoped repo calls go through the Prisma tenant extension — never a query without a
  `tenantId` filter.
- Integers for unit quantities; `Decimal` for money. No floats for stock/money.
- **Commits:** Conventional Commits, one logical change per commit. Branch off `main` for features.
- **Every change updates [CHANGELOG.md](../CHANGELOG.md)** (dated) — see [CLAUDE.md](../CLAUDE.md) §9.

## 9. Where to start reading

`backend/src/modules/inventory/` — the FEFO engine, the most important code in the project.
See [ARCHITECTURE.md](ARCHITECTURE.md) §8 for the full backend tree.
