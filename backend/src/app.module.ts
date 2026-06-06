import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { APP_FILTER } from '@nestjs/core';
import { ScheduleModule } from '@nestjs/schedule';

import { AuditModule } from './common/audit/audit.module';
import { ProblemExceptionFilter } from './common/errors/problem.filter';
import { LoggingModule } from './common/logging/logging.module';
import { MailModule } from './common/mail/mail.module';
import { TenantContextModule } from './common/tenant-context/tenant-context.module';
import { validateEnv } from './config/env.validation';
import { HealthModule } from './health/health.module';
import { PrismaModule } from './infra/prisma/prisma.module';
import { RedisModule } from './infra/redis/redis.module';
import { AlertsModule } from './modules/alerts/alerts.module';
import { AuditReadModule } from './modules/audit/audit.module';
import { AuthModule } from './modules/auth/auth.module';
import { DigestModule } from './modules/digest/digest.module';
import { InventoryModule } from './modules/inventory/inventory.module';
import { InvitesModule } from './modules/invites/invites.module';
import { NotificationsModule } from './modules/notifications/notifications.module';
import { ProductsModule } from './modules/products/products.module';
import { SettingsModule } from './modules/settings/settings.module';
import { UsersModule } from './modules/users/users.module';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true, validate: validateEnv }),
    LoggingModule,
    ScheduleModule.forRoot(),
    TenantContextModule,
    AuditModule,
    MailModule,
    PrismaModule,
    RedisModule,
    HealthModule,
    AuthModule,
    UsersModule,
    InvitesModule,
    ProductsModule,
    InventoryModule,
    SettingsModule,
    AlertsModule,
    NotificationsModule,
    DigestModule,
    AuditReadModule,
  ],
  providers: [{ provide: APP_FILTER, useClass: ProblemExceptionFilter }],
})
export class AppModule {}
