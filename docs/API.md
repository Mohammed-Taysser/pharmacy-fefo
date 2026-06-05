# API Reference — pharmacy-fefo

> REST, JSON, tenant-scoped. Base path `/api/v1`. Interactive docs at `/docs` (Swagger) once the
> app runs. Machine-readable contract: [OPENAPI.yaml](OPENAPI.yaml). Rules referenced as `BR-x`
> are defined in [BUSINESS_RULES.md](BUSINESS_RULES.md).

## Conventions

- **Auth:** `Authorization: Bearer <accessToken>` on everything except signup/login/refresh and
  `GET /health`. The token carries `tenantId` + `role`; the server scopes all data to that tenant.
- **Roles:** endpoints note the minimum role. See the matrix in [BUSINESS_RULES.md](BUSINESS_RULES.md) §8.
- **Errors:** problem-style body `{ statusCode, code, message, details? }`. Cross-tenant access
  returns `404`.
- **Pagination:** list endpoints accept `?page` (1-based) & `?limit` (default 20, max 100) and
  return `{ data, page, limit, total }`.
- **Idempotency:** `POST /dispense` and `POST /write-offs` accept an `Idempotency-Key` header.

---

## Auth & onboarding

| Method | Path            | Role   | Description                                                                   |
| ------ | --------------- | ------ | ----------------------------------------------------------------------------- |
| POST   | `/auth/signup`  | public | Create a **tenant** + first **ADMIN** user (BR self-service). Returns tokens. |
| POST   | `/auth/login`   | public | Email + password → access + refresh tokens.                                   |
| POST   | `/auth/refresh` | public | Exchange a valid refresh token for a new pair (rotation).                     |
| POST   | `/auth/logout`  | any    | Revoke the current refresh token.                                             |
| GET    | `/auth/me`      | any    | Current user + tenant + role.                                                 |

## Users & invites

| Method | Path              | Role   | Description                                       |
| ------ | ----------------- | ------ | ------------------------------------------------- |
| POST   | `/invites`        | ADMIN  | Invite a user (email + role). Sends invite email. |
| POST   | `/invites/accept` | public | Accept via token → sets password, activates user. |
| GET    | `/users`          | ADMIN  | List tenant users.                                |
| PATCH  | `/users/:id`      | ADMIN  | Change role/status (cannot disable last admin).   |

> Invites are single-use, hashed and expire after 7 days. `ADMIN` cannot be invited (promote an
> existing user instead). `POST /invites/accept` takes `{ token, fullName, password }` and returns a
> token pair + `tenantSlug` (auto-login). Until `MailModule` ships, `POST /invites` returns the raw
> token in its response so the link can be delivered manually; only the hash is stored.

## Settings

| Method | Path        | Role           | Description                                                           |
| ------ | ----------- | -------------- | --------------------------------------------------------------------- |
| GET    | `/settings` | ADMIN, MANAGER | Read tenant settings.                                                 |
| PATCH  | `/settings` | ADMIN          | Update thresholds, digest hour, timezone, quarantine flag (BR-25–28). |

## Catalog (products)

| Method | Path            | Role    | Description                                              |
| ------ | --------------- | ------- | -------------------------------------------------------- |
| POST   | `/products`     | MANAGER | Create a product (incl. `unitsPerPack`, `reorderPoint`). |
| GET    | `/products`     | any     | List/search products (`?q`, `?isActive`).                |
| GET    | `/products/:id` | any     | Product detail + current on-hand.                        |
| PATCH  | `/products/:id` | MANAGER | Update fields / reorder point / `isActive`.              |

## Inventory (batches & movements)

| Method | Path                    | Role       | Description                                                                  |
| ------ | ----------------------- | ---------- | ---------------------------------------------------------------------------- |
| POST   | `/products/:id/batches` | PHARMACIST | **Receive** stock as a dated batch (BR-4–6). Body in packs or units.         |
| GET    | `/products/:id/batches` | any        | List batches for a product (status, expiry).                                 |
| GET    | `/inventory`            | any        | On-hand per product; filters `?lowStock=true`, `?nearExpiry=true`.           |
| POST   | `/dispense`             | PHARMACIST | **FEFO dispense** `{ productId, quantity, unit: "UNIT"\|"PACK" }` (BR-7–13). |
| POST   | `/write-offs`           | MANAGER    | Write off a batch `{ batchId, quantityUnits, reason }` (BR-16).              |
| GET    | `/movements`            | any        | Ledger query (`?productId`, `?type`, `?dispenseId`, date range).             |

### `POST /dispense` — response (200)

```json
{
  "dispenseId": "f1c2...",
  "productId": "a9b8...",
  "requestedUnits": 120,
  "allocations": [
    {
      "batchId": "A...",
      "batchNumber": "L-2207",
      "expiryDate": "2026-07-01",
      "units": 50
    },
    {
      "batchId": "B...",
      "batchNumber": "L-2208",
      "expiryDate": "2026-08-01",
      "units": 50
    },
    {
      "batchId": "D...",
      "batchNumber": "L-2209",
      "expiryDate": "2026-09-01",
      "units": 20
    }
  ]
}
```

Errors: `409 INSUFFICIENT_STOCK`, `409 PRODUCT_INACTIVE`.

## Alerts & notifications

| Method | Path                      | Role           | Description                                         |
| ------ | ------------------------- | -------------- | --------------------------------------------------- |
| GET    | `/alerts/preview`         | ADMIN, MANAGER | On-demand near-expiry + low-stock findings (BR-23). |
| GET    | `/notifications`          | any            | List own notifications (`?unread=true`).            |
| POST   | `/notifications/:id/read` | any            | Mark one read.                                      |
| POST   | `/notifications/read-all` | any            | Mark all read.                                      |

## Audit

| Method | Path     | Role           | Description                                                             |
| ------ | -------- | -------------- | ----------------------------------------------------------------------- |
| GET    | `/audit` | ADMIN, MANAGER | Query audit log (`?action`, `?entityType`, `?actorUserId`, date range). |

## System

| Method | Path      | Role   | Description                          |
| ------ | --------- | ------ | ------------------------------------ |
| GET    | `/health` | public | Liveness/readiness incl. DB + Redis. |

---

## Status code summary

| Code      | Meaning                                                              |
| --------- | -------------------------------------------------------------------- |
| 200 / 201 | Success                                                              |
| 400       | Malformed request                                                    |
| 401       | Missing/invalid token                                                |
| 403       | Authenticated but role not permitted                                 |
| 404       | Not found / cross-tenant                                             |
| 409       | Conflict (insufficient stock, inactive product)                      |
| 422       | Validation/business-rule violation (expiry in past, missing reason…) |
| 429       | Rate limited (if enabled)                                            |
