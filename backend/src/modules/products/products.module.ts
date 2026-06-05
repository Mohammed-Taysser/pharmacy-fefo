import { Module } from '@nestjs/common';

import { ProductsController } from './products.controller';
import { ProductsService } from './products.service';

@Module({
  controllers: [ProductsController],
  providers: [ProductsService],
  // Inventory (7b) reuses on-hand derivation + product lookups.
  exports: [ProductsService],
})
export class ProductsModule {}
