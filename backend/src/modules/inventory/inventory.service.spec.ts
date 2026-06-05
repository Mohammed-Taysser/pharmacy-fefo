import {
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { Role } from '@prisma/client';

import { AuditService } from '../../common/audit/audit.service';
import { AuthUser } from '../../common/decorators/current-user.decorator';
import { DomainException } from '../../common/errors/domain.exception';
import { PrismaService } from '../../infra/prisma/prisma.service';

import { ReceiveUnit } from './dto/receive-batch.dto';
import { InventoryService, toBaseUnits } from './inventory.service';

const actor: AuthUser = {
  userId: 'u1',
  tenantId: 't1',
  role: Role.PHARMACIST,
  email: 'a@b.c',
};

// BR-1/BR-2: packs convert to base units; units pass through.
describe('toBaseUnits — BR-1/BR-2', () => {
  it('converts whole packs to base units (BR-2)', () => {
    expect(toBaseUnits(5, ReceiveUnit.PACK, 100)).toBe(500);
  });

  it('passes base units through unchanged (BR-1)', () => {
    expect(toBaseUnits(50, ReceiveUnit.UNIT, 100)).toBe(50);
  });
});

describe('InventoryService.receive', () => {
  const makeService = (opts: {
    product?: jest.Mock;
    batchFindFirst?: jest.Mock;
  }) => {
    const findUnique =
      opts.product ??
      jest.fn().mockResolvedValue({ id: 'p1', unitsPerPack: 100 });
    const findFirst = opts.batchFindFirst ?? jest.fn().mockResolvedValue(null);
    const prisma = {
      scoped: {
        product: { findUnique },
        batch: { findFirst },
      },
    } as unknown as PrismaService;
    const audit = { record: jest.fn() } as unknown as AuditService;
    return new InventoryService(prisma, audit);
  };

  it('rejects an already-expired batch (BR-5)', async () => {
    const service = makeService({});
    await expect(
      service.receive(actor, 'p1', {
        batchNumber: 'L1',
        expiryDate: '2000-01-01',
        quantity: 10,
      })
    ).rejects.toBeInstanceOf(UnprocessableEntityException);
  });

  it('rejects re-receiving a lot with a mismatched expiry (BR-6)', async () => {
    const service = makeService({
      batchFindFirst: jest
        .fn()
        .mockResolvedValue({ id: 'b1', expiryDate: new Date('2030-01-01') }),
    });
    await expect(
      service.receive(actor, 'p1', {
        batchNumber: 'L1',
        expiryDate: '2031-01-01',
        quantity: 10,
      })
    ).rejects.toBeInstanceOf(UnprocessableEntityException);
  });

  it('throws NotFound when the product does not exist', async () => {
    const service = makeService({
      product: jest.fn().mockResolvedValue(null),
    });
    await expect(
      service.receive(actor, 'missing', {
        batchNumber: 'L1',
        expiryDate: '2031-01-01',
        quantity: 10,
      })
    ).rejects.toBeInstanceOf(NotFoundException);
  });
});

describe('InventoryService.dispense', () => {
  // Only the pre-transaction guards are unit-tested here; the FEFO allocation +
  // FOR UPDATE locking (BR-7..12) are covered by planFefo's tests and Phase 9 e2e.
  const makeService = (product: unknown) => {
    const findUnique = jest.fn().mockResolvedValue(product);
    const prisma = {
      scoped: { product: { findUnique } },
    } as unknown as PrismaService;
    const audit = { record: jest.fn() } as unknown as AuditService;
    return new InventoryService(prisma, audit);
  };

  it('rejects an inactive product with PRODUCT_INACTIVE (BR-13)', async () => {
    const service = makeService({ id: 'p1', isActive: false, unitsPerPack: 1 });
    expect.assertions(2);
    try {
      await service.dispense(actor, { productId: 'p1', quantity: 10 });
    } catch (err) {
      expect(err).toBeInstanceOf(DomainException);
      expect((err as DomainException).getResponse()).toMatchObject({
        code: 'PRODUCT_INACTIVE',
      });
    }
  });

  it('throws NotFound when the product does not exist', async () => {
    const service = makeService(null);
    await expect(
      service.dispense(actor, { productId: 'x', quantity: 1 })
    ).rejects.toBeInstanceOf(NotFoundException);
  });
});

describe('InventoryService.writeOff', () => {
  // The reason guard (BR-16) runs before any DB access; the locked-row checks
  // (depleted lot, over-quantity) are DB-level and covered by Phase 9 e2e.
  const makeService = () => {
    const prisma = {} as unknown as PrismaService;
    const audit = { record: jest.fn() } as unknown as AuditService;
    return new InventoryService(prisma, audit);
  };

  it('rejects a blank reason with REASON_REQUIRED (BR-16)', async () => {
    const service = makeService();
    expect.assertions(2);
    try {
      await service.writeOff(actor, {
        batchId: 'b1',
        quantityUnits: 5,
        reason: '   ',
      });
    } catch (err) {
      expect(err).toBeInstanceOf(DomainException);
      expect((err as DomainException).getResponse()).toMatchObject({
        code: 'REASON_REQUIRED',
      });
    }
  });

  it('rejects a missing reason (BR-16)', async () => {
    const service = makeService();
    await expect(
      service.writeOff(actor, { batchId: 'b1', quantityUnits: 5 })
    ).rejects.toBeInstanceOf(DomainException);
  });
});
