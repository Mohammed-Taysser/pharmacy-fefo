/** A batch eligible for dispensing (already filtered + ordered by the locking query). */
export interface AllocatableBatch {
  id: string;
  batchNumber: string;
  expiryDate: Date;
  quantityUnits: number;
}

export interface Allocation {
  batchId: string;
  batchNumber: string;
  expiryDate: Date;
  units: number;
}

export interface FefoPlan {
  allocations: Allocation[];
  /** Units that could not be satisfied; `> 0` means insufficient stock (BR-9). */
  shortfall: number;
}

/**
 * BR-7/BR-9/BR-10: greedily allocate `requested` base units across batches that
 * are ALREADY in FEFO order (soonest expiry first). Pure and side-effect free —
 * eligibility (BR-8) and ordering/locking (BR-11) are the caller's responsibility.
 */
export function planFefo(
  batches: AllocatableBatch[],
  requested: number
): FefoPlan {
  let remaining = requested;
  const allocations: Allocation[] = [];

  for (const batch of batches) {
    if (remaining <= 0) break;
    const units = Math.min(batch.quantityUnits, remaining);
    if (units <= 0) continue;
    allocations.push({
      batchId: batch.id,
      batchNumber: batch.batchNumber,
      expiryDate: batch.expiryDate,
      units,
    });
    remaining -= units;
  }

  return { allocations, shortfall: Math.max(0, remaining) };
}
