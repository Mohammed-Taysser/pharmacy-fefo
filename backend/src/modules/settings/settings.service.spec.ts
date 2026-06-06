import { Role } from '@prisma/client';

import { AuditService } from '../../common/audit/audit.service';
import { AuthUser } from '../../common/decorators/current-user.decorator';
import { DomainException } from '../../common/errors/domain.exception';
import { PrismaService } from '../../infra/prisma/prisma.service';

import { SETTINGS_DEFAULTS, SettingsService } from './settings.service';

const actor: AuthUser = {
  userId: 'u1',
  tenantId: 't1',
  role: Role.ADMIN,
  email: 'a@b.c',
};

describe('SettingsService', () => {
  const makeService = (opts: { findFirst?: jest.Mock; upsert?: jest.Mock }) => {
    const findFirst = opts.findFirst ?? jest.fn().mockResolvedValue(null);
    const upsert = opts.upsert ?? jest.fn().mockResolvedValue({});
    const prisma = {
      scoped: { tenantSettings: { findFirst, upsert } },
    } as unknown as PrismaService;
    const audit = { record: jest.fn() } as unknown as AuditService;
    return { service: new SettingsService(prisma, audit), upsert };
  };

  it('returns defaults when no settings row exists', async () => {
    const { service } = makeService({});
    await expect(service.get(actor)).resolves.toMatchObject({
      tenantId: 't1',
      ...SETTINGS_DEFAULTS,
    });
  });

  // BR-26: timezone must be a valid IANA zone.
  it('rejects an invalid timezone with INVALID_SETTING (BR-26)', async () => {
    const { service } = makeService({});
    expect.assertions(2);
    try {
      await service.update(actor, { timezone: 'Mars/Phobos' });
    } catch (err) {
      expect(err).toBeInstanceOf(DomainException);
      expect((err as DomainException).getResponse()).toMatchObject({
        code: 'INVALID_SETTING',
      });
    }
  });

  it('accepts a valid IANA timezone (BR-26)', async () => {
    const { service, upsert } = makeService({});
    await service.update(actor, { timezone: 'Africa/Cairo' });
    expect(upsert).toHaveBeenCalled();
  });

  // BR-26: near-expiry thresholds are stored sorted descending.
  it('stores near-expiry thresholds sorted descending (BR-26)', async () => {
    const { service, upsert } = makeService({});
    await service.update(actor, { nearExpiryThresholdsDays: [30, 90, 60] });
    expect(upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        create: expect.objectContaining({
          nearExpiryThresholdsDays: [90, 60, 30],
        }),
        update: expect.objectContaining({
          nearExpiryThresholdsDays: [90, 60, 30],
        }),
      })
    );
  });
});
