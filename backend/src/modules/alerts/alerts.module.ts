import { Module } from '@nestjs/common';

import { SettingsModule } from '../settings/settings.module';

import { AlertsController } from './alerts.controller';
import { AlertsService } from './alerts.service';

@Module({
  imports: [SettingsModule],
  controllers: [AlertsController],
  providers: [AlertsService],
  // The daily digest (8c) reuses the scan.
  exports: [AlertsService],
})
export class AlertsModule {}
