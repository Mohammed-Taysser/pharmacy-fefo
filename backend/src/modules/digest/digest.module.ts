import { Module } from '@nestjs/common';

import { AlertsModule } from '../alerts/alerts.module';
import { SettingsModule } from '../settings/settings.module';

import { DigestService } from './digest.service';

@Module({
  imports: [AlertsModule, SettingsModule],
  providers: [DigestService],
})
export class DigestModule {}
