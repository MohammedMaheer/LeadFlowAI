import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { LocationIntelligenceService } from '../ai/services/location-intelligence.service';
import { LeadGeneratorService } from '../ai/services/lead-generator.service';

@Injectable()
export class LocationService {
  constructor(
    private prisma: PrismaService,
    private locationIntelligence: LocationIntelligenceService,
    private leadGenerator: LeadGeneratorService,
  ) {}

  /**
   * Update user's current location from device geolocation
   */
  async updateUserLocation(userId: string, dto: {
    latitude: number;
    longitude: number;
    accuracy?: number;
    altitude?: number;
    heading?: number;
    speed?: number;
    deviceId?: string;
  }) {
    // Analyze the location with AI
    const analysis = await this.locationIntelligence.analyzeLocation({
      latitude: dto.latitude,
      longitude: dto.longitude,
    });

    // Store location data
    const locationData = {
      latitude: dto.latitude,
      longitude: dto.longitude,
      accuracy: dto.accuracy,
      areaType: analysis.areaType,
      aiAnalysis: analysis,
      updatedAt: new Date(),
    };

    // Update device last active if deviceId provided
    if (dto.deviceId) {
      await this.prisma.device.updateMany({
        where: { deviceId: dto.deviceId, userId },
        data: {
          lastActiveAt: new Date(),
        },
      });
    }

    return {
      location: locationData,
      analysis,
    };
  }

  /**
   * Get leads near current location
   */
  async getLeadsNearby(userId: string, dto: {
    latitude: number;
    longitude: number;
    radiusKm?: number;
    limit?: number;
  }) {
    const radiusKm = dto.radiusKm || 5;
    const limit = dto.limit || 20;

    // Get all leads with location data
    const leads = await this.prisma.lead.findMany({
      where: {
        userId,
        location: { isNot: null },
      },
      include: { location: true },
    });

    // Calculate distance for each lead
    const nearbyLeads = leads
      .filter((lead: { location: { latitude: number | null; longitude: number | null } | null }) => lead.location && lead.location.latitude !== null && lead.location.longitude !== null)
      .map((lead: any) => {
        const distance = this.calculateDistance(
          dto.latitude,
          dto.longitude,
          lead.location!.latitude!,
          lead.location!.longitude!,
        );
        return { ...lead, distanceKm: distance };
      })
      .filter((lead: { distanceKm: number }) => lead.distanceKm <= radiusKm)
      .sort((a: { distanceKm: number }, b: { distanceKm: number }) => a.distanceKm - b.distanceKm)
      .slice(0, limit);

    return nearbyLeads;
  }

  /**
   * Generate AI leads based on current location
   */
  async generateLocationBasedLeads(userId: string, dto: {
    latitude: number;
    longitude: number;
    businessTypes?: string[];
    count?: number;
  }) {
    const count = dto.count || 5;

    // Analyze location first
    const analysis = await this.locationIntelligence.analyzeLocation({
      latitude: dto.latitude,
      longitude: dto.longitude,
    });

    // Generate leads using location context
    const leads = await this.leadGenerator.generateFromLocation({
      latitude: dto.latitude,
      longitude: dto.longitude,
      areaType: analysis.areaType,
    }, {
      industry: dto.businessTypes?.join(', '),
    }, count);

    // Save generated leads to database
    const createdLeads = [];
    for (const leadData of leads) {
      const lead = await this.prisma.lead.create({
        data: {
          userId,
          name: leadData.name,
          company: leadData.company,
          role: leadData.role,
          email: leadData.email,
          phone: leadData.phone,
          industry: leadData.industry,
          source: 'ai_generated',
          score: leadData.score || 50,
          scoreCategory: leadData.scoreCategory || 'warm',
          qualificationNotes: `AI-generated from location: ${analysis.areaType}. ${leadData.qualificationNotes}`,
          location: {
            create: {
              latitude: dto.latitude,
              longitude: dto.longitude,
              areaType: analysis.areaType,
              areaConfidence: analysis.confidence,
            },
          },
        },
        include: { location: true },
      });
      createdLeads.push(lead);
    }

    return {
      locationAnalysis: analysis,
      leadsGenerated: createdLeads.length,
      leads: createdLeads,
    };
  }

  /**
   * Get location analysis for a coordinate
   */
  async analyzeLocation(dto: { latitude: number; longitude: number }) {
    return this.locationIntelligence.analyzeLocation(dto);
  }

  /**
   * Store location for a lead
   */
  async setLeadLocation(userId: string, leadId: string, dto: {
    latitude: number;
    longitude: number;
    address?: string;
    city?: string;
    region?: string;
    country?: string;
    postalCode?: string;
  }) {
    const lead = await this.prisma.lead.findFirst({
      where: { id: leadId, userId },
      include: { location: true },
    });

    if (!lead) {
      throw new NotFoundException('Lead not found');
    }

    if (lead.location) {
      // Update existing location
      await this.prisma.leadLocation.update({
        where: { id: lead.location.id },
        data: dto,
      });
    } else {
      // Create new location
      await this.prisma.leadLocation.create({
        data: {
          leadId,
          ...dto,
        },
      });
    }

    return this.prisma.lead.findUnique({
      where: { id: leadId },
      include: { location: true },
    });
  }

  /**
   * Get hot zones - areas with high lead concentration/activity
   */
  async getHotZones(userId: string) {
    const leads = await this.prisma.lead.findMany({
      where: {
        userId,
        location: { isNot: null },
        score: { gte: 60 },
      },
      include: { location: true },
    });

    // Simple clustering by city
    const cityStats: Record<string, { count: number; avgScore: number; leads: any[] }> = {};

    for (const lead of leads) {
      const city = lead.location?.city || 'Unknown';
      if (!cityStats[city]) {
        cityStats[city] = { count: 0, avgScore: 0, leads: [] };
      }
      cityStats[city].count++;
      cityStats[city].avgScore += lead.score;
      cityStats[city].leads.push({
        id: lead.id,
        name: lead.name,
        company: lead.company,
        score: lead.score,
      });
    }

    // Calculate averages
    for (const city of Object.keys(cityStats)) {
      cityStats[city].avgScore = Math.round(cityStats[city].avgScore / cityStats[city].count);
    }

    // Sort by count
    const hotZones = Object.entries(cityStats)
      .map(([city, stats]) => ({ city, ...stats }))
      .sort((a, b) => b.count - a.count);

    return hotZones;
  }

  /**
   * Haversine formula to calculate distance between two coordinates
   */
  private calculateDistance(lat1: number, lon1: number, lat2: number, lon2: number): number {
    const R = 6371; // Earth's radius in km
    const dLat = this.toRad(lat2 - lat1);
    const dLon = this.toRad(lon2 - lon1);
    const a =
      Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos(this.toRad(lat1)) * Math.cos(this.toRad(lat2)) *
      Math.sin(dLon / 2) * Math.sin(dLon / 2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    return R * c;
  }

  private toRad(deg: number): number {
    return deg * (Math.PI / 180);
  }
}
