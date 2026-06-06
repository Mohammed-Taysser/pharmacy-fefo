import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Query,
  UseInterceptors,
} from '@nestjs/common';
import { ApiBearerAuth, ApiHeader, ApiTags } from '@nestjs/swagger';
import { Role } from '@prisma/client';

import {
  AuthUser,
  CurrentUser,
} from '../../common/decorators/current-user.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { IdempotencyInterceptor } from '../../common/idempotency/idempotency.interceptor';

import { DispenseDto } from './dto/dispense.dto';
import { QueryInventoryDto } from './dto/query-inventory.dto';
import { QueryMovementsDto } from './dto/query-movements.dto';
import { ReceiveBatchDto } from './dto/receive-batch.dto';
import { WriteOffDto } from './dto/write-off.dto';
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

  /** FEFO dispense — any authenticated role (BR-8). Accepts `Idempotency-Key`. */
  @Post('dispense')
  @HttpCode(HttpStatus.OK)
  @ApiHeader({ name: 'Idempotency-Key', required: false })
  @UseInterceptors(IdempotencyInterceptor)
  dispense(@CurrentUser() user: AuthUser, @Body() dto: DispenseDto) {
    return this.inventory.dispense(user, dto);
  }

  /** Write-off — destructive, gated to ADMIN/MANAGER (BR-8). Accepts `Idempotency-Key`. */
  @Roles(Role.ADMIN, Role.MANAGER)
  @Post('write-offs')
  @ApiHeader({ name: 'Idempotency-Key', required: false })
  @UseInterceptors(IdempotencyInterceptor)
  writeOff(@CurrentUser() user: AuthUser, @Body() dto: WriteOffDto) {
    return this.inventory.writeOff(user, dto);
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
