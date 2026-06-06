import { addDays, daysBetween, isoDate, startOfTodayInZone } from './date.util';

describe('date.util', () => {
  it('resolves "today" in the tenant timezone, not the server zone', () => {
    // 2026-06-06 23:30 UTC is already 2026-06-07 in Sydney (UTC+10).
    const now = new Date('2026-06-06T23:30:00.000Z');
    expect(isoDate(startOfTodayInZone('Australia/Sydney', now))).toBe(
      '2026-06-07'
    );
    expect(isoDate(startOfTodayInZone('UTC', now))).toBe('2026-06-06');
  });

  it('counts whole calendar days between dates', () => {
    expect(daysBetween(new Date('2026-06-06'), new Date('2026-09-04'))).toBe(
      90
    );
    expect(daysBetween(new Date('2026-06-06'), new Date('2026-06-06'))).toBe(0);
  });

  it('adds days as a UTC offset', () => {
    expect(isoDate(addDays(new Date('2026-06-06T00:00:00.000Z'), 30))).toBe(
      '2026-07-06'
    );
  });
});
