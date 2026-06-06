import { PrismaService } from '../../infra/prisma/prisma.service';
import { SettingsService } from '../settings/settings.service';

import { AlertsService } from './alerts.service';

const SETTINGS = {
  nearExpiryThresholdsDays: [90, 60, 30],
  lowStockEnabled: true,
  digestSendHour: 8,
  timezone: 'UTC',
  autoQuarantineExpired: true,
};

const NOW = new Date('2026-06-06T12:00:00.000Z');

describe('AlertsService.computeFindings', () => {
  const makeService = (opts: {
    settings?: typeof SETTINGS;
    batches?: unknown[];
    products?: unknown[];
    sums?: unknown[];
  }) => {
    const findMany = jest.fn().mockResolvedValue(opts.batches ?? []);
    const productFindMany = jest.fn().mockResolvedValue(opts.products ?? []);
    const groupBy = jest.fn().mockResolvedValue(opts.sums ?? []);
    const prisma = {
      scoped: {
        batch: { findMany, groupBy },
        product: { findMany: productFindMany },
      },
    } as unknown as PrismaService;
    const settings = {
      getEffective: jest.fn().mockResolvedValue(opts.settings ?? SETTINGS),
    } as unknown as SettingsService;
    return {
      service: new AlertsService(prisma, settings),
      findMany,
      productFindMany,
    };
  };

  // BR-14: ACTIVE lots inside the largest window become near-expiry findings.
  it('maps ACTIVE near-expiry lots with days-to-expiry (BR-14)', async () => {
    const { service, findMany } = makeService({
      batches: [
        {
          id: 'b1',
          productId: 'p1',
          batchNumber: 'L1',
          expiryDate: new Date('2026-07-06'),
          quantityUnits: 40,
          product: { name: 'Amoxicillin' },
        },
      ],
    });

    const { nearExpiry } = await service.computeFindings(NOW);

    expect(findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ status: 'ACTIVE' }),
      })
    );
    expect(nearExpiry).toEqual([
      expect.objectContaining({
        batchId: 'b1',
        productName: 'Amoxicillin',
        expiryDate: '2026-07-06',
        daysToExpiry: 30,
      }),
    ]);
  });

  // BR-18: low-stock honours the lowStockEnabled toggle and the reorder threshold.
  it('returns no low-stock findings when the toggle is off (BR-18)', async () => {
    const { service, productFindMany } = makeService({
      settings: { ...SETTINGS, lowStockEnabled: false },
    });

    const { lowStock } = await service.computeFindings(NOW);

    expect(lowStock).toEqual([]);
    expect(productFindMany).not.toHaveBeenCalled();
  });

  it('flags active products at/below their reorder point (BR-18)', async () => {
    const { service } = makeService({
      products: [
        { id: 'p1', name: 'Amox', reorderPoint: 100 },
        { id: 'p2', name: 'Paracetamol', reorderPoint: 50 },
      ],
      sums: [
        { productId: 'p1', _sum: { quantityUnits: 80 } }, // 80 <= 100 → low
        { productId: 'p2', _sum: { quantityUnits: 200 } }, // 200 > 50 → ok
      ],
    });

    const { lowStock } = await service.computeFindings(NOW);

    expect(lowStock).toEqual([
      expect.objectContaining({
        productId: 'p1',
        onHand: 80,
        reorderPoint: 100,
      }),
    ]);
  });
});
