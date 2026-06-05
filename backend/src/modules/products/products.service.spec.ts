import { NotFoundException } from '@nestjs/common';

import { AuditService } from '../../common/audit/audit.service';
import { PrismaService } from '../../infra/prisma/prisma.service';

import { ProductsService } from './products.service';

/**
 * Unit tests with a hand-mocked Prisma `scoped` client — no DB. The tenant
 * extension is not exercised here; we assert the exact args the service passes.
 */
describe('ProductsService', () => {
  const makeService = (overrides: {
    findUnique?: jest.Mock;
    aggregate?: jest.Mock;
  }) => {
    const findUnique = overrides.findUnique ?? jest.fn();
    const aggregate = overrides.aggregate ?? jest.fn();
    const prisma = {
      scoped: {
        product: { findUnique },
        batch: { aggregate },
      },
    } as unknown as PrismaService;
    const audit = { record: jest.fn() } as unknown as AuditService;
    return {
      service: new ProductsService(prisma, audit),
      findUnique,
      aggregate,
    };
  };

  // BR-3: on-hand = Σ quantityUnits over ACTIVE batches only.
  describe('on-hand derivation (BR-3)', () => {
    it('sums quantityUnits of ACTIVE batches only (BR-3)', async () => {
      const { service, findUnique, aggregate } = makeService({
        findUnique: jest.fn().mockResolvedValue({ id: 'p1', name: 'Amox' }),
        aggregate: jest
          .fn()
          .mockResolvedValue({ _sum: { quantityUnits: 150 } }),
      });

      const result = await service.findOne('p1');

      expect(result.onHand).toBe(150);
      expect(findUnique).toHaveBeenCalledWith({ where: { id: 'p1' } });
      expect(aggregate).toHaveBeenCalledWith({
        where: { productId: 'p1', status: 'ACTIVE' },
        _sum: { quantityUnits: true },
      });
    });

    it('reports zero on-hand when there are no ACTIVE batches (BR-3)', async () => {
      const { service } = makeService({
        findUnique: jest.fn().mockResolvedValue({ id: 'p1' }),
        aggregate: jest
          .fn()
          .mockResolvedValue({ _sum: { quantityUnits: null } }),
      });

      const result = await service.findOne('p1');
      expect(result.onHand).toBe(0);
    });

    it('exposes onHandUnits directly for reuse by inventory (BR-3)', async () => {
      const { service } = makeService({
        aggregate: jest.fn().mockResolvedValue({ _sum: { quantityUnits: 42 } }),
      });
      await expect(service.onHandUnits('p1')).resolves.toBe(42);
    });
  });

  describe('findOne', () => {
    it('throws NotFound for an unknown product', async () => {
      const { service } = makeService({
        findUnique: jest.fn().mockResolvedValue(null),
      });
      await expect(service.findOne('missing')).rejects.toBeInstanceOf(
        NotFoundException
      );
    });
  });
});
