import { randomUUID } from 'node:crypto';

import {
  HttpStatus,
  Injectable,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { BatchStatus, MovementType, Prisma } from '@prisma/client';

import { AuditService } from '../../common/audit/audit.service';
import { AuthUser } from '../../common/decorators/current-user.decorator';
import { DomainException } from '../../common/errors/domain.exception';
import { PrismaService } from '../../infra/prisma/prisma.service';

import { DispenseDto } from './dto/dispense.dto';
import { QueryInventoryDto } from './dto/query-inventory.dto';
import { QueryMovementsDto } from './dto/query-movements.dto';
import { ReceiveBatchDto, ReceiveUnit } from './dto/receive-batch.dto';
import { WriteOffDto } from './dto/write-off.dto';
import { AllocatableBatch, planFefo } from './fefo';

export interface DispenseResult {
  dispenseId: string;
  productId: string;
  requestedUnits: number;
  allocations: {
    batchId: string;
    batchNumber: string;
    expiryDate: string;
    units: number;
  }[];
}

/** Fallback when a tenant has no TenantSettings row yet (settings land in Phase 8). */
const DEFAULT_NEAR_EXPIRY_DAYS = [90, 60, 30];

/** BR-1/BR-2: packs are converted to base units before any stock math. */
export function toBaseUnits(
  quantity: number,
  unit: ReceiveUnit,
  unitsPerPack: number
): number {
  return unit === ReceiveUnit.PACK ? quantity * unitsPerPack : quantity;
}

@Injectable()
export class InventoryService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService
  ) {}

  /**
   * BR-4..6: receive stock into a `(product, batchNumber)` lot and record a
   * `RECEIVE` movement. Re-receiving the same lot tops it up (and reactivates a
   * depleted lot); a different expiry for the same lot number is rejected.
   */
  async receive(user: AuthUser, productId: string, dto: ReceiveBatchDto) {
    const product = await this.prisma.scoped.product.findUnique({
      where: { id: productId },
    });
    if (!product) throw new NotFoundException('Product not found');

    const unit = dto.unit ?? ReceiveUnit.UNIT;
    const units = toBaseUnits(dto.quantity, unit, product.unitsPerPack);
    const expiryDate = new Date(dto.expiryDate);

    // BR-5: cannot receive already-expired stock.
    if (this.dateOnly(expiryDate) < this.today()) {
      throw new UnprocessableEntityException('Expiry date is in the past');
    }

    const existing = await this.prisma.scoped.batch.findFirst({
      where: { productId, batchNumber: dto.batchNumber },
    });
    // BR-6: a lot number maps to exactly one expiry.
    if (existing && !this.sameDate(existing.expiryDate, expiryDate)) {
      throw new UnprocessableEntityException(
        'Batch number already exists with a different expiry date'
      );
    }

    // Upsert the lot + write the ledger row atomically (raw client → explicit tenantId).
    const batch = await this.prisma.$transaction(async (tx) => {
      const saved = await tx.batch.upsert({
        where: {
          tenantId_productId_batchNumber: {
            tenantId: user.tenantId,
            productId,
            batchNumber: dto.batchNumber,
          },
        },
        create: {
          tenantId: user.tenantId,
          productId,
          batchNumber: dto.batchNumber,
          expiryDate,
          quantityUnits: units,
          costPrice: dto.costPrice ?? 0,
          supplierName: dto.supplierName,
          status: BatchStatus.ACTIVE,
        },
        update: {
          quantityUnits: { increment: units },
          // Reactivate a previously depleted lot that is being topped up (BR-4).
          status: BatchStatus.ACTIVE,
        },
      });
      await tx.stockMovement.create({
        data: {
          tenantId: user.tenantId,
          productId,
          batchId: saved.id,
          type: MovementType.RECEIVE,
          quantityUnits: units,
          actorUserId: user.userId,
        },
      });
      return saved;
    });

    await this.audit.record({
      action: 'inventory.receive',
      entityType: 'Batch',
      entityId: batch.id,
      before: existing ?? undefined,
      after: batch,
    });
    return batch;
  }

  /**
   * BR-7..13: FEFO dispense. Locks eligible lots `FOR UPDATE` (BR-8/BR-11),
   * allocates soonest-expiry first across one or more batches (BR-7/BR-10),
   * rejects atomically if eligible stock is short (BR-9), depletes emptied lots
   * (BR-12), and writes one `DISPENSE` movement per batch sharing a `dispenseId`.
   */
  async dispense(user: AuthUser, dto: DispenseDto): Promise<DispenseResult> {
    const product = await this.prisma.scoped.product.findUnique({
      where: { id: dto.productId },
    });
    if (!product) throw new NotFoundException('Product not found');
    // BR-13: inactive products cannot be dispensed.
    if (!product.isActive) {
      throw new DomainException(
        HttpStatus.CONFLICT,
        'PRODUCT_INACTIVE',
        'Product is inactive and cannot be dispensed'
      );
    }

    const unit = dto.unit ?? ReceiveUnit.UNIT;
    const requestedUnits = toBaseUnits(
      dto.quantity,
      unit,
      product.unitsPerPack
    );
    const dispenseId = randomUUID();
    const today = this.todayIso();

    const allocations = await this.prisma.$transaction(async (tx) => {
      // BR-8/BR-11: lock ACTIVE, non-expired lots in FEFO order before reading on-hand.
      const locked = await tx.$queryRaw<AllocatableBatch[]>`
        SELECT id, "batchNumber", "expiryDate", "quantityUnits"
        FROM "Batch"
        WHERE "tenantId" = ${user.tenantId}
          AND "productId" = ${dto.productId}
          AND status = 'ACTIVE'
          AND "expiryDate" >= ${today}::date
        ORDER BY "expiryDate" ASC, "receivedAt" ASC, id ASC
        FOR UPDATE
      `;

      const plan = planFefo(locked, requestedUnits);
      // BR-9: no oversell — reject the whole dispense, decrement nothing.
      if (plan.shortfall > 0) {
        throw new DomainException(
          HttpStatus.CONFLICT,
          'INSUFFICIENT_STOCK',
          'Insufficient eligible stock to fulfil this dispense'
        );
      }

      for (const alloc of plan.allocations) {
        const batch = locked.find((b) => b.id === alloc.batchId);
        const newQty = (batch?.quantityUnits ?? 0) - alloc.units;
        await tx.batch.update({
          where: { id: alloc.batchId },
          data: {
            quantityUnits: newQty,
            // BR-12: a lot that hits zero is depleted.
            status: newQty === 0 ? BatchStatus.DEPLETED : undefined,
          },
        });
        await tx.stockMovement.create({
          data: {
            tenantId: user.tenantId,
            productId: dto.productId,
            batchId: alloc.batchId,
            type: MovementType.DISPENSE,
            quantityUnits: alloc.units,
            actorUserId: user.userId,
            dispenseId,
          },
        });
      }
      return plan.allocations;
    });

    await this.audit.record({
      action: 'inventory.dispense',
      entityType: 'Product',
      entityId: dto.productId,
      after: { dispenseId, requestedUnits, allocations },
    });

    return {
      dispenseId,
      productId: dto.productId,
      requestedUnits,
      allocations: allocations.map((a) => ({
        batchId: a.batchId,
        batchNumber: a.batchNumber,
        expiryDate: a.expiryDate.toISOString().slice(0, 10),
        units: a.units,
      })),
    };
  }

  /**
   * BR-16: write off expired/damaged stock from a single lot. Requires a reason,
   * is allowed on `ACTIVE` or `QUARANTINED` lots, decrements under a row lock so
   * stock can't go negative, and depletes a lot that hits zero (BR-12).
   */
  async writeOff(user: AuthUser, dto: WriteOffDto) {
    // BR-16: a reason is mandatory.
    if (!dto.reason?.trim()) {
      throw new DomainException(
        HttpStatus.UNPROCESSABLE_ENTITY,
        'REASON_REQUIRED',
        'A reason is required for a write-off'
      );
    }

    const result = await this.prisma.$transaction(async (tx) => {
      const rows = await tx.$queryRaw<
        {
          id: string;
          productId: string;
          quantityUnits: number;
          status: BatchStatus;
        }[]
      >`
        SELECT id, "productId", "quantityUnits", status
        FROM "Batch"
        WHERE id = ${dto.batchId} AND "tenantId" = ${user.tenantId}
        FOR UPDATE
      `;
      const locked = rows[0];
      if (!locked) throw new NotFoundException('Batch not found');
      // BR-16: only ACTIVE/QUARANTINED lots hold writable stock.
      if (locked.status === BatchStatus.DEPLETED) {
        throw new UnprocessableEntityException(
          'Batch is depleted and cannot be written off'
        );
      }
      if (dto.quantityUnits > locked.quantityUnits) {
        throw new UnprocessableEntityException(
          'Write-off quantity exceeds the batch on-hand'
        );
      }

      const newQty = locked.quantityUnits - dto.quantityUnits;
      const updated = await tx.batch.update({
        where: { id: dto.batchId },
        data: {
          quantityUnits: newQty,
          status: newQty === 0 ? BatchStatus.DEPLETED : undefined, // BR-12
        },
      });
      await tx.stockMovement.create({
        data: {
          tenantId: user.tenantId,
          productId: updated.productId,
          batchId: updated.id,
          type: MovementType.WRITE_OFF,
          quantityUnits: dto.quantityUnits,
          reason: dto.reason,
          actorUserId: user.userId,
        },
      });
      return { before: locked, after: updated };
    });

    await this.audit.record({
      action: 'inventory.write_off',
      entityType: 'Batch',
      entityId: dto.batchId,
      before: result.before,
      after: result.after,
    });
    return result.after;
  }

  /** All lots for a product, soonest-expiry first (the FEFO view). */
  async listBatches(productId: string) {
    const product = await this.prisma.scoped.product.findUnique({
      where: { id: productId },
    });
    if (!product) throw new NotFoundException('Product not found');

    return this.prisma.scoped.batch.findMany({
      where: { productId },
      orderBy: [{ expiryDate: 'asc' }, { receivedAt: 'asc' }],
    });
  }

  /**
   * On-hand per product (BR-3) with optional low-stock (BR-18) and near-expiry
   * (BR-14) filters. v1 computes over the full catalog then paginates in memory —
   * fine at expected per-tenant product counts.
   */
  async inventory(dto: QueryInventoryDto) {
    const page = dto.page ?? 1;
    const limit = dto.limit ?? 20;

    const products = await this.prisma.scoped.product.findMany({
      orderBy: { name: 'asc' },
    });
    const sums = await this.prisma.scoped.batch.groupBy({
      by: ['productId'],
      where: { status: BatchStatus.ACTIVE },
      _sum: { quantityUnits: true },
    });
    const onHandByProduct = new Map(
      sums.map((s) => [s.productId, s._sum.quantityUnits ?? 0])
    );

    let nearExpiryIds: Set<string> | null = null;
    if (dto.nearExpiry) {
      const cutoff = new Date(
        this.today().getTime() + (await this.maxNearExpiryDays()) * 86_400_000
      );
      const near = await this.prisma.scoped.batch.findMany({
        where: {
          status: BatchStatus.ACTIVE,
          expiryDate: { gte: this.today(), lte: cutoff },
        },
        select: { productId: true },
        distinct: ['productId'],
      });
      nearExpiryIds = new Set(near.map((b) => b.productId));
    }

    let rows = products.map((p) => ({
      ...p,
      onHand: onHandByProduct.get(p.id) ?? 0,
    }));
    if (dto.lowStock) rows = rows.filter((r) => r.onHand <= r.reorderPoint);
    if (nearExpiryIds) rows = rows.filter((r) => nearExpiryIds.has(r.id));

    const total = rows.length;
    const data = rows.slice((page - 1) * limit, (page - 1) * limit + limit);
    return { data, page, limit, total };
  }

  /** Immutable ledger query — filter by product/type/dispense/date range. */
  async movements(dto: QueryMovementsDto) {
    const page = dto.page ?? 1;
    const limit = dto.limit ?? 20;

    const where: Prisma.StockMovementWhereInput = {};
    if (dto.productId) where.productId = dto.productId;
    if (dto.type) where.type = dto.type;
    if (dto.dispenseId) where.dispenseId = dto.dispenseId;
    if (dto.from || dto.to) {
      const createdAt: Prisma.DateTimeFilter = {};
      if (dto.from) createdAt.gte = new Date(dto.from);
      if (dto.to) createdAt.lte = new Date(dto.to);
      where.createdAt = createdAt;
    }

    const [data, total] = await Promise.all([
      this.prisma.scoped.stockMovement.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
      }),
      this.prisma.scoped.stockMovement.count({ where }),
    ]);
    return { data, page, limit, total };
  }

  /** Largest configured near-expiry window, or the default when settings are unset. */
  private async maxNearExpiryDays(): Promise<number> {
    const settings = await this.prisma.scoped.tenantSettings.findFirst({});
    const thresholds = settings?.nearExpiryThresholdsDays.length
      ? settings.nearExpiryThresholdsDays
      : DEFAULT_NEAR_EXPIRY_DAYS;
    return Math.max(...thresholds);
  }

  /** Start of today in UTC. Tenant-timezone-correct dates arrive with the Phase 8 digest. */
  private today(): Date {
    const now = new Date();
    return new Date(
      Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate())
    );
  }

  /** Today as `YYYY-MM-DD` for the FEFO eligibility cutoff (BR-8). */
  private todayIso(): string {
    return this.today().toISOString().slice(0, 10);
  }

  private dateOnly(d: Date): Date {
    return new Date(
      Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate())
    );
  }

  private sameDate(a: Date, b: Date): boolean {
    return this.dateOnly(a).getTime() === this.dateOnly(b).getTime();
  }
}
