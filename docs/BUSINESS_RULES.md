# Business Rules — pharmacy-fefo

> The behavioural contract of the system. Each rule has an ID (`BR-x`) so code, tests, and the
> API can reference it. Quantities are in **base units** unless stated. "Today" = current date in
> the tenant's configured `timezone`.

## 1. Inventory & units

- **BR-1** A `Product` defines `unitsPerPack` (≥ 1). All stock math is in base units; packs are a
  display/entry convenience. Receiving 5 packs of a product with `unitsPerPack = 100` adds 500
  base units.
- **BR-2** Dispensing may be requested in **units** or **packs**; packs are converted to units
  (`packs × unitsPerPack`) before allocation.
- **BR-3** A product's **on-hand** = Σ `quantityUnits` over its `ACTIVE` batches. `QUARANTINED`
  and `DEPLETED` batches are excluded.

## 2. Receiving (RECEIVE)

- **BR-4** Receiving creates (or tops up) a `Batch` identified by `(product, batchNumber)` with an
  `expiryDate`, `costPrice`, and optional `supplierName`, then records a `RECEIVE` movement.
- **BR-5** `expiryDate` must be **in the future** at receive time; receiving already-expired stock
  is rejected (`422`).
- **BR-6** Re-receiving the same `batchNumber` for a product **adds** to that batch only if the
  `expiryDate` matches; a mismatch is rejected (a lot number must map to one expiry).

## 3. FEFO dispensing (DISPENSE) — the core

- **BR-7 (FEFO order)** Allocation always consumes batches in ascending `expiryDate`, breaking
  ties by ascending `receivedAt`, then `id`.
- **BR-8 (block expired)** Only `ACTIVE` batches with `expiryDate >= today` are eligible. Expired
  or quarantined batches are **never** dispensed. This is strict — there is **no override** in v1.
- **BR-9 (no oversell)** If eligible on-hand < requested quantity, the entire dispense is rejected
  with `409 InsufficientStock` (atomic — nothing is decremented).
- **BR-10 (multi-batch)** A single dispense may span multiple batches; each consumed batch yields
  one `DISPENSE` movement, all sharing a `dispenseId` correlation id.
- **BR-11 (atomicity & concurrency)** Dispense runs in a serializable/locking transaction
  (`SELECT … FOR UPDATE`) so concurrent dispenses cannot oversell a batch.
- **BR-12 (depletion)** A batch reaching `quantityUnits = 0` transitions to `DEPLETED`.
- **BR-13 (inactive products)** A product with `isActive = false` cannot be dispensed (`409`).

### Worked example

Product P, request **120 units**. Batches: A(exp 2026-07-01, 50), B(exp 2026-08-01, 50),
C(exp 2026-06-10 — **expired today**, 80), D(exp 2026-09-01, 100).
→ C is excluded (expired). Allocate A:50 → B:50 → D:20. Result: A depleted, B depleted,
D=80. Three `DISPENSE` movements, one `dispenseId`. ✔

## 4. Expiry handling

- **BR-14 (near-expiry windows)** A batch is "near expiry" when
  `0 <= (expiryDate − today) <= T` for any configured threshold `T` in
  `settings.nearExpiryThresholdsDays` (default `[90,60,30]`).
- **BR-15 (auto-quarantine)** If `settings.autoQuarantineExpired = true`, the daily scan moves
  batches with `expiryDate < today` and `quantityUnits > 0` to `QUARANTINED` (removing them from
  on-hand and dispensing). This writes an audit entry; no stock is destroyed.
- **BR-16 (write-off, WRITE_OFF)** Removing expired/damaged stock requires a `WRITE_OFF` movement
  with a non-empty `reason`. Allowed on `ACTIVE` or `QUARANTINED` batches. Decrements quantity;
  zero → `DEPLETED`.

## 5. Reorder / low stock

- **BR-17** Each product has a `reorderPoint` (base units, default from settings if unset).
- **BR-18** A product is "low stock" when on-hand `<= reorderPoint` and `settings.lowStockEnabled`.
- **BR-19** v1 raises an **alert only** — no purchase order is generated (purchasing is out of
  scope).

## 6. Alerts & daily digest

- **BR-20 (cadence)** Once per day per tenant, at `settings.digestSendHour` in the tenant's
  `timezone`, the system compiles near-expiry (BR-14) + low-stock (BR-18) findings.
- **BR-21 (delivery)** The digest is delivered via **email** to all `ADMIN` and `MANAGER` users
  **and** as in-app `Notification` records (`NEAR_EXPIRY`, `LOW_STOCK`).
- **BR-22 (empty digest)** If there are no findings, no email is sent (no-noise), but the run is
  logged.
- **BR-23 (on-demand preview)** Managers/Admins can request the current findings on demand
  (`GET /alerts/preview`) without waiting for the digest.
- **BR-24 (SLA)** A due digest is delivered within its scheduled hour. See [SLA.md](SLA.md).

## 7. Settings

- **BR-25** Settings are **per tenant**, editable by `ADMIN` only, with the defaults in
  [DOMAIN_MODEL.md](DOMAIN_MODEL.md) §TenantSettings.
- **BR-26** `nearExpiryThresholdsDays` must be a non-empty list of positive integers; stored
  sorted descending. `digestSendHour ∈ [0,23]`; `timezone` must be a valid IANA zone.
- **BR-27** Changing settings takes effect on the **next** scheduled run; it never retro-sends.
- **BR-28** Every settings change is audited (before→after).

## 8. Roles & permissions

| Capability                            | ADMIN | MANAGER | PHARMACIST |
| ------------------------------------- | :---: | :-----: | :--------: |
| Sign up pharmacy / own billing        |   ✔   |    —    |     —      |
| Invite & manage users                 |   ✔   |    —    |     —      |
| Edit tenant settings                  |   ✔   |    —    |     —      |
| Create/edit products & reorder points |   ✔   |    ✔    |     —      |
| Receive stock (RECEIVE)               |   ✔   |    ✔    |     ✔      |
| Dispense (DISPENSE / FEFO)            |   ✔   |    ✔    |     ✔      |
| Write-off (WRITE_OFF)                 |   ✔   |    ✔    |     —      |
| View stock, batches, movements        |   ✔   |    ✔    |     ✔      |
| View alerts / digest / notifications  |   ✔   |    ✔    |     ✔      |
| View audit log                        |   ✔   |    ✔    |     —      |

> Rationale: pharmacists do the operational receive/dispense; destructive (write-off) and
> configuration actions are gated to manager/admin. Adjustable later via settings.

## 9. Audit

- **BR-29** Every mutating action (receive, dispense, write-off, quarantine, product/setting/user
  change) writes an `AuditLog` entry with actor, action, entity, and before→after snapshots.
- **BR-30** Audit entries are append-only and retained per [SLA.md](SLA.md) (2 years).

## 10. Validation & errors (summary)

| Condition                      | Status | Code                                 |
| ------------------------------ | ------ | ------------------------------------ |
| Expired stock on receive       | 422    | `EXPIRY_IN_PAST`                     |
| Batch number / expiry mismatch | 422    | `BATCH_EXPIRY_CONFLICT`              |
| Dispense > eligible on-hand    | 409    | `INSUFFICIENT_STOCK`                 |
| Dispense inactive product      | 409    | `PRODUCT_INACTIVE`                   |
| Write-off without reason       | 422    | `REASON_REQUIRED`                    |
| Cross-tenant access attempt    | 404    | `NOT_FOUND` (never reveal existence) |
| Invalid setting value          | 422    | `INVALID_SETTING`                    |

Full request/response shapes live in [API.md](API.md) and [OPENAPI.yaml](OPENAPI.yaml).
