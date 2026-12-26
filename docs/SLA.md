# Service Levels & Non-Functional Targets — pharmacy-fefo

> **Context:** this is a portfolio/learning project. Targets below are **best-effort and
> documented**, not contractually guaranteed. They exist to drive design decisions (indexing,
> queue retries, timeouts) and to be honest about gaps. Confirmed scale: see [DISCOVERY §10.4](DISCOVERY.md).

## 1. Capacity assumptions (per tenant)

| Dimension          | Planning figure |
| ------------------ | --------------- |
| Products           | ~2,000–5,000    |
| Active batches     | ~20,000         |
| Dispenses / day    | ~500            |
| Concurrent users   | ~10             |
| Tenants (platform) | low hundreds    |

These sizes fit comfortably in PostgreSQL with the indexes in [DOMAIN_MODEL.md](DOMAIN_MODEL.md);
no sharding or partitioning is needed for v1.

## 2. Availability

| Item                | Target                                                              |
| ------------------- | ------------------------------------------------------------------- |
| Availability        | Best-effort (single instance). No HA/multi-AZ in v1.                |
| Planned maintenance | Ad-hoc; no maintenance window commitment.                           |
| Health endpoint     | `GET /health` returns DB + Redis status for external uptime checks. |

## 3. Latency (API)

| Class                                 | Target (p95) |
| ------------------------------------- | ------------ |
| Reads (lists, stock, batches)         | < 300 ms     |
| Writes (receive, dispense, write-off) | < 500 ms     |
| Auth (login/refresh)                  | < 400 ms     |

Measured server-side, excluding network. Dispense includes a locking transaction; the budget
covers typical multi-batch allocation.

## 4. Alerts / digest SLO (the headline business SLA)

| Item                           | Target                                                                |
| ------------------------------ | --------------------------------------------------------------------- |
| Daily digest delivery          | Within the tenant's `digestSendHour` (≤ 60 min after the hour starts) |
| Near-expiry detection accuracy | 100% of batches within configured windows are surfaced                |
| Low-stock detection accuracy   | 100% of products with on-hand ≤ reorderPoint surfaced                 |
| Email delivery                 | At-least-once via queue; retried with backoff (see §6)                |
| In-app notification creation   | Same run as the digest; immediately readable via API                  |

## 5. Data durability & retention

| Item                  | Target                                                                                                                                              |
| --------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| Audit-log retention   | **2 years** (then archivable/purgeable)                                                                                                             |
| Stock-movement ledger | Retained indefinitely in v1 (immutable history)                                                                                                     |
| Notifications         | Retained 1 year                                                                                                                                     |
| **Backups**           | ⚠️ **Out of scope in v1 — documented gap.** No automated backups/PITR. Operators must snapshot the DB volume manually (see [MANUAL.md](MANUAL.md)). |
| RPO / RTO             | Not defined for v1 (follows from the backup gap).                                                                                                   |

## 6. Reliability mechanics

- **Queues (BullMQ):** email & digest jobs retry up to 5× with exponential backoff; exhausted
  jobs move to a dead-letter set, inspectable via Bull Board.
- **Idempotency:** the daily digest is keyed by `(tenantId, date)` so a re-run on the same day
  does not double-send.
- **Transactions:** dispense and write-off are atomic; partial failures roll back fully.
- **Graceful shutdown:** in-flight HTTP requests drain; queue workers finish or re-queue the
  current job.

## 7. Security posture (v1)

- Transport: TLS expected in any real deployment (terminated by a reverse proxy; not in v1 scope).
- Passwords hashed with `argon2`; JWT access tokens short-lived (~15 min) + rotating refresh tokens.
- Strict tenant isolation (see [ARCHITECTURE.md](ARCHITECTURE.md) §3) — cross-tenant reads return `404`.
- No PII in logs; audit log captures actor + action, not credentials.

## 8. Explicit non-goals (v1)

High availability · automated backups/PITR · horizontal scaling · multi-region · rate-limit SLA ·
99.x% uptime guarantee. Each is a known, accepted gap for a portfolio build and a natural “next
phase” item.
