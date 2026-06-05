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

  /** Normalise an entity snapshot to plain JSON (Date → ISO, Decimal → string). */
  private toJson(value: unknown): Prisma.InputJsonValue | undefined {
    if (value === undefined || value === null) return undefined;
    return JSON.parse(JSON.stringify(value)) as Prisma.InputJsonValue;
  }
}
