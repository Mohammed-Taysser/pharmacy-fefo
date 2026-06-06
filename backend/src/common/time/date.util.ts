/**
 * Date helpers for expiry math. Batch expiry is a calendar date (`@db.Date`,
 * stored at UTC midnight), and "today" is the current date in the tenant's
 * timezone (BR-14) — so all comparisons are done at UTC-midnight granularity.
 */

/** Start of "today" in the given IANA zone, as a UTC-midnight Date for comparisons. */
export function startOfTodayInZone(
  timeZone: string,
  now: Date = new Date()
): Date {
  // en-CA renders as YYYY-MM-DD; reinterpret that calendar date at UTC midnight.
  const ymd = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now);
  return new Date(`${ymd}T00:00:00.000Z`);
}

export function dateOnlyUtc(date: Date): Date {
  return new Date(
    Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate())
  );
}

export function addDays(date: Date, days: number): Date {
  return new Date(date.getTime() + days * 86_400_000);
}

/** Whole calendar days from `from` to `to` (negative if `to` precedes `from`). */
export function daysBetween(from: Date, to: Date): number {
  return Math.round(
    (dateOnlyUtc(to).getTime() - dateOnlyUtc(from).getTime()) / 86_400_000
  );
}

export function isoDate(date: Date): string {
  return date.toISOString().slice(0, 10);
}

/** Hour-of-day (0–23) in the given IANA zone — used to fire the daily digest (BR-20). */
export function hourInZone(timeZone: string, now: Date = new Date()): number {
  const hour = new Intl.DateTimeFormat('en-GB', {
    timeZone,
    hour: '2-digit',
    hour12: false,
  }).format(now);
  return Number(hour) % 24;
}
