import { Module } from '@nestjs/common';

import { TokenModule } from '../../common/token/token.module';
import { AuthModule } from '../auth/auth.module';

import { InvitesController } from './invites.controller';
import { InvitesService } from './invites.service';

@Module({
  imports: [AuthModule, TokenModule],
  controllers: [InvitesController],
  providers: [InvitesService],
})
export class InvitesModule {}
