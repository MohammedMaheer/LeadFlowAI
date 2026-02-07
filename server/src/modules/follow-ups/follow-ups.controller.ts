import { Controller, Get, Post, Patch, Delete, Body, Param, Query, UseGuards, HttpCode, HttpStatus } from '@nestjs/common';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { FollowUpsService } from './follow-ups.service';

@Controller('follow-ups')
@UseGuards(JwtAuthGuard)
export class FollowUpsController {
  constructor(private followUpsService: FollowUpsService) {}

  @Post()
  create(
    @CurrentUser('userId') userId: string,
    @Body() dto: {
      leadId: string;
      title: string;
      description?: string;
      dueAt: string;
      priority?: string;
      suggestedChannel?: string;
      suggestedMessage?: string;
    },
  ) {
    return this.followUpsService.create(userId, {
      ...dto,
      dueAt: new Date(dto.dueAt),
    });
  }

  @Get()
  findAll(
    @CurrentUser('userId') userId: string,
    @Query('status') status?: string,
    @Query('leadId') leadId?: string,
    @Query('priority') priority?: string,
  ) {
    return this.followUpsService.findAll(userId, { status, leadId, priority });
  }

  @Get('upcoming')
  findUpcoming(
    @CurrentUser('userId') userId: string,
    @Query('days') days?: string,
  ) {
    return this.followUpsService.findUpcoming(userId, days ? parseInt(days) : 7);
  }

  @Get('overdue')
  findOverdue(@CurrentUser('userId') userId: string) {
    return this.followUpsService.findOverdue(userId);
  }

  @Patch(':id/complete')
  @HttpCode(HttpStatus.OK)
  complete(
    @CurrentUser('userId') userId: string,
    @Param('id') id: string,
  ) {
    return this.followUpsService.complete(userId, id);
  }

  @Patch(':id/snooze')
  @HttpCode(HttpStatus.OK)
  snooze(
    @CurrentUser('userId') userId: string,
    @Param('id') id: string,
    @Body('until') until: string,
  ) {
    return this.followUpsService.snooze(userId, id, new Date(until));
  }

  @Patch(':id/skip')
  @HttpCode(HttpStatus.OK)
  skip(
    @CurrentUser('userId') userId: string,
    @Param('id') id: string,
  ) {
    return this.followUpsService.skip(userId, id);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.OK)
  delete(
    @CurrentUser('userId') userId: string,
    @Param('id') id: string,
  ) {
    return this.followUpsService.delete(userId, id);
  }

  @Post('generate/:leadId')
  generateAIFollowUp(
    @CurrentUser('userId') userId: string,
    @Param('leadId') leadId: string,
  ) {
    return this.followUpsService.generateAIFollowUp(userId, leadId);
  }

  @Post('generate-bulk')
  generateBulkAIFollowUps(@CurrentUser('userId') userId: string) {
    return this.followUpsService.generateBulkAIFollowUps(userId);
  }
}
