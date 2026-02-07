import { Controller, Get, Post, Query, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { AnalyticsService } from './analytics.service';

@Controller('analytics')
@UseGuards(JwtAuthGuard)
export class AnalyticsController {
  constructor(private analyticsService: AnalyticsService) {}

  @Get('dashboard')
  getDashboardStats(@CurrentUser('userId') userId: string) {
    return this.analyticsService.getDashboardStats(userId);
  }

  @Get('leads/by-status')
  getLeadsByStatus(@CurrentUser('userId') userId: string) {
    return this.analyticsService.getLeadsByStatus(userId);
  }

  @Get('leads/by-source')
  getLeadsBySource(@CurrentUser('userId') userId: string) {
    return this.analyticsService.getLeadsBySource(userId);
  }

  @Get('leads/top')
  getTopPerformingLeads(
    @CurrentUser('userId') userId: string,
    @Query('limit') limit?: string,
  ) {
    return this.analyticsService.getTopPerformingLeads(userId, limit ? parseInt(limit) : 10);
  }

  @Get('messages/by-channel')
  getMessagesByChannel(@CurrentUser('userId') userId: string) {
    return this.analyticsService.getMessagesByChannel(userId);
  }

  @Get('messages/response-rates')
  getResponseRateByChannel(@CurrentUser('userId') userId: string) {
    return this.analyticsService.getResponseRateByChannel(userId);
  }

  @Get('activity')
  getActivityTimeline(
    @CurrentUser('userId') userId: string,
    @Query('days') days?: string,
  ) {
    return this.analyticsService.getActivityTimeline(userId, days ? parseInt(days) : 30);
  }

  @Get('campaigns')
  getCampaignPerformance(@CurrentUser('userId') userId: string) {
    return this.analyticsService.getCampaignPerformance(userId);
  }

  @Get('insights')
  getAIInsights(@CurrentUser('userId') userId: string) {
    return this.analyticsService.getAIInsights(userId);
  }

  @Post('snapshot')
  createSnapshot(@CurrentUser('userId') userId: string) {
    return this.analyticsService.createSnapshot(userId);
  }

  @Get('snapshots')
  getSnapshots(
    @CurrentUser('userId') userId: string,
    @Query('days') days?: string,
  ) {
    return this.analyticsService.getSnapshots(userId, days ? parseInt(days) : 30);
  }
}
