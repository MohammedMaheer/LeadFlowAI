/**
 * Lead Discovery Module
 * 
 * In-house AI-free lead discovery engine that uses real data sources:
 * - Google Places API for local businesses
 * - Hunter.io for email discovery
 * - Clearbit for company enrichment
 * - Web search for additional data
 * - Device location for geo-targeted results
 * 
 * FREE sources (use user's internet):
 * - OpenStreetMap for businesses
 * - Yelp/Foursquare free tiers
 * - SEC EDGAR for public companies
 * - GitHub for tech leads
 * - Device-side web scraping
 * 
 * OpenAI is used only as emergency fallback when real sources fail
 */

import { Module } from '@nestjs/common';
import { HttpModule } from '@nestjs/axios';
import { LeadDiscoveryService } from './lead-discovery.service';
import { LeadDiscoveryController } from './lead-discovery.controller';
import { GooglePlacesProvider } from './providers/google-places.provider';
import { HunterEmailProvider } from './providers/hunter-email.provider';
import { ClearbitProvider } from './providers/clearbit.provider';
import { WebSearchProvider } from './providers/web-search.provider';
import { LinkedInProvider } from './providers/linkedin.provider';
import { FreeDirectoriesProvider } from './providers/free-directories.provider';
import { DeviceSearchProvider } from './providers/device-search.provider';
import { PublicDataProvider } from './providers/public-data.provider';
import { LeadScoringService } from './services/lead-scoring.service';
import { LeadEnrichmentService } from './services/lead-enrichment.service';
import { GeoTargetingService } from './services/geo-targeting.service';
import { PrismaModule } from '../../prisma/prisma.module';
import { AiModule } from '../ai/ai.module';

@Module({
  imports: [
    HttpModule.register({
      timeout: 30000,
      maxRedirects: 5,
    }),
    PrismaModule,
    AiModule, // For OpenAI fallback only
  ],
  controllers: [LeadDiscoveryController],
  providers: [
    LeadDiscoveryService,
    // Paid providers (optional)
    GooglePlacesProvider,
    HunterEmailProvider,
    ClearbitProvider,
    WebSearchProvider,
    LinkedInProvider,
    // FREE providers (use user's internet)
    FreeDirectoriesProvider,
    DeviceSearchProvider,
    PublicDataProvider,
    // Services
    LeadScoringService,
    LeadEnrichmentService,
    GeoTargetingService,
  ],
  exports: [LeadDiscoveryService, LeadScoringService, DeviceSearchProvider],
})
export class LeadDiscoveryModule {}
