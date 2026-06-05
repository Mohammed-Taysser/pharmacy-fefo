# CLAUDE.md — pharmacy-fefo

Rules for working in this repo. Read before making changes. This file is normative; the detailed
"why" lives in [docs/](docs/). When a rule here conflicts with older notes, this file and
[docs/DISCOVERY.md](docs/DISCOVERY.md) (the decision log) win.

## 0. What this project is

Multi-tenant SaaS **pharmacy stock & dispensing** system. Core = batch/lot inventory with strict
**First-Expiry-First-Out (FEFO)** dispensing, expiry & low-stock alerting, per-tenant settings.
Source of truth for scope & decisions: **[docs/DISCOVERY.md](docs/DISCOVERY.md)** and
**[docs/BUSINESS_RULES.md](docs/BUSINESS_RULES.md)**.

## 1. Workflow rules (how we work here)

1. **Docs-first.** No production code until the relevant spec in `docs/` exists and is reviewed.
   If a change needs a new decision, record it in DISCOVERY §9 decision log first.
2. **Phases are tracked.** Every unit of work belongs to a phase in
   [CHANGELOG.md](CHANGELOG.md). Update the changelog (with a date) as part of the change.
3. **One change = one commit — but never commit automatically.** Claude **prepares** the
   **Conventional Commit** message (enforced by commitlint) and the **user runs the commit** after
   verifying things work. **Never** add a `Co-Authored-By:` line or any AI/tool attribution trailer.
4. **Keep docs in sync.** If behaviour changes, update the matching doc in the same commit/PR.

## 2. Repository shape — MONOREPO (pnpm workspaces)

```text
pharmacy-fefo/              # repo root
  package.json             # root scripts + dev tooling
  pnpm-workspace.yaml      # workspaces: backend, frontend, packages/*
  docker-compose.yml       # postgres + redis (+ mailpit)
  .husky/                  # pre-commit, commit-msg
  commitlint.config.js     # Conventional Commits
  eslint.config.mjs        # shared flat config (extended per workspace)
  .prettierrc
  docs/                    # all specs & guides (source of truth)
  backend/                 # NestJS API  ← v1 focus
  frontend/                # React UI    ← later phase, same repo
  packages/
    shared/                # @pharmacy-fefo/shared — shared types / API contracts
```

- **Both API and UI live in this one repo.** "API-first" = build `backend/` first; `frontend/`
  is scaffolded in a later phase but belongs to the monorepo from the start.
- Package manager: **pnpm** (workspaces) via `pnpm-workspace.yaml`, matching the foody repo.
- Cross-workspace deps use the **`workspace:`** protocol; shared types go in `packages/shared`.

## 3. Tech stack (don't swap without a decision-log entry)

NestJS · TypeScript · PostgreSQL + Prisma · Redis + BullMQ · JWT (access+refresh, argon2) ·
class-validator + class-transformer · OpenAPI via `@nestjs/swagger` · Jest + Supertest. UI (later):
React + Tailwind. See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

## 4. Architecture rules

1. **Layering per module:** Presentation → Application → Domain → Infrastructure. The **Domain
   layer is framework-free** — no `@nestjs/*` or Prisma imports under `modules/*/domain/`.
   Enforce with `eslint-plugin-boundaries`.
2. **Tenant isolation is mandatory.** Every tenant-scoped query is filtered by `tenantId` via the
   Prisma tenant extension — never hand-write a query without it. Uniqueness is always
   `(tenantId, …)`. Cross-tenant access returns `404`.
3. **The ledger is the truth.** `StockMovement` rows are immutable (never update/delete).
   Corrections happen via new movements (`WRITE_OFF`), not edits.
4. **Settings-driven, not hardcoded.** Thresholds, digest time, timezone, quarantine, etc. are
   per-tenant `TenantSettings`. Add new tunables there, not as constants.

## 5. Business invariants (must always hold — see BR-IDs)

- **FEFO strict:** dispense earliest-expiry first; **expired/quarantined stock is never
  dispensable**; no override in v1 (BR-7, BR-8).
- **No oversell:** dispense is atomic under row locks; insufficient stock → `409`, zero mutation
  (BR-9, BR-11).
- **Non-negative stock**; batch hits 0 → `DEPLETED` (BR-12).
- **Full audit:** every mutation writes an `AuditLog` (who/when/before→after) (BR-29).

Every `BR-*` rule should have at least one test that references its ID.

## 6. Coding conventions

- Quantities are **integers in base units**; money is `Decimal` (never floats for stock/money).
- Validate at the edge (`ValidationPipe`, whitelist + transform); domain methods assume valid input.
- Errors use the problem shape `{ statusCode, code, message, details? }` (see docs/API.md).
- Structured logging (`pino`) with `requestId` + `tenantId`; **no PII/secrets in logs**.
- English strings, **i18n-ready** (don't hardcode user-facing copy where a message catalog fits).

## 7. Tooling & quality gates

- **ESLint (flat config) + Prettier**; plugins incl. `boundaries`, `import`, `sonarjs`,
  `security-node` (house set). `eslint-config-prettier` to avoid conflicts.
- **Husky** `pre-commit` → `lint-staged` (eslint --fix, prettier --write).
- **Husky** `commit-msg` → **commitlint** (Conventional Commits).
- **CI (GitHub Actions):** install → lint → typecheck → unit → e2e (Postgres+Redis services) →
  build. Red blocks merge.
- Tests: Jest + Supertest. Prioritise the FEFO engine, expiry math, settings, reorder.

## 8. Commit message format

`type(scope): summary` — e.g. `feat(inventory): add FEFO dispense engine`,
`docs(spec): add SLA targets`, `chore(ci): add lint workflow`. Types: feat, fix, docs, chore,
refactor, test, perf, build, ci. Reference `BR-*` in the body when implementing a rule.

**No trailers, ever:** never append `Co-Authored-By` or any AI/tool attribution. Claude only
**prepares** the message; the **user** runs `git commit` once satisfied — Claude never commits.

## 9. Definition of done (per change)

Code + tests pass · lint/format clean · docs updated · CHANGELOG.md entry added (dated) ·
**Conventional Commit message prepared for the user to commit** · business invariants (§5) preserved.
