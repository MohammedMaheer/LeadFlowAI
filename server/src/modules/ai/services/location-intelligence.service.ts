import { Injectable } from '@nestjs/common';
import { AiService } from '../ai.service';

export interface LocationAnalysis {
  areaType: 'business_district' | 'tech_park' | 'industrial_zone' | 'startup_hub' | 'retail_area' | 'residential' | 'mixed';
  confidence: number;
  suggestedBusinessTypes: string[];
  idealBuyerPersonas: string[];
  decisionMakerRoles: string[];
  localInsights: string;
  bestOutreachChannels: string[];
}

@Injectable()
export class LocationIntelligenceService {
  constructor(private aiService: AiService) {}

  /**
   * Analyze a location to determine business context
   */
  async analyzeLocation(location: {
    latitude: number;
    longitude: number;
    city?: string;
    state?: string;
    country?: string;
    address?: string;
  }): Promise<LocationAnalysis> {
    const systemPrompt = `You are a location intelligence AI for B2B sales. Analyze geographic coordinates and location data to understand the business environment.

Area type classifications:
- business_district: Corporate HQs, professional services, banks, law firms
- tech_park: Software companies, IT services, tech startups, R&D centers
- industrial_zone: Manufacturing, logistics, warehouses, suppliers
- startup_hub: Co-working spaces, accelerators, early-stage companies
- retail_area: Retail chains, restaurants, consumer services
- residential: Limited B2B potential
- mixed: Combination of multiple types

Consider:
- Geographic region characteristics
- City/area economic profile
- Common industries in the region
- Local business culture and preferences`;

    const userPrompt = `Analyze this location for B2B prospecting:

Coordinates: ${location.latitude}, ${location.longitude}
City: ${location.city || 'Unknown'}
State/Region: ${location.state || 'Unknown'}
Country: ${location.country || 'Unknown'}
Address: ${location.address || 'Not provided'}

Return JSON with:
- areaType: Classification of the area
- confidence: 0-1 confidence in classification
- suggestedBusinessTypes: Array of business categories likely here
- idealBuyerPersonas: Array of buyer persona descriptions
- decisionMakerRoles: Array of job titles to target
- localInsights: Brief insight about doing business in this area
- bestOutreachChannels: Recommended channels for this region`;

    const response = await this.aiService.complete({
      systemPrompt,
      userPrompt,
      temperature: 0.6,
      maxTokens: 1000,
      responseFormat: 'json',
    });

    const result = await this.aiService.parseJsonResponse<LocationAnalysis>(response);
    
    return result || this.getDefaultAnalysis(location);
  }

  /**
   * Get nearby business categories based on location type
   */
  getBusinessCategoriesForArea(areaType: string): string[] {
    const categoryMap: Record<string, string[]> = {
      business_district: [
        'Financial Services',
        'Legal Services',
        'Consulting',
        'Corporate Services',
        'Insurance',
        'Real Estate',
      ],
      tech_park: [
        'Software Development',
        'IT Services',
        'SaaS Companies',
        'Data Analytics',
        'Cybersecurity',
        'Cloud Services',
      ],
      industrial_zone: [
        'Manufacturing',
        'Logistics',
        'Distribution',
        'Packaging',
        'Equipment',
        'Construction',
      ],
      startup_hub: [
        'Tech Startups',
        'Fintech',
        'HealthTech',
        'E-commerce',
        'MarTech',
        'EdTech',
      ],
      retail_area: [
        'Retail Chains',
        'F&B',
        'Hospitality',
        'Consumer Services',
        'Healthcare Clinics',
        'Fitness',
      ],
    };

    return categoryMap[areaType] || categoryMap.business_district;
  }

  /**
   * Calculate distance between two coordinates (in km)
   */
  calculateDistance(
    lat1: number,
    lon1: number,
    lat2: number,
    lon2: number
  ): number {
    const R = 6371; // Earth's radius in km
    const dLat = this.deg2rad(lat2 - lat1);
    const dLon = this.deg2rad(lon2 - lon1);
    const a =
      Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos(this.deg2rad(lat1)) *
        Math.cos(this.deg2rad(lat2)) *
        Math.sin(dLon / 2) *
        Math.sin(dLon / 2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    return R * c;
  }

  private deg2rad(deg: number): number {
    return deg * (Math.PI / 180);
  }

  private getDefaultAnalysis(location: { country?: string }): LocationAnalysis {
    return {
      areaType: 'mixed',
      confidence: 0.3,
      suggestedBusinessTypes: ['Professional Services', 'Technology', 'Consulting'],
      idealBuyerPersonas: ['Mid-market companies looking to scale', 'Enterprises optimizing operations'],
      decisionMakerRoles: ['CEO', 'COO', 'CTO', 'VP of Sales', 'Director of Operations'],
      localInsights: 'General business area - recommend starting with professional outreach via LinkedIn or email.',
      bestOutreachChannels: ['linkedin', 'email'],
    };
  }
}
