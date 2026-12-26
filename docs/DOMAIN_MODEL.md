# Domain Model — pharmacy-fefo

> Quantities are stored in **base units** (the smallest dispensable unit). Packs are a
> presentation/receiving convenience converted via `Product.unitsPerPack`. See
> [BUSINESS_RULES.md](BUSINESS_RULES.md) for the rules that act on this model.

## 1. ERD

```mermaid
erDiagram
  TENANT ||--o{ USER : has
  TENANT ||--o{ INVITE : has
  TENANT ||--|| TENANT_SETTINGS : has
  TENANT ||--o{ PRODUCT : owns
  TENANT ||--o{ BATCH : owns
  TENANT ||--o{ STOCK_MOVEMENT : owns
  TENANT ||--o{ NOTIFICATION : owns
  TENANT ||--o{ AUDIT_LOG : owns
  PRODUCT ||--o{ BATCH : "stocked as"
  BATCH ||--o{ STOCK_MOVEMENT : "affected by"
  PRODUCT ||--o{ STOCK_MOVEMENT : "of"
  USER ||--o{ STOCK_MOVEMENT : "performed by"
  USER ||--o{ NOTIFICATION : "addressed to"
  USER ||--o{ AUDIT_LOG : "actor"
```

## 2. Entities

### Tenant

A pharmacy. The isolation boundary.

| Field     | Type     | Notes                   |
| --------- | -------- | ----------------------- |
| id        | uuid     | PK                      |
| name      | string   | Pharmacy name           |
| slug      | string   | Unique, URL-safe        |
| status    | enum     | `ACTIVE` \| `SUSPENDED` |
| createdAt | datetime |                         |

### User

| Field        | Type     | Notes                                |
| ------------ | -------- | ------------------------------------ |
| id           | uuid     | PK                                   |
| tenantId     | uuid     | FK → Tenant                          |
| email        | string   | Unique **per tenant**                |
| passwordHash | string   | argon2                               |
| fullName     | string   |                                      |
| role         | enum     | `ADMIN` \| `MANAGER` \| `PHARMACIST` |
| status       | enum     | `ACTIVE` \| `INVITED` \| `DISABLED`  |
| createdAt    | datetime |                                      |

### Invite

| Field      | Type      | Notes               |
| ---------- | --------- | ------------------- |
| id         | uuid      | PK                  |
| tenantId   | uuid      | FK                  |
| email      | string    | Invitee             |
| role       | enum      | Role to grant       |
| tokenHash  | string    | Single-use, hashed  |
| expiresAt  | datetime  | Default 7 days      |
| acceptedAt | datetime? | Null until accepted |

### TenantSettings (one row per tenant; extensible)

| Field                    | Type          | Default      | Notes                                      |
| ------------------------ | ------------- | ------------ | ------------------------------------------ |
| tenantId                 | uuid          |              | PK + FK                                    |
| nearExpiryThresholdsDays | int[]         | `[90,60,30]` | Windows that trigger near-expiry alerts    |
| lowStockEnabled          | bool          | `true`       | Toggle low-stock alerts                    |
| digestSendHour           | int (0–23)    | `8`          | Hour (tenant-local) to send daily digest   |
| timezone                 | string (IANA) | `UTC`        | e.g. `Africa/Cairo`                        |
| autoQuarantineExpired    | bool          | `true`       | Auto-move expired batches to `QUARANTINED` |
| _(future settings)_      |               |              | Add columns/keys without breaking the API  |

### Product

| Field        | Type    | Notes                                                                |
| ------------ | ------- | -------------------------------------------------------------------- |
| id           | uuid    | PK                                                                   |
| tenantId     | uuid    | FK                                                                   |
| name         | string  | Brand/trade name                                                     |
| genericName  | string? | INN                                                                  |
| brand        | string? | Manufacturer/brand                                                   |
| form         | enum    | `TABLET`\|`CAPSULE`\|`SYRUP`\|`INJECTION`\|`CREAM`\|`DROPS`\|`OTHER` |
| strength     | string? | e.g. `500mg`                                                         |
| barcode      | string? | Unique per tenant when present                                       |
| atcCode      | string? | Optional classification                                              |
| unitsPerPack | int     | ≥ 1; base-unit conversion                                            |
| reorderPoint | int     | Low-stock threshold in **base units**                                |
| isActive     | bool    | Soft-disable from dispensing                                         |

### Batch (lot)

| Field         | Type     | Notes                                        |
| ------------- | -------- | -------------------------------------------- |
| id            | uuid     | PK                                           |
| tenantId      | uuid     | FK                                           |
| productId     | uuid     | FK → Product                                 |
| batchNumber   | string   | Supplier lot no. (unique per product+tenant) |
| expiryDate    | date     | Drives FEFO + expiry alerts                  |
| quantityUnits | int      | On-hand in base units (≥ 0)                  |
| costPrice     | decimal  | Per base unit; inventory valuation only      |
| supplierName  | string?  |                                              |
| receivedAt    | datetime | FEFO tie-breaker                             |
| status        | enum     | `ACTIVE`\|`QUARANTINED`\|`DEPLETED`          |

### StockMovement (immutable ledger)

| Field         | Type     | Notes                                  |
| ------------- | -------- | -------------------------------------- |
| id            | uuid     | PK                                     |
| tenantId      | uuid     | FK                                     |
| productId     | uuid     | FK                                     |
| batchId       | uuid     | FK (the specific lot affected)         |
| type          | enum     | `RECEIVE`\|`DISPENSE`\|`WRITE_OFF`     |
| quantityUnits | int      | Always positive; `type` gives the sign |
| reason        | string?  | Required for `WRITE_OFF`               |
| actorUserId   | uuid     | Who performed it                       |
| createdAt     | datetime |                                        |

> One dispense of N units may consume several batches → **several** `DISPENSE` rows sharing a
> correlation id (`dispenseId`) so the operation is reconstructable.

### Notification (in-app)

| Field     | Type      | Notes                                |
| --------- | --------- | ------------------------------------ |
| id        | uuid      | PK                                   |
| tenantId  | uuid      | FK                                   |
| userId    | uuid      | Recipient                            |
| type      | enum      | `NEAR_EXPIRY`\|`LOW_STOCK`\|`SYSTEM` |
| title     | string    |                                      |
| body      | string    |                                      |
| data      | json      | Structured payload (e.g. productIds) |
| readAt    | datetime? | Null = unread                        |
| createdAt | datetime  |                                      |

### AuditLog (append-only)

| Field       | Type     | Notes                                        |
| ----------- | -------- | -------------------------------------------- |
| id          | uuid     | PK                                           |
| tenantId    | uuid     | FK                                           |
| actorUserId | uuid?    | Null for system actions                      |
| action      | string   | e.g. `inventory.dispense`, `settings.update` |
| entityType  | string   | e.g. `Batch`                                 |
| entityId    | string   |                                              |
| before      | json?    | Snapshot before                              |
| after       | json?    | Snapshot after                               |
| createdAt   | datetime |                                              |

## 3. Enumerations

- **Role:** `ADMIN`, `MANAGER`, `PHARMACIST`
- **ProductForm:** `TABLET`, `CAPSULE`, `SYRUP`, `INJECTION`, `CREAM`, `DROPS`, `OTHER`
- **BatchStatus:** `ACTIVE`, `QUARANTINED`, `DEPLETED`
- **MovementType:** `RECEIVE`, `DISPENSE`, `WRITE_OFF`
- **NotificationType:** `NEAR_EXPIRY`, `LOW_STOCK`, `SYSTEM`

## 4. Key invariants

1. **Tenant scoping** — every non-Tenant entity carries `tenantId`; all uniqueness is
   `(tenantId, …)` scoped.
2. **Non-negative stock** — `Batch.quantityUnits >= 0` at all times; dispense cannot drive it
   below zero (enforced in a locking transaction).
3. **Derived on-hand** — a product's on-hand = Σ `quantityUnits` of its `ACTIVE` batches.
4. **Ledger integrity** — `StockMovement` rows are never updated or deleted; corrections happen
   via new movements (`WRITE_OFF`) or, post-v1, an `ADJUST` type.
5. **No dispensing expired/quarantined stock** — only `ACTIVE` batches with `expiryDate >= today`
   are dispensable.
6. **Batch depletion** — when `quantityUnits` hits 0, `status → DEPLETED`.

## 5. Prisma sketch (illustrative — not final)

```prisma
model Batch {
  id            String      @id @default(uuid())
  tenantId      String
  productId     String
  batchNumber   String
  expiryDate    DateTime    @db.Date
  quantityUnits Int
  costPrice     Decimal     @db.Decimal(12, 2)
  supplierName  String?
  receivedAt    DateTime    @default(now())
  status        BatchStatus @default(ACTIVE)

  product   Product         @relation(fields: [productId], references: [id])
  movements StockMovement[]

  @@unique([tenantId, productId, batchNumber])
  @@index([tenantId, productId, status, expiryDate]) // FEFO query
}
```
