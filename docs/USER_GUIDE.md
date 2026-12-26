# User Guide — pharmacy-fefo

> Task-oriented guide for the three roles. v1 is **API-first** (no UI yet), so each task lists the
> action and the endpoint behind it — usable from Swagger (`/docs`), a REST client, or a future UI.
> Rules referenced as `BR-x`: [BUSINESS_RULES.md](BUSINESS_RULES.md). Endpoints: [API.md](API.md).

## Roles at a glance

| Role           | Who                              | Can do                                                     |
| -------------- | -------------------------------- | ---------------------------------------------------------- |
| **Admin**      | Pharmacy owner/manager-in-charge | Everything: users, settings, catalog, stock, alerts, audit |
| **Manager**    | Shift/inventory manager          | Catalog, receive, dispense, **write-off**, alerts, audit   |
| **Pharmacist** | Counter staff                    | Receive, **dispense (FEFO)**, view stock & notifications   |

Full capability matrix: [BUSINESS_RULES.md](BUSINESS_RULES.md) §8.

---

## Getting started (Admin)

### 1. Register your pharmacy

`POST /auth/signup` with pharmacy name, your name, email, password. You become the **Admin** and
receive access + refresh tokens. (One signup = one tenant; your data is fully isolated.)

### 2. Configure settings — `PATCH /settings`

Tune how the system watches your stock:

- **Near-expiry windows** (`nearExpiryThresholdsDays`, default 90/60/30) — how many days ahead to
  start warning.
- **Digest time + timezone** (`digestSendHour`, `timezone`, e.g. `Africa/Cairo`) — when your daily
  summary arrives.
- **Auto-quarantine expired** (on by default) — expired stock is automatically pulled from
  dispensing.
- **Low-stock alerts** on/off.

### 3. Invite your team — `POST /invites`

Enter each person's email and role (`MANAGER` or `PHARMACIST`). They get an invite link and set
their own password via `POST /invites/accept`. Manage people later with `GET /users` /
`PATCH /users/:id`.

---

## Daily work (Pharmacist)

### Dispense medicine — `POST /dispense`

Send `{ productId, quantity, unit }` where `unit` is `UNIT` or `PACK`. The system **automatically
picks the batch expiring soonest** (FEFO) and may split across batches. You'll get back exactly
which batches/quantities were used.

- You **cannot** dispense expired stock — it's blocked by design (BR-8).
- If there isn't enough non-expired stock, the request is refused (`409`) and **nothing** changes
  (BR-9) — restock, then retry.

### Receive a delivery — `POST /products/:id/batches`

For each delivered lot, enter `batchNumber`, `expiryDate`, quantity (`UNIT` or `PACK`), and
optionally cost & supplier. Each receipt is tracked as its own dated batch so FEFO and expiry
alerts work (BR-4). You can't receive already-expired stock (BR-5).

### Check stock & alerts

- `GET /inventory` — on-hand per product; filter `?lowStock=true` or `?nearExpiry=true`.
- `GET /products/:id/batches` — every lot with its expiry and status.
- `GET /notifications?unread=true` — your near-expiry / low-stock notices; mark read with
  `POST /notifications/:id/read`.

---

## Stock management (Manager / Admin)

### Manage the catalogue

- Add a product: `POST /products` — set `unitsPerPack` (e.g. box of 100) and `reorderPoint` (the
  low-stock trigger, in units).
- Update or deactivate: `PATCH /products/:id` (`isActive: false` hides it from dispensing).

### Handle near-expiry & expired stock

- The **daily digest** (email + in-app) lists what's nearing expiry and what's low — delivered at
  your configured hour (BR-20/21).
- Need it now? `GET /alerts/preview`.
- Remove expired/damaged lots: `POST /write-offs` with `{ batchId, quantityUnits, reason }` — a
  reason is required and the action is audited (BR-16).

### Review history

- `GET /movements` — the full stock ledger (receive/dispense/write-off); filter by product, type,
  or `dispenseId`.
- `GET /audit` — who did what, with before→after values (Admin/Manager).

---

## How the daily digest works (everyone)

Once a day at your pharmacy's chosen hour, the system checks every batch and product and sends
Admins & Managers a summary of:

- **Near expiry** — batches inside your warning windows, with days remaining.
- **Low stock** — products at or below their reorder point.

It also creates in-app notifications. If there's nothing to report, you get no email (no noise).
See the SLA for timing guarantees: [SLA.md](SLA.md) §4.

---

## Glossary

| Term              | Meaning                                                                  |
| ----------------- | ------------------------------------------------------------------------ |
| **Batch / lot**   | A specific delivery of a product with one expiry date.                   |
| **FEFO**          | First-Expiry-First-Out — always use the soonest-expiring stock first.    |
| **Base unit**     | The smallest dispensable unit (e.g. one tablet); packs convert to units. |
| **Reorder point** | On-hand level at/below which a product is flagged low-stock.             |
| **Quarantine**    | Expired stock automatically set aside so it can't be dispensed.          |
| **Write-off**     | Permanently removing stock (expired/damaged) with a recorded reason.     |
| **Digest**        | The once-a-day email + in-app summary of expiry and stock alerts.        |
| **Tenant**        | Your pharmacy — your isolated data space in the system.                  |
