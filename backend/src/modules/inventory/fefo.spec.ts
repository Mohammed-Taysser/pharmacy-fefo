import { AllocatableBatch, planFefo } from './fefo';

const batch = (id: string, expiry: string, qty: number): AllocatableBatch => ({
  id,
  batchNumber: `L-${id}`,
  expiryDate: new Date(expiry),
  quantityUnits: qty,
});

describe('planFefo — FEFO allocation engine', () => {
  // BR-7/BR-10: the worked example from BUSINESS_RULES.md (expired lot C is
  // already excluded upstream by the locking query, so it is not passed in).
  it('allocates soonest-expiry first across multiple batches (BR-7, BR-10)', () => {
    const batches = [
      batch('A', '2026-07-01', 50),
      batch('B', '2026-08-01', 50),
      batch('D', '2026-09-01', 100),
    ];

    const { allocations, shortfall } = planFefo(batches, 120);

    expect(shortfall).toBe(0);
    expect(allocations).toEqual([
      expect.objectContaining({ batchId: 'A', units: 50 }),
      expect.objectContaining({ batchId: 'B', units: 50 }),
      expect.objectContaining({ batchId: 'D', units: 20 }),
    ]);
  });

  it('consumes a single batch exactly without spilling over (BR-7)', () => {
    const { allocations, shortfall } = planFefo(
      [batch('A', '2026-07-01', 50)],
      50
    );
    expect(shortfall).toBe(0);
    expect(allocations).toHaveLength(1);
    expect(allocations[0].units).toBe(50);
  });

  // BR-9: insufficient eligible stock surfaces as a shortfall (caller rejects atomically).
  it('reports the shortfall when eligible stock is insufficient (BR-9)', () => {
    const batches = [
      batch('A', '2026-07-01', 50),
      batch('B', '2026-08-01', 50),
    ];

    const { allocations, shortfall } = planFefo(batches, 130);

    expect(shortfall).toBe(30);
    expect(allocations.reduce((n, a) => n + a.units, 0)).toBe(100);
  });

  it('reports the whole request as shortfall when no batches are eligible (BR-9)', () => {
    expect(planFefo([], 25)).toEqual({ allocations: [], shortfall: 25 });
  });
});
