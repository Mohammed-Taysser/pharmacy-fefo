# Operations Manual / Runbook — pharmacy-fefo

> For whoever operates a running instance. Covers daily jobs, alerts, queues, failure recovery,
> and the known backup gap. Targets/SLOs: [SLA.md](SLA.md). Setup: [DEV_GUIDE.md](DEV_GUIDE.md).

## 1. Running the stack

```bash
docker compose up -d        # postgres + redis (+ mailpit locally)
npm run start:prod          # or start:dev for development
```

Verify health: `GET /health` → `{ status: "ok", db: "up", redis: "up" }`. Wire this into any
external uptime monitor.

## 2. Database migrations

- Apply: `npm run prisma:migrate` (dev) / `prisma migrate deploy` (prod).
- **Always snapshot the DB before migrating** (see §6 — backups are manual in v1).
- Migrations are forward-only; never edit an applied migration — add a new one.

## 3. The daily digest scheduler (most important job)

How it works (see [ARCHITECTURE.md](ARCHITECTURE.md) §5):

1. An hourly cron tick (`DIGEST_TICK_CRON`, default top of each hour) runs.
2. For each tenant where **local hour == `settings.digestSendHour`**, the system:
   - computes near-expiry batches (per `nearExpiryThresholdsDays`) and low-stock products,
   - creates in-app `Notification`s for ADMIN + MANAGER users,
   - enqueues a digest **email** job.
3. Idempotency key `(tenantId, date)` guarantees one digest per tenant per day even if the tick
   runs twice.

**Operator checks:**

- Confirm the scheduler is alive: logs show `digest.tick` each hour.
- A tenant didn't get its digest? Verify its `timezone` + `digestSendHour`, then check the
  `email` queue (§4) and mail transport.
- Force a check without waiting: have an Admin/Manager call `GET /alerts/preview`.

## 4. Queues (BullMQ) & Bull Board

- Queues: `digest`, `email`.
- Dashboard: **Bull Board** at `/admin/queues` (guarded; ADMIN/operator only).
- Retries: jobs retry up to 5× with exponential backoff. Exhausted jobs land in the **failed**
  set (dead letter).

**Recover failed email jobs:**

1. Open Bull Board → `email` → Failed.
2. Inspect the error (e.g. SMTP auth). Fix the cause.
3. **Retry** the job(s) from the dashboard. Idempotency prevents duplicate same-day digests.

## 5. Routine operational tasks

| Task                   | How                                                                               |
| ---------------------- | --------------------------------------------------------------------------------- |
| Suspend a tenant       | Set `Tenant.status = SUSPENDED` (blocks login).                                   |
| Reset a user's access  | Re-issue an invite or rotate their password (ADMIN).                              |
| Investigate a dispense | `GET /movements?dispenseId=…` reconstructs allocations.                           |
| Trace a change         | `GET /audit?entityType=Batch&entityId=…` shows before→after.                      |
| Clear expired stock    | Auto-quarantine handles exclusion; Manager performs `POST /write-offs` to remove. |
| Adjust alert timing    | ADMIN `PATCH /settings` (`digestSendHour`, `timezone`).                           |

## 6. Backups — ⚠️ manual in v1 (documented gap)

There is **no automated backup/PITR** in v1 (see [SLA.md](SLA.md) §5).

**Manual snapshot (Postgres in Docker):**

```bash
docker compose exec -T postgres pg_dump -U app pharmacy_fefo | gzip > backup-$(date +%F).sql.gz
# restore:
gunzip -c backup-YYYY-MM-DD.sql.gz | docker compose exec -T postgres psql -U app pharmacy_fefo
```

Run before every migration and on a schedule you maintain externally (e.g. host cron). Redis holds
only transient queue state and cache — safe to lose; jobs re-enqueue on the next tick.

## 7. Observability

- **Logs:** structured JSON (`pino`) with `requestId` + `tenantId`. Ship/grep by tenant. No PII.
- **Key log events:** `auth.login`, `inventory.dispense`, `inventory.writeoff`, `digest.tick`,
  `digest.sent`, `email.failed`.
- **Metrics (suggested next phase):** dispense latency, queue depth, failed-job count, digest
  send count.

## 8. Incident quick reference

| Symptom                    | First checks                                                                           |
| -------------------------- | -------------------------------------------------------------------------------------- |
| `/health` db=down          | Postgres container up? `DATABASE_URL` correct? disk full?                              |
| `/health` redis=down       | Redis container up? `REDIS_URL`? digests will stall until restored.                    |
| No digests going out       | Scheduler ticking in logs? tenant tz/hour? `email` queue failing? SMTP creds?          |
| Dispense returns 409 a lot | Genuinely low/expired stock vs. expectation — check `/inventory?lowStock=true`.        |
| Slow dispenses             | Check the FEFO index (`tenantId,productId,status,expiryDate`) exists; lock contention. |
