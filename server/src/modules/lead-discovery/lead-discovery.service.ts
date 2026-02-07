/**
 * Lead Discovery Service
 * 
 * Core orchestrator for in-house lead discovery.
 * Uses multiple real data sources to find quality leads.
 * OpenAI is ONLY used as emergency fallback when all sources fail.
 */

import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PrismaService } from '../../prisma/prisma.service';
import { GooglePlacesProvider } from './providers/google-places.provider';
import { HunterEmailProvider } from './providers/hunter-email.provider';
import { ClearbitProvider } from './providers/clearbit.provider';
import { WebSearchProvider } from './providers/web-search.provider';
import { LinkedInProvider } from './providers/linkedin.provider';
import { LeadScoringService } from './services/lead-scoring.service';
import { LeadEnrichmentService } from './services/lead-enrichment.service';
import { GeoTargetingService } from './services/geo-targeting.service';
import { FreeDirectoriesProvider } from './providers/free-directories.provider';
import { PublicDataProvider } from './providers/public-data.provider';
import { DeviceSearchProvider } from './providers/device-search.provider';
import { AiService } from '../ai/ai.service';

export interface DeviceContext {
  latitude?: number;
  longitude?: number;
  accuracy?: number;
  city?: string;
  region?: string;
  country?: string;
  timezone?: string;
  networkType?: string; // wifi, cellular, etc.
  carrier?: string;
  ipAddress?: string;
  userAgent?: string;
  platform?: string; // ios, android, web
}

export interface LeadSearchCriteria {
  // Business criteria
  jobTitle?: string;
  industry?: string;
  companySize?: string;
  keywords?: string[];
  
  // Location criteria
  location?: string;
  radius?: number; // km
  useDeviceLocation?: boolean;
  
  // Quality filters
  minScore?: number;
  requireEmail?: boolean;
  requirePhone?: boolean;
  
  // Pagination
  limit?: number;
  offset?: number;
}

export interface DiscoveredLead {
  // Basic info
  fullName: string;
  firstName?: string;
  lastName?: string;
  email?: string;
  phone?: string;
  
  // Company info
  company: string;
  role?: string;
  industry?: string;
  companySize?: string;
  companyWebsite?: string;
  
  // Location
  location?: string;
  address?: string;
  city?: string;
  region?: string;
  country?: string;
  latitude?: number;
  longitude?: number;
  distanceKm?: number;
  
  // Social profiles
  linkedinUrl?: string;
  twitterUrl?: string;
  
  // Quality indicators
  score: number;
  scoreBreakdown: ScoreBreakdown;
  confidence: number;
  dataSource: string[];
  
  // Metadata
  discoveredAt: Date;
  lastVerified?: Date;
  notes?: string;
}

export interface ScoreBreakdown {
  dataCompleteness: number;
  roleMatch: number;
  industryMatch: number;
  locationMatch: number;
  companySize: number;
  contactability: number;
}

export interface DiscoveryResult {
  leads: DiscoveredLead[];
  total: number;
  hasMore?: boolean;
  searchId?: string;
  
  // Metadata
  sourcesUsed: string[];
  sourcesFailed: string[];
  aiGenerated: boolean;
  searchLocation?: {
    latitude: number;
    longitude: number;
    city?: string;
    region?: string;
    country?: string;
  };
  
  // Performance
  processingTime: number;
}

@Injectable()
export class LeadDiscoveryService {
  private readonly logger = new Logger(LeadDiscoveryService.name);

  constructor(
    private config: ConfigService,
    private prisma: PrismaService,
    // Paid providers (optional)
    private googlePlaces: GooglePlacesProvider,
    private hunterEmail: HunterEmailProvider,
    private clearbit: ClearbitProvider,
    private webSearch: WebSearchProvider,
    private linkedin: LinkedInProvider,
    // FREE providers (use user's internet)
    private freeDirectories: FreeDirectoriesProvider,
    private publicData: PublicDataProvider,
    private deviceSearch: DeviceSearchProvider,
    // Services
    private scoring: LeadScoringService,
    private enrichment: LeadEnrichmentService,
    private geoTargeting: GeoTargetingService,
    private aiService: AiService, // Emergency fallback only
  ) {}

  /**
   * Main discovery method - orchestrates all data sources
   */
  async discoverLeads(
    criteria: LeadSearchCriteria,
    deviceContext?: DeviceContext,
    userId?: string,
  ): Promise<DiscoveryResult> {
    const startTime = Date.now();
    const searchId = this.generateSearchId();
    
    this.logger.log(`Starting lead discovery${userId ? ` for user ${userId}` : ''}, searchId: ${searchId}`);
    
    const sourcesUsed: string[] = [];
    const sourcesFailed: string[] = [];
    let rawLeads: Partial<DiscoveredLead>[] = [];
    
    // Resolve location from device context if needed
    let searchLocation = criteria.location;
    if (criteria.useDeviceLocation && deviceContext?.latitude && deviceContext?.longitude) {
      const resolved = await this.geoTargeting.reverseGeocode(
        deviceContext.latitude,
        deviceContext.longitude,
      );
      searchLocation = resolved.formattedAddress || `${resolved.city}, ${resolved.region}`;
      this.logger.log(`Using device location: ${searchLocation}`);
    }

    // Strategy 1: Google Places API for local businesses
    if (this.googlePlaces.isAvailable()) {
      try {
        const placesLeads = await this.googlePlaces.searchBusinesses({
          query: this.buildSearchQuery(criteria),
          location: searchLocation,
          latitude: deviceContext?.latitude,
          longitude: deviceContext?.longitude,
          radius: criteria.radius || 50,
          type: this.mapIndustryToPlaceType(criteria.industry),
        });
        rawLeads.push(...placesLeads);
        sourcesUsed.push('google_places');
        this.logger.log(`Google Places returned ${placesLeads.length} leads`);
      } catch (error) {
        this.logger.warn('Google Places search failed', error);
        sourcesFailed.push('google_places');
      }
    }

    // Strategy 2: Web Search for companies/contacts
    if (this.webSearch.isAvailable()) {
      try {
        const webLeads = await this.webSearch.searchCompanies({
          keywords: criteria.keywords || [],
          jobTitle: criteria.jobTitle,
          industry: criteria.industry,
          location: searchLocation,
        });
        rawLeads.push(...webLeads);
        sourcesUsed.push('web_search');
        this.logger.log(`Web search returned ${webLeads.length} leads`);
      } catch (error) {
        this.logger.warn('Web search failed', error);
        sourcesFailed.push('web_search');
      }
    }

    // Strategy 3: LinkedIn public data
    if (this.linkedin.isAvailable()) {
      try {
        const linkedinLeads = await this.linkedin.searchProfiles({
          jobTitle: criteria.jobTitle,
          company: criteria.keywords?.[0],
          location: searchLocation,
        });
        rawLeads.push(...linkedinLeads);
        sourcesUsed.push('linkedin');
        this.logger.log(`LinkedIn returned ${linkedinLeads.length} leads`);
      } catch (error) {
        this.logger.warn('LinkedIn search failed', error);
        sourcesFailed.push('linkedin');
      }
    }

    // Strategy 4: FREE - OpenStreetMap, Yelp, Foursquare (free tiers)
    if (this.freeDirectories.isAvailable()) {
      try {
        const freeLeads = await this.freeDirectories.searchBusinesses({
          query: this.buildSearchQuery(criteria),
          latitude: deviceContext?.latitude,
          longitude: deviceContext?.longitude,
          location: searchLocation,
          radius: criteria.radius || 25,
          category: criteria.industry,
        });
        rawLeads.push(...freeLeads);
        sourcesUsed.push('free_directories');
        this.logger.log(`Free directories returned ${freeLeads.length} leads`);
      } catch (error) {
        this.logger.warn('Free directories search failed', error);
        sourcesFailed.push('free_directories');
      }
    }

    // Strategy 5: FREE - Public data (SEC, GitHub, OpenCorporates)
    if (this.publicData.isAvailable()) {
      try {
        const publicLeads = await this.publicData.searchPublicData({
          query: this.buildSearchQuery(criteria),
          industry: criteria.industry,
          location: searchLocation,
          companySize: criteria.companySize,
        });
        rawLeads.push(...publicLeads);
        sourcesUsed.push('public_data');
        this.logger.log(`Public data returned ${publicLeads.length} leads`);
      } catch (error) {
        this.logger.warn('Public data search failed', error);
        sourcesFailed.push('public_data');
      }
    }

    // Deduplicate leads by company + name
    rawLeads = this.deduplicateLeads(rawLeads);
    this.logger.log(`After deduplication: ${rawLeads.length} unique leads`);

    // Enrich leads with additional data
    const enrichedLeads = await this.enrichLeads(rawLeads, sourcesUsed, sourcesFailed);
    
    // Score and filter leads
    const scoredLeads = await this.scoreAndFilter(enrichedLeads, criteria);
    
    // If we got too few results and all sources failed, return empty with a message
    let usedFallback = false;
    if (scoredLeads.length < 5 && sourcesUsed.length === 0) {
      this.logger.warn('All primary sources failed - ensure data providers are configured');
      // No fallback - we only return real data from configured providers
      // Configure providers: Google Places API, Hunter.io, Clearbit, LinkedIn/Proxycurl
    }

    // Sort by score descending
    scoredLeads.sort((a, b) => b.score - a.score);
    
    // Apply pagination
    const limit = criteria.limit || 25;
    const offset = criteria.offset || 0;
    const paginatedLeads = scoredLeads.slice(offset, offset + limit);
    
    // Save search history
    if (userId) {
      await this.saveSearchHistory(userId, searchId, criteria, scoredLeads.length);
    }

    const processingTime = Date.now() - startTime;
    this.logger.log(`Discovery completed in ${processingTime}ms, found ${scoredLeads.length} leads`);

    return {
      leads: paginatedLeads,
      total: scoredLeads.length,
      hasMore: offset + limit < scoredLeads.length,
      searchId,
      sourcesUsed,
      sourcesFailed,
      aiGenerated: usedFallback,
      searchLocation: deviceContext?.latitude && deviceContext?.longitude ? {
        latitude: deviceContext.latitude,
        longitude: deviceContext.longitude,
        city: deviceContext.city,
        region: deviceContext.region,
        country: deviceContext.country,
      } : undefined,
      processingTime,
    };
  }

  /**
   * Enrich leads with email and company data
   */
  private async enrichLeads(
    leads: Partial<DiscoveredLead>[],
    sourcesUsed: string[],
    sourcesFailed: string[],
  ): Promise<Partial<DiscoveredLead>[]> {
    const enrichedLeads: Partial<DiscoveredLead>[] = [];

    for (const lead of leads) {
      let enrichedLead = { ...lead };

      // Try to find email if missing
      if (!enrichedLead.email && enrichedLead.company) {
        if (this.hunterEmail.isAvailable()) {
          try {
            const emailData = await this.hunterEmail.findEmail({
              firstName: enrichedLead.firstName,
              lastName: enrichedLead.lastName,
              company: enrichedLead.company,
              domain: enrichedLead.companyWebsite,
            });
            if (emailData?.email) {
              enrichedLead.email = emailData.email;
              if (!sourcesUsed.includes('hunter')) sourcesUsed.push('hunter');
            }
          } catch (error) {
            if (!sourcesFailed.includes('hunter')) sourcesFailed.push('hunter');
          }
        }
      }

      // Enrich company data
      if (enrichedLead.company && !enrichedLead.companySize) {
        if (this.clearbit.isAvailable()) {
          try {
            const companyData = await this.clearbit.enrichCompany(enrichedLead.company);
            if (companyData) {
              enrichedLead.companySize = companyData.employeeRange;
              enrichedLead.industry = enrichedLead.industry || companyData.industry;
              enrichedLead.companyWebsite = enrichedLead.companyWebsite || companyData.domain;
              enrichedLead.linkedinUrl = enrichedLead.linkedinUrl || companyData.linkedin;
              if (!sourcesUsed.includes('clearbit')) sourcesUsed.push('clearbit');
            }
          } catch (error) {
            if (!sourcesFailed.includes('clearbit')) sourcesFailed.push('clearbit');
          }
        }
      }

      enrichedLeads.push(enrichedLead);
    }

    return enrichedLeads;
  }

  /**
   * Score and filter leads based on criteria
   */
  private async scoreAndFilter(
    leads: Partial<DiscoveredLead>[],
    criteria: LeadSearchCriteria,
  ): Promise<DiscoveredLead[]> {
    const filteredLeads: DiscoveredLead[] = [];

    for (const lead of leads) {
      // Apply hard filters
      if (criteria.requireEmail && !lead.email) continue;
      if (criteria.requirePhone && !lead.phone) continue;

      // Calculate score
      const scoreResult = this.scoring.calculateScore(lead, criteria);
      
      // Apply minimum score filter
      if (criteria.minScore && scoreResult.total < criteria.minScore) continue;

      filteredLeads.push({
        fullName: lead.fullName || `${lead.firstName || ''} ${lead.lastName || ''}`.trim(),
        firstName: lead.firstName,
        lastName: lead.lastName,
        email: lead.email,
        phone: lead.phone,
        company: lead.company || 'Unknown',
        role: lead.role,
        industry: lead.industry,
        companySize: lead.companySize,
        companyWebsite: lead.companyWebsite,
        location: lead.location,
        address: lead.address,
        city: lead.city,
        region: lead.region,
        country: lead.country,
        latitude: lead.latitude,
        longitude: lead.longitude,
        distanceKm: lead.distanceKm,
        linkedinUrl: lead.linkedinUrl,
        twitterUrl: lead.twitterUrl,
        score: scoreResult.total,
        scoreBreakdown: scoreResult.breakdown,
        confidence: scoreResult.confidence,
        dataSource: lead.dataSource || [],
        discoveredAt: new Date(),
        lastVerified: lead.lastVerified,
      });
    }

    return filteredLeads;
  }

  /**
   * Build search query from criteria
   */
  private buildSearchQuery(criteria: LeadSearchCriteria): string {
    const parts: string[] = [];
    
    if (criteria.jobTitle) parts.push(criteria.jobTitle);
    if (criteria.industry) parts.push(criteria.industry);
    if (criteria.keywords?.length) parts.push(...criteria.keywords);
    
    return parts.join(' ') || 'business';
  }

  /**
   * Map industry to Google Places type
   */
  private mapIndustryToPlaceType(industry?: string): string {
    const mapping: Record<string, string> = {
      'technology': 'establishment',
      'software': 'establishment',
      'healthcare': 'health',
      'finance': 'finance',
      'real_estate': 'real_estate_agency',
      'legal': 'lawyer',
      'restaurant': 'restaurant',
      'retail': 'store',
      'manufacturing': 'establishment',
      'construction': 'general_contractor',
    };
    return mapping[industry?.toLowerCase() || ''] || 'establishment';
  }

  /**
   * Deduplicate leads by company + name
   */
  private deduplicateLeads(leads: Partial<DiscoveredLead>[]): Partial<DiscoveredLead>[] {
    const seen = new Map<string, Partial<DiscoveredLead>>();
    
    for (const lead of leads) {
      const key = `${(lead.company || '').toLowerCase()}-${(lead.fullName || '').toLowerCase()}`;
      const existing = seen.get(key);
      
      if (!existing) {
        seen.set(key, lead);
      } else {
        // Merge data from multiple sources
        seen.set(key, this.mergeLeadData(existing, lead));
      }
    }
    
    return Array.from(seen.values());
  }

  /**
   * Merge lead data from multiple sources
   */
  private mergeLeadData(
    existing: Partial<DiscoveredLead>,
    newData: Partial<DiscoveredLead>,
  ): Partial<DiscoveredLead> {
    return {
      ...existing,
      email: existing.email || newData.email,
      phone: existing.phone || newData.phone,
      linkedinUrl: existing.linkedinUrl || newData.linkedinUrl,
      companyWebsite: existing.companyWebsite || newData.companyWebsite,
      companySize: existing.companySize || newData.companySize,
      industry: existing.industry || newData.industry,
      dataSource: [...(existing.dataSource || []), ...(newData.dataSource || [])],
    };
  }

  /**
   * Generate unique search ID
   */
  private generateSearchId(): string {
    return `search_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
  }

  /**
   * Save search history for analytics
   */
  private async saveSearchHistory(
    userId: string,
    searchId: string,
    criteria: LeadSearchCriteria,
    resultsCount: number,
  ): Promise<void> {
    try {
      await this.prisma.auditLog.create({
        data: {
          userId,
          action: 'lead_discovery_search',
          entityType: 'lead_discovery',
          newValue: {
            searchId,
            criteria: JSON.parse(JSON.stringify(criteria)),
            resultsCount,
            description: `Searched for leads: ${this.buildSearchQuery(criteria)}`,
          },
        },
      });
    } catch (error) {
      this.logger.warn('Failed to save search history', error);
    }
  }
}
