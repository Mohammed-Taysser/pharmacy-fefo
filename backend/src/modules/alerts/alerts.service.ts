import { Injectable } from '@nestjs/common';
import { BatchStatus } from '@prisma/client';

import {
  addDays,
  daysBetween,
  isoDate,
  startOfTodayInZone,
} from '../../common/time/date.util';
import { PrismaService } from '../../infra/prisma/prisma.service';
import { SettingsService } from '../settings/settings.service';

export interface NearExpiryFinding {
  batchId: string;
  productId: string;
  productName: string;
  batchNumber: string;
  expiryDate: string;
  quantityUnits: number;
  daysToExpiry: number;
}

export interface LowStockFinding {
  productId: string;
  productName: string;
  onHand: number;
  reorderPoint: number;
}

export interface AlertFindings {
  nearExpiry: NearExpiryFinding[];
  lowStock: LowStockFinding[];
}

@Injectable()
export class AlertsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly settings: SettingsService
  ) {}

  /** BR-23: current near-expiry + low-stock findings for the tenant, on demand. */
  preview(): Promise<AlertFindings> {
    return this.computeFindings();
  }

  /**
   * Shared scan used by the on-demand preview (BR-23) and the daily digest (BR-20).
   * `now` is injectable for testing/scheduling.
   */
  async computeFindings(now: Date = new Date()): Promise<AlertFindings> {
    const settings = await this.settings.getEffective();
    const today = startOfTodayInZone(settings.timezone, now);

    return {
      nearExpiry: await this.nearExpiry(
        today,
        settings.nearExpiryThresholdsDays
      ),
      lowStock: settings.lowStockEnabled ? await this.lowStock() : [],
    };
  }

  /** BR-14: ACTIVE lots expiring within the largest configured window. */
  private async nearExpiry(
    today: Date,
    thresholds: number[]
  ): Promise<NearExpiryFinding[]> {
    const cutoff = addDays(today, Math.max(...thresholds));
    const batches = await this.prisma.scoped.batch.findMany({
      where: {
        status: BatchStatus.ACTIVE,
        expiryDate: { gte: today, lte: cutoff },
      },
      orderBy: { expiryDate: 'asc' },
      include: { product: { select: { name: true } } },
    });

    return batches.map((b) => ({
      batchId: b.id,
      productId: b.productId,
      productName: b.product.name,
      batchNumber: b.batchNumber,
      expiryDate: isoDate(b.expiryDate),
      quantityUnits: b.quantityUnits,
      daysToExpiry: daysBetween(today, b.expiryDate),
    }));
  }

  /** BR-18: active products at/below their reorder point. */
  private async lowStock(): Promise<LowStockFinding[]> {
    const products = await this.prisma.scoped.product.findMany({
      where: { isActive: true },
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

    return products
      .map((p) => ({
        productId: p.id,
        productName: p.name,
        onHand: onHandByProduct.get(p.id) ?? 0,
        reorderPoint: p.reorderPoint,
      }))
      .filter((p) => p.onHand <= p.reorderPoint);
  }
}
