# Future Discussions / Parking Lot

Topics we deliberately postponed — captured with context so we can revisit without
re-deriving. These are **not commitments**, just "remember to think about this."

---

## 1. JWT revocation strategy — evolution options

**Status:** Current design = server-side **`RefreshToken` table** (per-session rotation +
revocation). Decided 2026-06-05 (see [DISCOVERY.md](DISCOVERY.md) §9 "JWT revocation").
Raised while building Phase 6 auth.

### Current — server-side refresh-token store (what we have)

- One `RefreshToken` row per issued token (`tokenHash`, `expiresAt`, `revokedAt`).
- Rotation on refresh (revoke old → issue new) enables reuse detection.
- Supports **per-device logout** and "log out everywhere" (one `updateMany`).
- **This is the same idea as Django SimpleJWT's token blacklist** (the "how djangorest
  blacklist works" reference): SimpleJWT keeps `OutstandingToken` (every issued refresh
  token) + `BlacklistedToken` (revoked ones), with `BLACKLIST_AFTER_ROTATION` to kill
  rotated tokens. We collapse those two tables into one with a `revokedAt` column.
- Trade-off: a row + lookup per refresh (cheap — refresh is infrequent; **access**
  verification stays fully stateless).

### Option A — Token versioning

- One `tokenVersion` integer per user, embedded as a token claim; bump it to invalidate
  **all** of that user's tokens at once.
- **Pros:** tiny storage (one int), no token table, ideal for stateless scale.
- **Cons:** coarse — **no per-device logout**; to revoke _access_ tokens instantly you must
  check the version **per request** (a DB read per request, which defeats stateless JWT);
  otherwise access tokens live until their TTL.
- Source: [Token Versioning — Dev Genius](https://medium.com/@mshuecodev/token-versioning-a-simple-way-to-manage-jwt-access-and-refresh-token-44b0b2bcd26c).

### Option B — Hybrid (table + `tokenVersion`)

- Keep the table for per-session control; add `tokenVersion` **checked at refresh** (no
  per-request cost), bumped on password-change / role-change / logout-all.
- **Pros:** per-session control _and_ cheap force-invalidation. **Cons:** two mechanisms.

### When to revisit

- Moving to a stateless / multi-region deploy, or wanting to drop the DB token store entirely.
- Adding **password-reset** or **"force re-login"** flows → Option B's `tokenVersion`
  (checked at refresh) becomes a clean, low-cost add on top of today's table.

**References:** [JWT Lifecycle (Skycloak)](https://skycloak.io/blog/jwt-token-lifecycle-management-expiration-refresh-revocation-strategies/) ·
[JWT Revocation (OneUptime)](https://oneuptime.com/blog/post/2026-02-02-jwt-revocation/view) ·
[JWT Blacklist (SuperTokens)](https://supertokens.com/blog/revoking-access-with-a-jwt-blacklist) ·
Django REST `rest_framework_simplejwt.token_blacklist`.

---

## 2. NestJS plugins & ecosystem packages worth adopting

Triggered by the `@nestjs/swagger` CLI plugin we enabled (auto-generates OpenAPI metadata
from DTOs at compile time). Two senses of "plugin" in NestJS:

### a) Nest CLI compile-time plugins (TypeScript transformers)

Configured in `nest-cli.json` → `compilerOptions.plugins`; run during `nest build` / `nest start`
(**not** under plain `ts-node`).

- **`@nestjs/swagger`** ✅ enabled — DTO schemas + required/types from class-validator, JSDoc as
  descriptions, no `@ApiProperty` boilerplate. Caveat: needs `nest build`/`nest start`; won't run
  under a `ts-node`/`tsx` dev runner (then schemas are empty unless you add `@ApiProperty`).

### b) Nest modules/packages we'll likely want (by phase)

- **`@nestjs/schedule`** — cron/intervals → the **daily digest scheduler** (Phase 8).
- **`@nestjs/bullmq`** — BullMQ queues → expiry/low-stock alerts + email jobs (Phase 8).
- **`nestjs-cls`** — hardened AsyncLocalStorage context. We hand-rolled `TenantContextService`;
  swap to this if ALS propagation ever proves fiddly (handles middleware/interceptor edges).
- **`nestjs-pino`** — structured request logging with requestId + tenantId (ARCHITECTURE/SLA).
- **`@nestjs/throttler`** — rate limiting (login/signup brute-force; SLA §7).
- **`@nestjs/event-emitter`** — in-process domain events (e.g. `BatchQuarantined` → notification);
  fits the DDD leanings.
- **`@nestjs/cache-manager`** — cache hot reads (catalog/settings) on Redis.
- **SWC builder** (`nest start -b swc`) — much faster builds if tsc dev feels slow.

### When to revisit

- **Phase 8** forces `@nestjs/schedule` + `@nestjs/bullmq` (digest + queues).
- Revisit **`nestjs-cls`** only if the hand-rolled tenant ALS shows propagation bugs.
- `throttler` + `pino` are quick wins before any real deployment.
