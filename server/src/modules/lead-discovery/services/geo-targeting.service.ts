/**
 * Geo-Targeting Service
 * 
 * Handles location-based operations for lead discovery.
 * Converts device coordinates to location info and calculates distances.
 */

import { Injectable, Logger } from '@nestjs/common';
import { HttpService } from '@nestjs/axios';
import { ConfigService } from '@nestjs/config';
import { firstValueFrom } from 'rxjs';
import { AxiosResponse } from 'axios';
import { DeviceContext } from '../lead-discovery.service';

export interface GeoLocation {
  latitude: number;
  longitude: number;
  city?: string;
  region?: string;
  country?: string;
  postalCode?: string;
  formattedAddress?: string;
  timezone?: string;
}

export interface NearbyArea {
  name: string;
  type: 'city' | 'town' | 'suburb' | 'district';
  distance: number;
  population?: number;
}

@Injectable()
export class GeoTargetingService {
  private readonly logger = new Logger(GeoTargetingService.name);
  private readonly googleApiKey: string;

  constructor(
    private http: HttpService,
    private config: ConfigService,
  ) {
    this.googleApiKey = this.config.get<string>('GOOGLE_PLACES_API_KEY', '');
  }

  /**
   * Reverse geocode coordinates to location info
   */
  async reverseGeocode(
    latitude: number,
    longitude: number,
  ): Promise<GeoLocation> {
    try {
      // Try Google Geocoding API first
      if (this.googleApiKey) {
        return await this.googleReverseGeocode(latitude, longitude);
      }

      // Fallback to free Nominatim API
      return await this.nominatimReverseGeocode(latitude, longitude);
    } catch (error) {
      this.logger.warn(`Reverse geocoding failed: ${error.message}`);
      return {
        latitude,
        longitude,
        formattedAddress: `${latitude}, ${longitude}`,
      };
    }
  }

  /**
   * Google Geocoding API reverse geocode
   */
  private async googleReverseGeocode(
    latitude: number,
    longitude: number,
  ): Promise<GeoLocation> {
    const response: AxiosResponse<any> = await firstValueFrom(
      this.http.get('https://maps.googleapis.com/maps/api/geocode/json', {
        params: {
          latlng: `${latitude},${longitude}`,
          key: this.googleApiKey,
        },
      })
    );

    if (response.data.status !== 'OK' || !response.data.results?.length) {
      throw new Error('No geocoding results');
    }

    const result = response.data.results[0];
    const components = result.address_components || [];

    const getComponent = (type: string): string | undefined => {
      const comp = components.find((c: any) => c.types.includes(type));
      return comp?.long_name;
    };

    return {
      latitude,
      longitude,
      city: getComponent('locality') || getComponent('administrative_area_level_2'),
      region: getComponent('administrative_area_level_1'),
      country: getComponent('country'),
      postalCode: getComponent('postal_code'),
      formattedAddress: result.formatted_address,
    };
  }

  /**
   * Free Nominatim API reverse geocode
   */
  private async nominatimReverseGeocode(
    latitude: number,
    longitude: number,
  ): Promise<GeoLocation> {
    const response: AxiosResponse<any> = await firstValueFrom(
      this.http.get('https://nominatim.openstreetmap.org/reverse', {
        params: {
          lat: latitude,
          lon: longitude,
          format: 'json',
          addressdetails: 1,
        },
        headers: {
          'User-Agent': 'LeadFlowAI/1.0',
        },
      })
    );

    const address = response.data.address || {};

    return {
      latitude,
      longitude,
      city: address.city || address.town || address.village || address.municipality,
      region: address.state || address.region,
      country: address.country,
      postalCode: address.postcode,
      formattedAddress: response.data.display_name,
    };
  }

  /**
   * Forward geocode address to coordinates
   */
  async forwardGeocode(address: string): Promise<GeoLocation | null> {
    try {
      if (this.googleApiKey) {
        return await this.googleForwardGeocode(address);
      }
      return await this.nominatimForwardGeocode(address);
    } catch (error) {
      this.logger.warn(`Forward geocoding failed: ${error.message}`);
      return null;
    }
  }

  /**
   * Google Geocoding API forward geocode
   */
  private async googleForwardGeocode(address: string): Promise<GeoLocation | null> {
    const response: AxiosResponse<any> = await firstValueFrom(
      this.http.get('https://maps.googleapis.com/maps/api/geocode/json', {
        params: {
          address,
          key: this.googleApiKey,
        },
      })
    );

    if (response.data.status !== 'OK' || !response.data.results?.length) {
      return null;
    }

    const result = response.data.results[0];
    const location = result.geometry.location;

    return {
      latitude: location.lat,
      longitude: location.lng,
      formattedAddress: result.formatted_address,
    };
  }

  /**
   * Free Nominatim API forward geocode
   */
  private async nominatimForwardGeocode(address: string): Promise<GeoLocation | null> {
    const response: AxiosResponse<any> = await firstValueFrom(
      this.http.get('https://nominatim.openstreetmap.org/search', {
        params: {
          q: address,
          format: 'json',
          limit: 1,
          addressdetails: 1,
        },
        headers: {
          'User-Agent': 'LeadFlowAI/1.0',
        },
      })
    );

    if (!response.data?.length) {
      return null;
    }

    const result = response.data[0];
    const addr = result.address || {};

    return {
      latitude: parseFloat(result.lat),
      longitude: parseFloat(result.lon),
      city: addr.city || addr.town || addr.village,
      region: addr.state || addr.region,
      country: addr.country,
      postalCode: addr.postcode,
      formattedAddress: result.display_name,
    };
  }

  /**
   * Calculate distance between two coordinates (Haversine formula)
   */
  calculateDistance(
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
    return R * c;
  }

  private toRad(deg: number): number {
    return deg * (Math.PI / 180);
  }

  /**
   * Get search location from device context or criteria
   */
  async getSearchLocation(
    deviceContext?: DeviceContext,
    locationCriteria?: string,
  ): Promise<GeoLocation | null> {
    // Prefer device location if available and enabled
    if (deviceContext?.latitude && deviceContext?.longitude) {
      return this.reverseGeocode(
        deviceContext.latitude,
        deviceContext.longitude,
      );
    }

    // Fall back to text-based location
    if (locationCriteria) {
      return this.forwardGeocode(locationCriteria);
    }

    return null;
  }

  /**
   * Find nearby areas for expanded search
   */
  async findNearbyAreas(
    latitude: number,
    longitude: number,
    radiusKm: number = 50,
  ): Promise<NearbyArea[]> {
    if (!this.googleApiKey) {
      return [];
    }

    try {
      const response: AxiosResponse<any> = await firstValueFrom(
        this.http.get('https://maps.googleapis.com/maps/api/place/nearbysearch/json', {
          params: {
            location: `${latitude},${longitude}`,
            radius: radiusKm * 1000,
            type: 'locality',
            key: this.googleApiKey,
          },
        })
      );

      if (response.data.status !== 'OK') {
        return [];
      }

      return response.data.results.map((place: any) => ({
        name: place.name,
        type: this.inferAreaType(place),
        distance: this.calculateDistance(
          latitude,
          longitude,
          place.geometry.location.lat,
          place.geometry.location.lng,
        ),
      })).sort((a: NearbyArea, b: NearbyArea) => a.distance - b.distance);
    } catch (error) {
      this.logger.warn(`Failed to find nearby areas: ${error.message}`);
      return [];
    }
  }

  /**
   * Infer area type from Google Places data
   */
  private inferAreaType(place: any): 'city' | 'town' | 'suburb' | 'district' {
    const types = place.types || [];
    
    if (types.includes('locality')) {
      // Check if it's a major city by rating/reviews
      if (place.user_ratings_total > 10000) return 'city';
      return 'town';
    }
    if (types.includes('sublocality') || types.includes('neighborhood')) {
      return 'suburb';
    }
    return 'district';
  }

  /**
   * Build location search queries for multiple areas
   */
  buildSearchQueries(
    baseQuery: string,
    location: GeoLocation,
    nearbyAreas: NearbyArea[] = [],
  ): string[] {
    const queries: string[] = [];

    // Main location query
    if (location.city) {
      queries.push(`${baseQuery} in ${location.city}`);
    }
    if (location.region && location.region !== location.city) {
      queries.push(`${baseQuery} in ${location.region}`);
    }

    // Nearby areas (limit to top 3)
    for (const area of nearbyAreas.slice(0, 3)) {
      if (area.name !== location.city) {
        queries.push(`${baseQuery} in ${area.name}`);
      }
    }

    return queries;
  }

  /**
   * Detect user's location from IP address
   */
  async getLocationFromIP(ipAddress: string): Promise<GeoLocation | null> {
    try {
      // Use free ip-api.com service
      const response: AxiosResponse<any> = await firstValueFrom(
        this.http.get(`http://ip-api.com/json/${ipAddress}`, {
          timeout: 5000,
        })
      );

      if (response.data.status !== 'success') {
        return null;
      }

      return {
        latitude: response.data.lat,
        longitude: response.data.lon,
        city: response.data.city,
        region: response.data.regionName,
        country: response.data.country,
        postalCode: response.data.zip,
        timezone: response.data.timezone,
      };
    } catch (error) {
      this.logger.warn(`IP geolocation failed: ${error.message}`);
      return null;
    }
  }

  /**
   * Validate and normalize coordinates
   */
  validateCoordinates(lat?: number, lon?: number): boolean {
    if (lat === undefined || lon === undefined) return false;
    if (lat < -90 || lat > 90) return false;
    if (lon < -180 || lon > 180) return false;
    return true;
  }

  /**
   * Get bounding box for radius search
   */
  getBoundingBox(
    latitude: number,
    longitude: number,
    radiusKm: number,
  ): {
    north: number;
    south: number;
    east: number;
    west: number;
  } {
    // Approximate: 1 degree latitude = 111 km
    // Longitude varies with latitude
    const latDelta = radiusKm / 111;
    const lonDelta = radiusKm / (111 * Math.cos(this.toRad(latitude)));

    return {
      north: latitude + latDelta,
      south: latitude - latDelta,
      east: longitude + lonDelta,
      west: longitude - lonDelta,
    };
  }
}
