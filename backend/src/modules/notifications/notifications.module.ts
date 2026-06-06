import { Module } from '@nestjs/common';

import { NotificationsController } from './notifications.controller';
import { NotificationsService } from './notifications.service';

@Module({
  controllers: [NotificationsController],
  providers: [NotificationsService],
  // The digest (8c) creates notification records.
  exports: [NotificationsService],
})
export class NotificationsModule {}
