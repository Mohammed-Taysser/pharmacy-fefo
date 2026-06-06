import { AuditService } from '../../common/audit/audit.service';
import { MailService } from '../../common/mail/mail.service';
import { TenantContextService } from '../../common/tenant-context/tenant-context.service';
import { PrismaService } from '../../infra/prisma/prisma.service';
import { AlertFindings, AlertsService } from '../alerts/alerts.service';
import { SettingsService } from '../settings/settings.service';

import { DigestService } from './digest.service';

const EMPTY: AlertFindings = { nearExpiry: [], lowStock: [] };
const tenant = { id: 't1', slug: 'acme' };
// 08:00 UTC — matches the default digestSendHour of 8.
const AT_8_UTC = new Date('2026-06-06T08:00:00.000Z');
const AT_9_UTC = new Date('2026-06-06T09:00:00.000Z');

const baseSettings = {
  nearExpiryThresholdsDays: [90, 60, 30],
  lowStockEnabled: true,
  digestSendHour: 8,
  timezone: 'UTC',
  autoQuarantineExpired: false,
};

describe('DigestService', () => {
  const makeService = (opts: {
    settings?: typeof baseSettings;
    findings?: AlertFindings;
    updateMany?: jest.Mock;
  }) => {
    const enqueue = jest.fn().mockResolvedValue(undefined);
    const computeFindings = jest.fn().mockResolvedValue(opts.findings ?? EMPTY);
    const updateMany =
      opts.updateMany ?? jest.fn().mockResolvedValue({ count: 0 });
    const prisma = {
      scoped: { batch: { updateMany } },
    } as unknown as PrismaService;
    const settings = {
      getEffective: jest.fn().mockResolvedValue(opts.settings ?? baseSettings),
    } as unknown as SettingsService;
    const alerts = { computeFindings } as unknown as AlertsService;
    const mail = { enqueue } as unknown as MailService;
    const audit = { record: jest.fn() } as unknown as AuditService;
    const tenantContext = {} as unknown as TenantContextService;
    const service = new DigestService(
      prisma,
      tenantContext,
      settings,
      alerts,
      mail,
      audit
    );
    return { service, enqueue, computeFindings, updateMany };
  };

  // BR-20: the digest only fires at the tenant's configured local hour.
  it('does nothing when the local hour is not the send hour (BR-20)', async () => {
    const { service, computeFindings } = makeService({});
    await service.processTenant(tenant, AT_9_UTC);
    expect(computeFindings).not.toHaveBeenCalled();
  });

  // BR-22: a due run with no findings sends no email.
  it('sends no email when there are no findings (BR-22)', async () => {
    const { service, enqueue, computeFindings } = makeService({});
    await service.processTenant(tenant, AT_8_UTC);
    expect(computeFindings).toHaveBeenCalled();
    expect(enqueue).not.toHaveBeenCalled();
  });

  // BR-15: expired ACTIVE lots with stock are moved to QUARANTINED.
  it('quarantines expired lots with remaining stock (BR-15)', async () => {
    const updateMany = jest.fn().mockResolvedValue({ count: 3 });
    const { service } = makeService({ updateMany });

    const count = await service.quarantineExpired('t1', 'UTC', AT_8_UTC);

    expect(count).toBe(3);
    expect(updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          status: 'ACTIVE',
          quantityUnits: { gt: 0 },
          expiryDate: { lt: new Date('2026-06-06T00:00:00.000Z') },
        }),
        data: { status: 'QUARANTINED' },
      })
    );
  });
});
