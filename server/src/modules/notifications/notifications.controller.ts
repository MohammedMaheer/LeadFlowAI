import { Controller, Get, Post, Patch, Delete, Body, Param, Query, UseGuards, HttpCode, HttpStatus } from '@nestjs/common';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { NotificationsService } from './notifications.service';

@Controller('notifications')
@UseGuards(JwtAuthGuard)
export class NotificationsController {
  constructor(private notificationsService: NotificationsService) {}

  @Get()
  findAll(
    @CurrentUser('userId') userId: string,
    @Query('read') read?: string,
    @Query('type') type?: string,
    @Query('priority') priority?: string,
  ) {
    return this.notificationsService.findAll(userId, {
      read: read ? read === 'true' : undefined,
      type,
      priority,
    });
  }

  @Get('unread')
  findUnread(@CurrentUser('userId') userId: string) {
    return this.notificationsService.findUnread(userId);
  }

  @Get('unread/count')
  getUnreadCount(@CurrentUser('userId') userId: string) {
    return this.notificationsService.getUnreadCount(userId);
  }

  @Patch(':id/read')
  @HttpCode(HttpStatus.OK)
  markAsRead(
    @CurrentUser('userId') userId: string,
    @Param('id') id: string,
  ) {
    return this.notificationsService.markAsRead(userId, id);
  }

  @Patch('read-all')
  @HttpCode(HttpStatus.OK)
  markAllAsRead(@CurrentUser('userId') userId: string) {
    return this.notificationsService.markAllAsRead(userId);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.OK)
  delete(
    @CurrentUser('userId') userId: string,
    @Param('id') id: string,
  ) {
    return this.notificationsService.delete(userId, id);
  }

  @Delete()
  @HttpCode(HttpStatus.OK)
  deleteAll(@CurrentUser('userId') userId: string) {
    return this.notificationsService.deleteAll(userId);
  }
}
