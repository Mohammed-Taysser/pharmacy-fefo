import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Role, UserStatus } from '@prisma/client';

import { PrismaService } from '../../infra/prisma/prisma.service';

import { UpdateUserDto } from './dto/update-user.dto';

@Injectable()
export class UsersService {
  constructor(private readonly prisma: PrismaService) {}

  /** Lists the current tenant's users (tenantId is injected by the Prisma extension). */
  list() {
    return this.prisma.scoped.user.findMany({
      orderBy: { createdAt: 'asc' },
      omit: { passwordHash: true },
    });
  }

  async update(id: string, dto: UpdateUserDto) {
    const user = await this.prisma.scoped.user.findUnique({ where: { id } });
    if (!user) throw new NotFoundException('User not found');

    const demotingAdmin =
      user.role === Role.ADMIN &&
      dto.role !== undefined &&
      dto.role !== Role.ADMIN;
    const disablingAdmin =
      user.role === Role.ADMIN && dto.status === UserStatus.DISABLED;
    if (demotingAdmin || disablingAdmin) {
      const activeAdmins = await this.prisma.scoped.user.count({
        where: { role: Role.ADMIN, status: UserStatus.ACTIVE },
      });
      if (activeAdmins <= 1) {
        throw new BadRequestException(
          'Cannot demote or disable the last active admin'
        );
      }
    }

    return this.prisma.scoped.user.update({
      where: { id },
      data: { role: dto.role, status: dto.status },
      omit: { passwordHash: true },
    });
  }
}
