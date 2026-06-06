import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';

import { PrismaService } from '../../infra/prisma/prisma.service';
import { TenantContextService } from '../tenant-context/tenant-context.service';

export interface AuditEntry {
  /** Dotted action name, e.g. `product.create`, `inventory.dispense`. */
  action: string;
  entityType: string;
  entityId: string;
  before?: unknown;
  after?: unknown;
}

export interface AuditQuery {
  action?: string;
  entityType?: string;
  actorUserId?: string;
  from?: string;
  to?: string;
  page?: number;
  limit?: number;
}

/**
 * BR-29: every mutation writes an append-only AuditLog entry. Actor + tenant are
 * read from the request context (ALS), so callers only describe the change.
 */
@Injectable()
export class AuditService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly tenant: TenantContextService
  ) {}

  async record(entry: AuditEntry): Promise<void> {
    const ctx = this.tenant.get();
    // No tenant context (e.g. a system/background path) — nothing to scope to.
    if (!ctx?.tenantId) return;

    await this.prisma.auditLog.create({
      data: {
        tenantId: ctx.tenantId,
        actorUserId: ctx.userId ?? null,
        action: entry.action,
        entityType: entry.entityType,
        entityId: entry.entityId,
        before: this.toJson(entry.before),
        after: this.toJson(entry.after),
      },
    });
  }

  /** BR-30: append-only audit log query (ADMIN/MANAGER), newest first. */
  async list(query: AuditQuery) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;

    const where: Prisma.AuditLogWhereInput = {};
    if (query.action) where.action = query.action;
    if (query.entityType) where.entityType = query.entityType;
    if (query.actorUserId) where.actorUserId = query.actorUserId;
    if (query.from || query.to) {
      const createdAt: Prisma.DateTimeFilter = {};
      if (query.from) createdAt.gte = new Date(query.from);
      if (query.to) createdAt.lte = new Date(query.to);
      where.createdAt = createdAt;
    }

    const [data, total] = await Promise.all([
      this.prisma.scoped.auditLog.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
      }),
      this.prisma.scoped.auditLog.count({ where }),
    ]);
    return { data, page, limit, total };
  }

  /** Normalise an entity snapshot to plain JSON (Date → ISO, Decimal → string). */
  private toJson(value: unknown): Prisma.InputJsonValue | undefined {
    if (value === undefined || value === null) return undefined;
    return JSON.parse(JSON.stringify(value)) as Prisma.InputJsonValue;
  }
}
