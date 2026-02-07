import { Controller, Get, Post, Patch, Body, Param, Query, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { LocationService } from './location.service';

@Controller('location')
@UseGuards(JwtAuthGuard)
export class LocationController {
  constructor(private locationService: LocationService) {}

  @Post('update')
  updateUserLocation(
    @CurrentUser('userId') userId: string,
    @Body() dto: {
      latitude: number;
      longitude: number;
      accuracy?: number;
      altitude?: number;
      heading?: number;
      speed?: number;
      deviceId?: string;
    },
  ) {
    return this.locationService.updateUserLocation(userId, dto);
  }

  @Post('analyze')
  analyzeLocation(
    @Body() dto: { latitude: number; longitude: number },
  ) {
    return this.locationService.analyzeLocation(dto);
  }

  @Get('leads/nearby')
  getLeadsNearby(
    @CurrentUser('userId') userId: string,
    @Query('latitude') latitude: string,
    @Query('longitude') longitude: string,
    @Query('radiusKm') radiusKm?: string,
    @Query('limit') limit?: string,
  ) {
    return this.locationService.getLeadsNearby(userId, {
      latitude: parseFloat(latitude),
      longitude: parseFloat(longitude),
      radiusKm: radiusKm ? parseFloat(radiusKm) : undefined,
      limit: limit ? parseInt(limit) : undefined,
    });
  }

  @Post('leads/generate')
  generateLocationBasedLeads(
    @CurrentUser('userId') userId: string,
    @Body() dto: {
      latitude: number;
      longitude: number;
      businessTypes?: string[];
      count?: number;
    },
  ) {
    return this.locationService.generateLocationBasedLeads(userId, dto);
  }

  @Patch('leads/:leadId')
  setLeadLocation(
    @CurrentUser('userId') userId: string,
    @Param('leadId') leadId: string,
    @Body() dto: {
      latitude: number;
      longitude: number;
      address?: string;
      city?: string;
      region?: string;
      country?: string;
      postalCode?: string;
    },
  ) {
    return this.locationService.setLeadLocation(userId, leadId, dto);
  }

  @Get('hot-zones')
  getHotZones(@CurrentUser('userId') userId: string) {
    return this.locationService.getHotZones(userId);
  }
}
