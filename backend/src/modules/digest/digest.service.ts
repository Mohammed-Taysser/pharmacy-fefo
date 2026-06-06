import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { BatchStatus, NotificationType, Role } from '@prisma/client';

import { AuditService } from '../../common/audit/audit.service';
import { EmailMessage } from '../../common/mail/mail.constants';
import { MailService } from '../../common/mail/mail.service';
import { TenantContextService } from '../../common/tenant-context/tenant-context.service';
import { hourInZone, startOfTodayInZone } from '../../common/time/date.util';
import { PrismaService } from '../../infra/prisma/prisma.service';
import { AlertFindings, AlertsService } from '../alerts/alerts.service';
import { SettingsService } from '../settings/settings.service';

@Injectable()
export class DigestService {
  private readonly logger = new Logger(DigestService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly tenantContext: TenantContextService,
    private readonly settings: SettingsService,
    private readonly alerts: AlertsService,
    private readonly mail: MailService,
    private readonly audit: AuditService
  ) {}

  /** Hourly tick; each tenant is processed only at its own local send hour (BR-20). */
  @Cron(CronExpression.EVERY_HOUR, { name: 'digest-tick' })
  async handleTick(): Promise<void> {
    await this.runDueDigests();
  }

  /** Runs the per-tenant digest for every active tenant whose local hour is due. */
  async runDueDigests(now: Date = new Date()): Promise<void> {
    const tenants = await this.prisma.tenant.findMany({
      where: { status: 'ACTIVE' },
      select: { id: true, slug: true },
    });
    for (const tenant of tenants) {
      // Open a tenant context so prisma.scoped + AlertsService work without a JWT.
      await this.tenantContext.run({ tenantId: tenant.id }, () =>
        this.processTenant(tenant, now)
      );
    }
  }

  /** Auto-quarantine → scan → notify + email, for the tenant in the current context. */
  async processTenant(
    tenant: { id: string; slug: string },
    now: Date = new Date()
  ): Promise<void> {
    const settings = await this.settings.getEffective();
    // BR-20: only fire at the tenant's configured local hour.
    if (hourInZone(settings.timezone, now) !== settings.digestSendHour) return;

    if (settings.autoQuarantineExpired) {
      await this.quarantineExpired(tenant.id, settings.timezone, now);
    }

    const findings = await this.alerts.computeFindings(now);
    // BR-22: nothing to report → no email (but the run is logged).
    if (findings.nearExpiry.length === 0 && findings.lowStock.length === 0) {
      this.logger.log(`Digest[${tenant.slug}]: no findings — skipped (BR-22)`);
      return;
    }
    await this.deliver(tenant, findings);
  }

  /** BR-15: move expired ACTIVE lots with stock to QUARANTINED (audited, non-destructive). */
  async quarantineExpired(
    tenantId: string,
    timezone: string,
    now: Date = new Date()
  ): Promise<number> {
    const today = startOfTodayInZone(timezone, now);
    const result = await this.prisma.scoped.batch.updateMany({
      where: {
        status: BatchStatus.ACTIVE,
        quantityUnits: { gt: 0 },
        expiryDate: { lt: today },
      },
      data: { status: BatchStatus.QUARANTINED },
    });
    if (result.count > 0) {
      await this.audit.record({
        action: 'inventory.auto_quarantine',
        entityType: 'Batch',
        entityId: tenantId,
        after: { quarantined: result.count },
      });
      this.logger.log(
        `Quarantined ${result.count} expired lot(s) [${tenantId}]`
      );
    }
    return result.count;
  }

  /** BR-21: in-app notifications for ADMIN/MANAGER + an emailed digest each. */
  private async deliver(
    tenant: { id: string; slug: string },
    findings: AlertFindings
  ): Promise<void> {
    const recipients = await this.prisma.scoped.user.findMany({
      where: { role: { in: [Role.ADMIN, Role.MANAGER] }, status: 'ACTIVE' },
      select: { id: true, email: true },
    });
    if (recipients.length === 0) return;

    const notifications = recipients.flatMap((user) => {
      const rows: {
        tenantId: string;
        userId: string;
        type: NotificationType;
        title: string;
        body: string;
        data: { count: number };
      }[] = [];
      if (findings.nearExpiry.length > 0) {
        rows.push({
          tenantId: tenant.id,
          userId: user.id,
          type: NotificationType.NEAR_EXPIRY,
          title: `${findings.nearExpiry.length} lot(s) nearing expiry`,
          body: 'See the daily digest for affected lots.',
          data: { count: findings.nearExpiry.length },
        });
      }
      if (findings.lowStock.length > 0) {
        rows.push({
          tenantId: tenant.id,
          userId: user.id,
          type: NotificationType.LOW_STOCK,
          title: `${findings.lowStock.length} product(s) low on stock`,
          body: 'See the daily digest for affected products.',
          data: { count: findings.lowStock.length },
        });
      }
      return rows;
    });
    await this.prisma.scoped.notification.createMany({ data: notifications });

    const message = this.buildEmail(tenant.slug, findings);
    for (const user of recipients) {
      await this.mail.enqueue({ ...message, to: user.email });
    }
  }

  private buildEmail(
    slug: string,
    findings: AlertFindings
  ): Omit<EmailMessage, 'to'> {
    const lines: string[] = [];
    if (findings.nearExpiry.length > 0) {
      lines.push(`Near expiry (${findings.nearExpiry.length}):`);
      for (const f of findings.nearExpiry.slice(0, 50)) {
        lines.push(
          `  - ${f.productName} lot ${f.batchNumber}: ${f.quantityUnits} units, expires ${f.expiryDate} (${f.daysToExpiry}d)`
        );
      }
    }
    if (findings.lowStock.length > 0) {
      lines.push(`Low stock (${findings.lowStock.length}):`);
      for (const f of findings.lowStock.slice(0, 50)) {
        lines.push(
          `  - ${f.productName}: ${f.onHand} on hand (reorder at ${f.reorderPoint})`
        );
      }
    }
    return {
      subject: `[${slug}] Daily stock digest`,
      text: lines.join('\n'),
    };
  }
}
