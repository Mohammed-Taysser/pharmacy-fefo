import { Body, Controller, HttpCode, HttpStatus, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Role } from '@prisma/client';

import { Public } from '../../common/decorators/public.decorator';
import { Roles } from '../../common/decorators/roles.decorator';

import { AcceptInviteDto } from './dto/accept-invite.dto';
import { CreateInviteDto } from './dto/create-invite.dto';
import { AcceptResult, InviteResult, InvitesService } from './invites.service';

@ApiTags('Invites')
@Controller('invites')
export class InvitesController {
  constructor(private readonly invites: InvitesService) {}

  @ApiBearerAuth()
  @Roles(Role.ADMIN)
  @Post()
  create(@Body() dto: CreateInviteDto): Promise<InviteResult> {
    return this.invites.create(dto);
  }

  @Public()
  @HttpCode(HttpStatus.OK)
  @Post('accept')
  accept(@Body() dto: AcceptInviteDto): Promise<AcceptResult> {
    return this.invites.accept(dto);
  }
}
