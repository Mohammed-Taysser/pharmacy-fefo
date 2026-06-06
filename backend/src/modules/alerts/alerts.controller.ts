import { Controller, Get } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Role } from '@prisma/client';

import { Roles } from '../../common/decorators/roles.decorator';

import { AlertsService } from './alerts.service';

@ApiBearerAuth()
@ApiTags('Alerts')
@Controller('alerts')
export class AlertsController {
  constructor(private readonly alerts: AlertsService) {}

  /** BR-23: on-demand findings for ADMIN/MANAGER. */
  @Roles(Role.ADMIN, Role.MANAGER)
  @Get('preview')
  preview() {
    return this.alerts.preview();
  }
}
