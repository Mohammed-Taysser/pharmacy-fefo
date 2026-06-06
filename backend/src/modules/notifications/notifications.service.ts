import { Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';

import { AuthUser } from '../../common/decorators/current-user.decorator';
import { PrismaService } from '../../infra/prisma/prisma.service';

import { QueryNotificationsDto } from './dto/query-notifications.dto';

@Injectable()
export class NotificationsService {
  constructor(private readonly prisma: PrismaService) {}

  /** The current user's notifications (tenant + user scoped), newest first. */
  async list(user: AuthUser, dto: QueryNotificationsDto) {
    const page = dto.page ?? 1;
    const limit = dto.limit ?? 20;

    const where: Prisma.NotificationWhereInput = { userId: user.userId };
    if (dto.unread) where.readAt = null;

    const [data, total] = await Promise.all([
      this.prisma.scoped.notification.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
      }),
      this.prisma.scoped.notification.count({ where }),
    ]);
    return { data, page, limit, total };
  }

  async markRead(user: AuthUser, id: string) {
    const notification = await this.prisma.scoped.notification.findFirst({
      where: { id, userId: user.userId },
    });
    if (!notification) throw new NotFoundException('Notification not found');
    if (notification.readAt) return notification;

    return this.prisma.scoped.notification.update({
      where: { id },
      data: { readAt: new Date() },
    });
  }

  async markAllRead(user: AuthUser) {
    const result = await this.prisma.scoped.notification.updateMany({
      where: { userId: user.userId, readAt: null },
      data: { readAt: new Date() },
    });
    return { updated: result.count };
  }
}
