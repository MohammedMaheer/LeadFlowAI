/**
 * Lead Discovery Controller
 * 
 * REST API endpoints for in-house lead discovery system.
 * Uses real data sources with OpenAI as emergency fallback only.
 */

import {
  Controller,
  Post,
  Get,
  Body,
  Query,
  HttpCode,
  HttpStatus,
  UseGuards,
  Request,
  Logger,
  ValidationPipe,
} from '@nestjs/common';
import {
  ApiTags,
  ApiOperation,
  ApiResponse,
  ApiBearerAuth,
  ApiQuery,
} from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { LeadDiscoveryService } from './lead-discovery.service';
import { LeadScoringService } from './services/lead-scoring.service';
import { GeoTargetingService } from './services/geo-targeting.service';
import { LeadEnrichmentService } from './services/lead-enrichment.service';
import { DeviceSearchProvider, DeviceSearchRequest } from './providers/device-search.provider';
import {
  DiscoverLeadsDto,
  EnrichLeadDto,
  GeocodeDto,
  DiscoveryResultDto,
} from './dto/lead-discovery.dto';

@ApiTags('Lead Discovery')
@Controller('lead-discovery')
@UseGuards(JwtAuthGuard)
@ApiBearerAuth()
export class LeadDiscoveryController {
  private readonly logger = new Logger(LeadDiscoveryController.name);

  constructor(
    private leadDiscoveryService: LeadDiscoveryService,
    private scoringService: LeadScoringService,
    private geoService: GeoTargetingService,
    private enrichmentService: LeadEnrichmentService,
    private deviceSearchProvider: DeviceSearchProvider,
  ) {}

  /**
   * Discover leads using in-house multi-source system
   */
  @Post('discover')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Discover leads',
    description: `
      Discovers high-quality leads using multiple real data sources:
      - Google Places API (local businesses)
      - Web Search APIs (Serper, SerpAPI, Brave)
      - LinkedIn APIs (Proxycurl, RapidAPI)
      - Hunter.io (email discovery)
      - Clearbit (company/person enrichment)
      
      OpenAI is used ONLY as an emergency fallback when all real sources fail.
      
      **Device Context**: Send device location for geo-targeted lead discovery.
      The mobile app can provide latitude, longitude, and network info for
      better local search results.
    `,
  })
  @ApiResponse({
    status: 200,
    description: 'Leads discovered successfully',
    type: DiscoveryResultDto,
  })
  @ApiResponse({ status: 400, description: 'Invalid search criteria' })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  async discoverLeads(
    @Body(new ValidationPipe({ transform: true })) dto: DiscoverLeadsDto,
    @Request() req: any,
  ): Promise<DiscoveryResultDto> {
    this.logger.log(`Lead discovery request from user ${req.user?.id}`);
    this.logger.debug(`Criteria: ${JSON.stringify(dto.criteria)}`);
    this.logger.debug(`Device context: ${JSON.stringify(dto.deviceContext)}`);

    const result = await this.leadDiscoveryService.discoverLeads(
      dto.criteria,
      dto.deviceContext,
    );

    this.logger.log(
      `Found ${result.total} leads in ${result.processingTime}ms. ` +
      `Sources: ${result.sourcesUsed.join(', ')}. ` +
      `AI fallback: ${result.aiGenerated}`
    );

    return result as unknown as DiscoveryResultDto;
  }

  /**
   * Quick search with just keywords
   */
  @Get('search')
  @ApiOperation({
    summary: 'Quick lead search',
    description: 'Simple search by keywords with optional location',
  })
  @ApiQuery({ name: 'q', description: 'Search query/keywords', required: true })
  @ApiQuery({ name: 'location', description: 'Location filter', required: false })
  @ApiQuery({ name: 'industry', description: 'Industry filter', required: false })
  @ApiQuery({ name: 'limit', description: 'Max results', required: false })
  @ApiResponse({ status: 200, description: 'Search results' })
  async quickSearch(
    @Query('q') query: string,
    @Query('location') location?: string,
    @Query('industry') industry?: string,
    @Query('limit') limit?: number,
  ): Promise<DiscoveryResultDto> {
    const criteria = {
      keywords: query.split(' '),
      location,
      industry,
      limit: limit ? Math.min(limit, 50) : 20,
    };

    const result = await this.leadDiscoveryService.discoverLeads(criteria);
    return result as unknown as DiscoveryResultDto;
  }

  /**
   * Enrich a single lead with additional data
   */
  @Post('enrich')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Enrich lead data',
    description: `
      Enrich a lead with additional data from multiple sources:
      - Find/verify email via Hunter.io
      - Enrich company data via Clearbit
      - Enrich person data via Clearbit
      - Find LinkedIn profile
      
      Provide as much known data as possible for best results.
    `,
  })
  @ApiResponse({ status: 200, description: 'Lead enriched successfully' })
  async enrichLead(
    @Body(new ValidationPipe({ transform: true })) dto: EnrichLeadDto,
  ) {
    const lead = {
      fullName: dto.fullName,
      email: dto.email,
      company: dto.company,
      companyWebsite: dto.companyWebsite,
      role: dto.role,
      linkedinUrl: dto.linkedinUrl,
    };

    const options = {
      findEmail: dto.findEmail ?? true,
      verifyEmail: dto.verifyEmail ?? true,
      enrichCompany: dto.enrichCompany ?? true,
      enrichPerson: dto.enrichPerson ?? true,
    };

    const result = await this.enrichmentService.enrichLead(lead, options);

    return {
      lead: result.lead,
      fieldsEnriched: result.fieldsEnriched,
      sourcesUsed: result.sourcesUsed,
      errors: result.errors,
    };
  }

  /**
   * Calculate score for a lead
   */
  @Post('score')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Calculate lead score',
    description: 'Calculate quality score for a lead based on criteria match',
  })
  async scoreLead(
    @Body() body: { lead: any; criteria: any },
  ) {
    const result = this.scoringService.calculateScore(
      body.lead,
      body.criteria || {},
    );

    return {
      score: result.total,
      category: result.category,
      confidence: result.confidence,
      breakdown: result.breakdown,
    };
  }

  /**
   * Geocode an address or reverse geocode coordinates
   */
  @Post('geocode')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Geocode location',
    description: 'Convert address to coordinates or coordinates to address',
  })
  async geocode(
    @Body(new ValidationPipe({ transform: true })) dto: GeocodeDto,
  ) {
    // Reverse geocode if coordinates provided
    if (dto.latitude !== undefined && dto.longitude !== undefined) {
      return this.geoService.reverseGeocode(dto.latitude, dto.longitude);
    }

    // Forward geocode if address provided
    if (dto.address) {
      const result = await this.geoService.forwardGeocode(dto.address);
      if (!result) {
        return { error: 'Location not found' };
      }
      return result;
    }

    return { error: 'Provide either address or coordinates' };
  }

  /**
   * Get location from IP address
   */
  @Get('location-from-ip')
  @ApiOperation({
    summary: 'Get location from IP',
    description: 'Detect location from IP address',
  })
  @ApiQuery({ name: 'ip', description: 'IP address to locate', required: false })
  async locationFromIp(
    @Query('ip') ip?: string,
    @Request() req?: any,
  ) {
    // Use provided IP or extract from request
    const ipAddress = ip || req.ip || req.connection?.remoteAddress;
    
    if (!ipAddress) {
      return { error: 'Could not determine IP address' };
    }

    const location = await this.geoService.getLocationFromIP(ipAddress);
    
    if (!location) {
      return { error: 'Could not determine location from IP' };
    }

    return location;
  }

  /**
   * Find nearby areas for expanded search
   */
  @Get('nearby-areas')
  @ApiOperation({
    summary: 'Find nearby areas',
    description: 'Get list of nearby cities/towns for expanded search',
  })
  @ApiQuery({ name: 'lat', description: 'Latitude', required: true })
  @ApiQuery({ name: 'lng', description: 'Longitude', required: true })
  @ApiQuery({ name: 'radius', description: 'Search radius in km', required: false })
  async findNearbyAreas(
    @Query('lat') lat: number,
    @Query('lng') lng: number,
    @Query('radius') radius?: number,
  ) {
    return this.geoService.findNearbyAreas(
      parseFloat(String(lat)),
      parseFloat(String(lng)),
      radius ? parseFloat(String(radius)) : 50,
    );
  }

  /**
   * Get discovery service health/status
   */
  @Get('status')
  @ApiOperation({
    summary: 'Service status',
    description: 'Check which data sources are configured and available',
  })
  async getStatus() {
    return {
      service: 'lead-discovery',
      version: '2.0.0',
      mode: 'in-house',
      aiFallback: 'openai (emergency only)',
      providers: {
        // PAID providers
        paid: {
          googlePlaces: !!process.env.GOOGLE_PLACES_API_KEY,
          hunterEmail: !!process.env.HUNTER_API_KEY,
          clearbit: !!process.env.CLEARBIT_API_KEY,
          serper: !!process.env.SERPER_API_KEY,
          serpapi: !!process.env.SERPAPI_KEY,
          braveSearch: !!process.env.BRAVE_SEARCH_API_KEY,
          proxycurl: !!process.env.PROXYCURL_API_KEY,
          rapidapi: !!process.env.RAPIDAPI_KEY,
        },
        // FREE providers (use user's internet)
        free: {
          openStreetMap: true, // Always available
          yelp: !!process.env.YELP_API_KEY, // Free tier: 5000/day
          foursquare: !!process.env.FOURSQUARE_API_KEY, // Free tier: 99k/month
          secEdgar: true, // Always available (US public companies)
          github: true, // Free tier: 60/hour
          openCorporates: true, // Free tier: 50/day
          deviceSearch: true, // Uses user's device
        },
      },
      timestamp: new Date().toISOString(),
    };
  }

  /**
   * Get device search instructions
   * Returns URLs and parsing instructions for client-side searching
   */
  @Post('device-search')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Device-side search instructions',
    description: `
      Returns search URLs and JavaScript parsing instructions for the mobile app
      to execute using the USER'S internet connection. This is FREE - no API costs.
      
      The mobile app:
      1. Opens URLs in a WebView
      2. Runs the parsing script
      3. Sends results back to this endpoint
    `,
  })
  async getDeviceSearchInstructions(
    @Body() body: { query: string; location?: string; industry?: string; jobTitle?: string },
  ): Promise<{ requests: DeviceSearchRequest[]; parsingScript: string; instructions: string }> {
    const requests = this.deviceSearchProvider.generateSearchRequests({
      query: body.query,
      location: body.location,
      industry: body.industry,
      jobTitle: body.jobTitle,
    });

    return {
      requests,
      parsingScript: this.deviceSearchProvider.getClientSideParsingScript(),
      instructions: 'Execute each URL in a WebView, run parsingScript, send results to /device-search/results',
    };
  }

  /**
   * Submit device search results
   */
  @Post('device-search/results')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Submit device search results',
    description: 'Mobile app submits parsed search results from WebView scraping',
  })
  async submitDeviceSearchResults(
    @Body() body: { results: any[] },
  ) {
    const leads = this.deviceSearchProvider.parseDeviceResults(body.results);
    
    return {
      leadsFound: leads.length,
      leads,
      message: 'Results processed successfully',
    };
  }

  /**
   * Get email guessing patterns
   */
  @Get('email-patterns')
  @ApiOperation({
    summary: 'Get email patterns',
    description: 'Generate possible email patterns for a person at a company (FREE)',
  })
  @ApiQuery({ name: 'firstName', required: true })
  @ApiQuery({ name: 'lastName', required: true })
  @ApiQuery({ name: 'domain', required: true })
  async getEmailPatterns(
    @Query('firstName') firstName: string,
    @Query('lastName') lastName: string,
    @Query('domain') domain: string,
  ) {
    const patterns = this.deviceSearchProvider.generateEmailPatterns(
      firstName,
      lastName,
      domain,
    );

    return {
      patterns,
      verification: this.deviceSearchProvider.getEmailVerificationInstructions(),
      note: 'App can verify emails using SMTP check without API costs',
    };
  }
}
