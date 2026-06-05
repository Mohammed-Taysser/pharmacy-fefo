import { Body, Controller, Get, Param, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';

import {
  AuthUser,
  CurrentUser,
} from '../../common/decorators/current-user.decorator';

import { QueryInventoryDto } from './dto/query-inventory.dto';
import { QueryMovementsDto } from './dto/query-movements.dto';
import { ReceiveBatchDto } from './dto/receive-batch.dto';
import { InventoryService } from './inventory.service';

@ApiBearerAuth()
@ApiTags('Inventory')
@Controller()
export class InventoryController {
  constructor(private readonly inventory: InventoryService) {}

  /** Receive stock — any authenticated role (BR-8). */
  @Post('products/:id/batches')
  receive(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body() dto: ReceiveBatchDto
  ) {
    return this.inventory.receive(user, id, dto);
  }

  @Get('products/:id/batches')
  listBatches(@Param('id') id: string) {
    return this.inventory.listBatches(id);
  }

  @Get('inventory')
  list(@Query() query: QueryInventoryDto) {
    return this.inventory.inventory(query);
  }

  @Get('movements')
  movements(@Query() query: QueryMovementsDto) {
    return this.inventory.movements(query);
  }
}
