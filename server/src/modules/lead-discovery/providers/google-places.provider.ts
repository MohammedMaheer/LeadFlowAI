/**
 * Google Places Provider
 * 
 * Uses Google Places API to discover local businesses
 * based on location, industry, and search terms.
 */

import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { HttpService } from '@nestjs/axios';
import { firstValueFrom } from 'rxjs';
import { AxiosResponse } from 'axios';
import { DiscoveredLead } from '../lead-discovery.service';

interface PlaceSearchParams {
  query: string;
  location?: string;
  latitude?: number;
  longitude?: number;
  radius?: number; // km
  type?: string;
}

interface GooglePlace {
  place_id: string;
  name: string;
  formatted_address?: string;
  geometry?: {
    location: {
      lat: number;
      lng: number;
    };
  };
  types?: string[];
  business_status?: string;
  formatted_phone_number?: string;
  international_phone_number?: string;
  website?: string;
  url?: string;
  rating?: number;
  user_ratings_total?: number;
}

@Injectable()
export class GooglePlacesProvider {
  private readonly logger = new Logger(GooglePlacesProvider.name);
  private readonly apiKey: string | undefined;
  private readonly baseUrl = 'https://maps.googleapis.com/maps/api/place';

  constructor(
    private config: ConfigService,
    private http: HttpService,
  ) {
    this.apiKey = this.config.get<string>('GOOGLE_PLACES_API_KEY');
    if (!this.apiKey) {
      this.logger.warn('Google Places API key not configured - local business search disabled');
    }
  }

  isAvailable(): boolean {
    return !!this.apiKey;
  }

  async searchBusinesses(params: PlaceSearchParams): Promise<Partial<DiscoveredLead>[]> {
    if (!this.isAvailable()) {
      return [];
    }

    const leads: Partial<DiscoveredLead>[] = [];

    try {
      // First, do a text search
      const searchResults = await this.textSearch(params);
      
      // Get details for top results (limit to avoid quota issues)
      const detailPromises = searchResults.slice(0, 20).map(place =>
        this.getPlaceDetails(place.place_id).catch(() => null)
      );
      
      const details = await Promise.all(detailPromises);

      for (const place of details) {
        if (!place) continue;

        // Extract owner/manager name from business name or use placeholder
        const businessName = place.name;
        const ownerName = this.extractOwnerName(businessName);

        leads.push({
          fullName: ownerName || 'Business Owner',
          firstName: ownerName?.split(' ')[0],
          lastName: ownerName?.split(' ').slice(1).join(' '),
          company: businessName,
          role: 'Owner/Manager',
          phone: place.formatted_phone_number || place.international_phone_number,
          companyWebsite: place.website,
          address: place.formatted_address,
          location: place.formatted_address,
          city: this.extractCity(place.formatted_address),
          latitude: place.geometry?.location.lat,
          longitude: place.geometry?.location.lng,
          distanceKm: params.latitude && params.longitude && place.geometry
            ? this.calculateDistance(
                params.latitude,
                params.longitude,
                place.geometry.location.lat,
                place.geometry.location.lng,
              )
            : undefined,
          industry: this.mapPlaceTypeToIndustry(place.types),
          dataSource: ['google_places'],
          lastVerified: new Date(),
        });
      }

      this.logger.log(`Google Places found ${leads.length} businesses`);
      return leads;

    } catch (error) {
      this.logger.error('Google Places search failed', error);
      throw error;
    }
  }

  private async textSearch(params: PlaceSearchParams): Promise<GooglePlace[]> {
    let query = params.query;
    if (params.location) {
      query += ` in ${params.location}`;
    }

    const url = `${this.baseUrl}/textsearch/json`;
    const requestParams: any = {
      query,
      key: this.apiKey,
    };

    if (params.latitude && params.longitude) {
      requestParams.location = `${params.latitude},${params.longitude}`;
      requestParams.radius = (params.radius || 50) * 1000; // Convert km to meters
    }

    if (params.type) {
      requestParams.type = params.type;
    }

    const response: AxiosResponse<{ results: GooglePlace[]; status: string }> = await firstValueFrom(
      this.http.get(url, { params: requestParams })
    );

    if (response.data.status !== 'OK' && response.data.status !== 'ZERO_RESULTS') {
      throw new Error(`Google Places API error: ${response.data.status}`);
    }

    return response.data.results || [];
  }

  private async getPlaceDetails(placeId: string): Promise<GooglePlace | null> {
    const url = `${this.baseUrl}/details/json`;
    const params = {
      place_id: placeId,
      key: this.apiKey,
      fields: 'name,formatted_address,geometry,types,formatted_phone_number,international_phone_number,website,url,rating,user_ratings_total,business_status',
    };

    const response: AxiosResponse<{ result: GooglePlace; status: string }> = await firstValueFrom(
      this.http.get(url, { params })
    );

    if (response.data.status !== 'OK') {
      return null;
    }

    return response.data.result;
  }

  private extractOwnerName(businessName: string): string | undefined {
    // Try to extract a person's name from business name
    // e.g., "John's Plumbing" -> "John"
    // e.g., "Smith & Associates" -> "Smith"
    const patterns = [
      /^([A-Z][a-z]+)'s\s/,  // John's ...
      /^([A-Z][a-z]+)\s&/,   // Smith & ...
      /^Dr\.\s([A-Z][a-z]+\s[A-Z][a-z]+)/, // Dr. John Smith
    ];

    for (const pattern of patterns) {
      const match = businessName.match(pattern);
      if (match) {
        return match[1];
      }
    }

    return undefined;
  }

  private extractCity(address?: string): string | undefined {
    if (!address) return undefined;
    const parts = address.split(',');
    if (parts.length >= 2) {
      return parts[parts.length - 3]?.trim() || parts[0].trim();
    }
    return undefined;
  }

  private mapPlaceTypeToIndustry(types?: string[]): string {
    if (!types?.length) return 'General Business';

    const typeMap: Record<string, string> = {
      'restaurant': 'Food & Beverage',
      'cafe': 'Food & Beverage',
      'bar': 'Food & Beverage',
      'store': 'Retail',
      'clothing_store': 'Retail',
      'electronics_store': 'Technology Retail',
      'hardware_store': 'Hardware/Construction',
      'health': 'Healthcare',
      'doctor': 'Healthcare',
      'dentist': 'Healthcare',
      'hospital': 'Healthcare',
      'lawyer': 'Legal Services',
      'accounting': 'Financial Services',
      'bank': 'Financial Services',
      'insurance_agency': 'Insurance',
      'real_estate_agency': 'Real Estate',
      'car_dealer': 'Automotive',
      'car_repair': 'Automotive',
      'beauty_salon': 'Beauty & Wellness',
      'gym': 'Fitness',
      'lodging': 'Hospitality',
      'hotel': 'Hospitality',
      'school': 'Education',
      'university': 'Education',
      'general_contractor': 'Construction',
      'plumber': 'Home Services',
      'electrician': 'Home Services',
    };

    for (const type of types) {
      if (typeMap[type]) {
        return typeMap[type];
      }
    }

    return 'General Business';
  }

  private calculateDistance(
    lat1: number,
    lon1: number,
    lat2: number,
    lon2: number,
  ): number {
    const R = 6371; // Earth's radius in km
    const dLat = this.toRad(lat2 - lat1);
    const dLon = this.toRad(lon2 - lon1);
    const a =
      Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos(this.toRad(lat1)) * Math.cos(this.toRad(lat2)) *
      Math.sin(dLon / 2) * Math.sin(dLon / 2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    return Math.round(R * c * 10) / 10; // Round to 1 decimal
  }

  private toRad(deg: number): number {
    return deg * (Math.PI / 180);
  }
}
