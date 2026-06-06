import { Module } from '@nestjs/common';

import { IdempotencyInterceptor } from '../../common/idempotency/idempotency.interceptor';

import { InventoryController } from './inventory.controller';
import { InventoryService } from './inventory.service';

@Module({
  controllers: [InventoryController],
  providers: [InventoryService, IdempotencyInterceptor],
  exports: [InventoryService],
})
export class InventoryModule {}
