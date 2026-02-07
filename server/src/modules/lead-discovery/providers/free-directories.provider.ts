/**
 * Free Directories Provider
 * 
 * Uses FREE public APIs and directories to discover businesses:
 * - Yelp Fusion API (free tier: 5000 calls/day)
 * - Foursquare Places API (free tier: 50 calls/day, 99k/month)
 * - OpenStreetMap Nominatim (completely free)
 * - Yellow Pages scraping (public data)
 * 
 * NO PAID APIS - Uses user's internet connection for free data
 */

import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { HttpService } from '@nestjs/axios';
import { firstValueFrom } from 'rxjs';
import { AxiosResponse } from 'axios';
import { DiscoveredLead } from '../lead-discovery.service';

interface DirectorySearchParams {
  query: string;
  latitude?: number;
  longitude?: number;
  location?: string;
  radius?: number; // km
  category?: string;
}

@Injectable()
export class FreeDirectoriesProvider {
  private readonly logger = new Logger(FreeDirectoriesProvider.name);
  private readonly yelpApiKey: string | undefined;
  private readonly foursquareApiKey: string | undefined;

  constructor(
    private config: ConfigService,
    private http: HttpService,
  ) {
    // These have generous FREE tiers
    this.yelpApiKey = this.config.get<string>('YELP_API_KEY');
    this.foursquareApiKey = this.config.get<string>('FOURSQUARE_API_KEY');
    
    this.logger.log('Free directories provider initialized');
  }

  isAvailable(): boolean {
    // OpenStreetMap is always available (no API key needed)
    return true;
  }

  /**
   * Search all free directories
   */
  async searchBusinesses(params: DirectorySearchParams): Promise<Partial<DiscoveredLead>[]> {
    const leads: Partial<DiscoveredLead>[] = [];

    // Try all sources in parallel
    const [osmResults, yelpResults, foursquareResults] = await Promise.allSettled([
      this.searchOpenStreetMap(params),
      this.searchYelp(params),
      this.searchFoursquare(params),
    ]);

    if (osmResults.status === 'fulfilled') {
      leads.push(...osmResults.value);
    }
    if (yelpResults.status === 'fulfilled') {
      leads.push(...yelpResults.value);
    }
    if (foursquareResults.status === 'fulfilled') {
      leads.push(...foursquareResults.value);
    }

    this.logger.log(`Free directories found ${leads.length} leads`);
    return leads;
  }

  /**
   * OpenStreetMap Overpass API - COMPLETELY FREE
   * No API key required, no rate limits (be reasonable)
   */
  private async searchOpenStreetMap(params: DirectorySearchParams): Promise<Partial<DiscoveredLead>[]> {
    const leads: Partial<DiscoveredLead>[] = [];

    try {
      const { latitude, longitude, radius = 10, query } = params;
      
      if (!latitude || !longitude) {
        // Use Nominatim to geocode location
        if (params.location) {
          const geocoded = await this.nominatimGeocode(params.location);
          if (!geocoded) return [];
          params.latitude = geocoded.lat;
          params.longitude = geocoded.lon;
        } else {
          return [];
        }
      }

      // Overpass API query for businesses
      const radiusMeters = (radius || 10) * 1000;
      const overpassQuery = `
        [out:json][timeout:25];
        (
          node["name"]["shop"](around:${radiusMeters},${params.latitude},${params.longitude});
          node["name"]["office"](around:${radiusMeters},${params.latitude},${params.longitude});
          node["name"]["amenity"~"restaurant|cafe|bank|pharmacy"](around:${radiusMeters},${params.latitude},${params.longitude});
          way["name"]["shop"](around:${radiusMeters},${params.latitude},${params.longitude});
          way["name"]["office"](around:${radiusMeters},${params.latitude},${params.longitude});
        );
        out center meta;
      `;

      const response: AxiosResponse<any> = await firstValueFrom(
        this.http.post('https://overpass-api.de/api/interpreter', overpassQuery, {
          headers: { 'Content-Type': 'text/plain' },
          timeout: 30000,
        })
      );

      const elements = response.data?.elements || [];
      
      for (const element of elements.slice(0, 50)) {
        const tags = element.tags || {};
        const name = tags.name;
        
        if (!name) continue;

        // Filter by query if provided
        if (query && !this.matchesQuery(name, tags, query)) {
          continue;
        }

        const lat = element.lat || element.center?.lat;
        const lon = element.lon || element.center?.lon;

        leads.push({
          fullName: tags['contact:name'] || tags.operator || 'Business Owner',
          company: name,
          role: 'Owner/Manager',
          phone: tags.phone || tags['contact:phone'],
          companyWebsite: tags.website || tags['contact:website'],
          address: this.buildAddress(tags),
          location: this.buildAddress(tags),
          latitude: lat,
          longitude: lon,
          industry: this.mapOsmTypeToIndustry(tags),
          dataSource: ['openstreetmap'],
          confidence: 0.6,
        });
      }

      this.logger.log(`OpenStreetMap found ${leads.length} businesses`);
    } catch (error) {
      this.logger.warn(`OpenStreetMap search failed: ${error.message}`);
    }

    return leads;
  }

  /**
   * Nominatim geocoding - FREE
   */
  private async nominatimGeocode(location: string): Promise<{ lat: number; lon: number } | null> {
    try {
      const response: AxiosResponse<any> = await firstValueFrom(
        this.http.get('https://nominatim.openstreetmap.org/search', {
          params: {
            q: location,
            format: 'json',
            limit: 1,
          },
          headers: {
            'User-Agent': 'LeadFlowAI/1.0 (lead discovery app)',
          },
        })
      );

      if (response.data?.length > 0) {
        return {
          lat: parseFloat(response.data[0].lat),
          lon: parseFloat(response.data[0].lon),
        };
      }
    } catch (error) {
      this.logger.warn(`Nominatim geocoding failed: ${error.message}`);
    }
    return null;
  }

  /**
   * Yelp Fusion API - FREE TIER: 5000 calls/day
   */
  private async searchYelp(params: DirectorySearchParams): Promise<Partial<DiscoveredLead>[]> {
    if (!this.yelpApiKey) {
      return [];
    }

    const leads: Partial<DiscoveredLead>[] = [];

    try {
      const searchParams: any = {
        term: params.query || 'business',
        limit: 50,
        radius: Math.min((params.radius || 10) * 1000, 40000), // Max 40km
      };

      if (params.latitude && params.longitude) {
        searchParams.latitude = params.latitude;
        searchParams.longitude = params.longitude;
      } else if (params.location) {
        searchParams.location = params.location;
      } else {
        return [];
      }

      const response: AxiosResponse<any> = await firstValueFrom(
        this.http.get('https://api.yelp.com/v3/businesses/search', {
          params: searchParams,
          headers: {
            'Authorization': `Bearer ${this.yelpApiKey}`,
          },
        })
      );

      const businesses = response.data?.businesses || [];

      for (const biz of businesses) {
        leads.push({
          fullName: 'Business Owner',
          company: biz.name,
          role: 'Owner/Manager',
          phone: biz.phone || biz.display_phone,
          companyWebsite: biz.url, // Yelp page
          address: biz.location?.display_address?.join(', '),
          location: biz.location?.display_address?.join(', '),
          city: biz.location?.city,
          latitude: biz.coordinates?.latitude,
          longitude: biz.coordinates?.longitude,
          industry: biz.categories?.[0]?.title,
          dataSource: ['yelp'],
          confidence: 0.7,
        });
      }

      this.logger.log(`Yelp found ${leads.length} businesses`);
    } catch (error) {
      this.logger.warn(`Yelp search failed: ${error.message}`);
    }

    return leads;
  }

  /**
   * Foursquare Places API - FREE TIER: 99,000 calls/month
   */
  private async searchFoursquare(params: DirectorySearchParams): Promise<Partial<DiscoveredLead>[]> {
    if (!this.foursquareApiKey) {
      return [];
    }

    const leads: Partial<DiscoveredLead>[] = [];

    try {
      const searchParams: any = {
        query: params.query || 'business',
        limit: 50,
        radius: (params.radius || 10) * 1000,
      };

      if (params.latitude && params.longitude) {
        searchParams.ll = `${params.latitude},${params.longitude}`;
      } else if (params.location) {
        searchParams.near = params.location;
      } else {
        return [];
      }

      const response: AxiosResponse<any> = await firstValueFrom(
        this.http.get('https://api.foursquare.com/v3/places/search', {
          params: searchParams,
          headers: {
            'Authorization': this.foursquareApiKey,
            'Accept': 'application/json',
          },
        })
      );

      const places = response.data?.results || [];

      for (const place of places) {
        leads.push({
          fullName: 'Business Owner',
          company: place.name,
          role: 'Owner/Manager',
          phone: place.tel,
          companyWebsite: place.website,
          address: place.location?.formatted_address,
          location: place.location?.formatted_address,
          city: place.location?.locality,
          latitude: place.geocodes?.main?.latitude,
          longitude: place.geocodes?.main?.longitude,
          industry: place.categories?.[0]?.name,
          dataSource: ['foursquare'],
          confidence: 0.7,
        });
      }

      this.logger.log(`Foursquare found ${leads.length} businesses`);
    } catch (error) {
      this.logger.warn(`Foursquare search failed: ${error.message}`);
    }

    return leads;
  }

  /**
   * Check if business matches query
   */
  private matchesQuery(name: string, tags: any, query: string): boolean {
    const searchTerms = query.toLowerCase().split(' ');
    const searchable = [
      name,
      tags.shop,
      tags.office,
      tags.amenity,
      tags.cuisine,
      tags.description,
    ].filter(Boolean).join(' ').toLowerCase();

    return searchTerms.some(term => searchable.includes(term));
  }

  /**
   * Build address from OSM tags
   */
  private buildAddress(tags: any): string {
    const parts = [
      tags['addr:housenumber'],
      tags['addr:street'],
      tags['addr:city'],
      tags['addr:state'],
      tags['addr:postcode'],
    ].filter(Boolean);
    return parts.join(', ') || tags['addr:full'] || '';
  }

  /**
   * Map OSM type to industry
   */
  private mapOsmTypeToIndustry(tags: any): string {
    if (tags.shop) return `Retail - ${tags.shop}`;
    if (tags.office) return `Office - ${tags.office}`;
    if (tags.amenity) return tags.amenity;
    if (tags.cuisine) return `Restaurant - ${tags.cuisine}`;
    return 'Business';
  }
}
