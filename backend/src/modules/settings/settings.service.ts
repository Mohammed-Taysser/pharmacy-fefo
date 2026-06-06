import { HttpStatus, Injectable } from '@nestjs/common';

import { AuditService } from '../../common/audit/audit.service';
import { AuthUser } from '../../common/decorators/current-user.decorator';
import { DomainException } from '../../common/errors/domain.exception';
import { PrismaService } from '../../infra/prisma/prisma.service';

import { UpdateSettingsDto } from './dto/update-settings.dto';

/** Schema-level defaults (DOMAIN_MODEL.md §TenantSettings) for tenants without a row yet. */
export const SETTINGS_DEFAULTS = {
  nearExpiryThresholdsDays: [90, 60, 30],
  lowStockEnabled: true,
  digestSendHour: 8,
  timezone: 'UTC',
  autoQuarantineExpired: true,
};

export type EffectiveSettings = typeof SETTINGS_DEFAULTS;

@Injectable()
export class SettingsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService
  ) {}

  /** Current settings (the stored row, or defaults if none exists yet). */
  async get(user: AuthUser) {
    const row = await this.prisma.scoped.tenantSettings.findFirst({});
    return row ?? { tenantId: user.tenantId, ...SETTINGS_DEFAULTS };
  }

  /** Effective values for internal consumers (alerts, digest) — always populated. */
  async getEffective(): Promise<EffectiveSettings> {
    const row = await this.prisma.scoped.tenantSettings.findFirst({});
    if (!row) return { ...SETTINGS_DEFAULTS };
    return {
      nearExpiryThresholdsDays: row.nearExpiryThresholdsDays,
      lowStockEnabled: row.lowStockEnabled,
      digestSendHour: row.digestSendHour,
      timezone: row.timezone,
      autoQuarantineExpired: row.autoQuarantineExpired,
    };
  }

  /** ADMIN-only. Upserts the tenant's settings; changes apply on the next run (BR-27). */
  async update(user: AuthUser, dto: UpdateSettingsDto) {
    // BR-26: timezone must be a real IANA zone.
    if (dto.timezone !== undefined && !this.isValidTimeZone(dto.timezone)) {
      throw new DomainException(
        HttpStatus.UNPROCESSABLE_ENTITY,
        'INVALID_SETTING',
        `Invalid timezone: ${dto.timezone}`
      );
    }

    // Plain scalar values so the same object fits both create and update inputs.
    const data: Partial<EffectiveSettings> = {};
    if (dto.nearExpiryThresholdsDays !== undefined) {
      // BR-26: stored sorted descending.
      data.nearExpiryThresholdsDays = [...dto.nearExpiryThresholdsDays].sort(
        (a, b) => b - a
      );
    }
    if (dto.lowStockEnabled !== undefined)
      data.lowStockEnabled = dto.lowStockEnabled;
    if (dto.digestSendHour !== undefined)
      data.digestSendHour = dto.digestSendHour;
    if (dto.timezone !== undefined) data.timezone = dto.timezone;
    if (dto.autoQuarantineExpired !== undefined)
      data.autoQuarantineExpired = dto.autoQuarantineExpired;

    const before = await this.prisma.scoped.tenantSettings.findFirst({});
    const after = await this.prisma.scoped.tenantSettings.upsert({
      where: { tenantId: user.tenantId },
      create: { tenantId: user.tenantId, ...data },
      update: data,
    });

    // BR-28: settings changes are audited.
    await this.audit.record({
      action: 'settings.update',
      entityType: 'TenantSettings',
      entityId: user.tenantId,
      before: before ?? undefined,
      after,
    });
    return after;
  }

  private isValidTimeZone(tz: string): boolean {
    try {
      Intl.DateTimeFormat(undefined, { timeZone: tz });
      return true;
    } catch {
      return false;
    }
  }
}
