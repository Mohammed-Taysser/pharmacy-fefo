import { Module } from '@nestjs/common';

import { SettingsController } from './settings.controller';
import { SettingsService } from './settings.service';

@Module({
  controllers: [SettingsController],
  providers: [SettingsService],
  // Alerts + digest (8b/8c) read effective settings.
  exports: [SettingsService],
})
export class SettingsModule {}
