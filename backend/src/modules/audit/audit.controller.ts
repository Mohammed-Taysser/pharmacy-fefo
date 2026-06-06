import { Controller, Get, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Role } from '@prisma/client';

import { AuditService } from '../../common/audit/audit.service';
import { Roles } from '../../common/decorators/roles.decorator';

import { QueryAuditDto } from './dto/query-audit.dto';

@ApiBearerAuth()
@ApiTags('Audit')
@Roles(Role.ADMIN, Role.MANAGER)
@Controller('audit')
export class AuditController {
  constructor(private readonly audit: AuditService) {}

  @Get()
  list(@Query() query: QueryAuditDto) {
    return this.audit.list(query);
  }
}
