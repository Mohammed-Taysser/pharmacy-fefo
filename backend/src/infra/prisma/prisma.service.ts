import {
  Injectable,
  Logger,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '@prisma/client';

import { TenantContextService } from '../../common/tenant-context/tenant-context.service';

import { applyTenantExtension, TenantPrisma } from './tenant.extension';

/**
 * Base (raw) Prisma client — lifecycle + pre-tenant-context work (auth, health).
 * `scoped` is the same connection wrapped with the tenant-scoping extension; domain
 * modules use `prisma.scoped.<model>` so tenantId is injected/filtered automatically.
 * (Named `scoped`, not `tenant`, to avoid colliding with the `Tenant` model delegate.)
 */
@Injectable()
export class PrismaService
  extends PrismaClient
  implements OnModuleInit, OnModuleDestroy
{
  private readonly logger = new Logger(PrismaService.name);
  readonly scoped: TenantPrisma;

  constructor(config: ConfigService, tenantContext: TenantContextService) {
    super({
      adapter: new PrismaPg({
        connectionString: config.getOrThrow<string>('DATABASE_URL'),
      }),
    });
    this.scoped = applyTenantExtension(this, tenantContext);
  }

  async onModuleInit(): Promise<void> {
    await this.$connect();
    this.logger.log('Prisma connected');
  }

  async onModuleDestroy(): Promise<void> {
    await this.$disconnect();
  }
}
