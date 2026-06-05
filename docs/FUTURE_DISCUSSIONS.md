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
