/**
 * Lead Discovery DTOs
 * 
 * Data Transfer Objects for lead discovery API endpoints.
 */

import {
  IsString,
  IsOptional,
  IsBoolean,
  IsNumber,
  IsArray,
  IsEnum,
  Min,
  Max,
  ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

/**
 * Device context from mobile app
 */
export class DeviceContextDto {
  @ApiPropertyOptional({ description: 'Device latitude coordinate' })
  @IsOptional()
  @IsNumber()
  @Min(-90)
  @Max(90)
  latitude?: number;

  @ApiPropertyOptional({ description: 'Device longitude coordinate' })
  @IsOptional()
  @IsNumber()
  @Min(-180)
  @Max(180)
  longitude?: number;

  @ApiPropertyOptional({ description: 'City from device location' })
  @IsOptional()
  @IsString()
  city?: string;

  @ApiPropertyOptional({ description: 'Region/State from device location' })
  @IsOptional()
  @IsString()
  region?: string;

  @ApiPropertyOptional({ description: 'Country from device location' })
  @IsOptional()
  @IsString()
  country?: string;

  @ApiPropertyOptional({ description: 'Network connection type', enum: ['wifi', 'cellular', '4g', '5g', 'unknown'] })
  @IsOptional()
  @IsString()
  networkType?: 'wifi' | 'cellular' | '4g' | '5g' | 'unknown';

  @ApiPropertyOptional({ description: 'Mobile carrier name' })
  @IsOptional()
  @IsString()
  carrier?: string;

  @ApiPropertyOptional({ description: 'Device IP address' })
  @IsOptional()
  @IsString()
  ipAddress?: string;

  @ApiPropertyOptional({ description: 'Device platform', enum: ['ios', 'android', 'web'] })
  @IsOptional()
  @IsString()
  platform?: 'ios' | 'android' | 'web';

  @ApiPropertyOptional({ description: 'Device timezone' })
  @IsOptional()
  @IsString()
  timezone?: string;
}

/**
 * Lead search criteria
 */
export class LeadSearchCriteriaDto {
  @ApiPropertyOptional({ description: 'Target job title (e.g., CEO, Marketing Manager)' })
  @IsOptional()
  @IsString()
  jobTitle?: string;

  @ApiPropertyOptional({ description: 'Target industry' })
  @IsOptional()
  @IsString()
  industry?: string;

  @ApiPropertyOptional({ description: 'Company size range (e.g., 11-50, 51-200)' })
  @IsOptional()
  @IsString()
  companySize?: string;

  @ApiPropertyOptional({ description: 'Search keywords', type: [String] })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  keywords?: string[];

  @ApiPropertyOptional({ description: 'Location text (city, state, country)' })
  @IsOptional()
  @IsString()
  location?: string;

  @ApiPropertyOptional({ description: 'Search radius in kilometers', default: 50 })
  @IsOptional()
  @IsNumber()
  @Min(1)
  @Max(500)
  radius?: number;

  @ApiPropertyOptional({ description: 'Use device location for search', default: false })
  @IsOptional()
  @IsBoolean()
  useDeviceLocation?: boolean;

  @ApiPropertyOptional({ description: 'Minimum lead score to return', default: 50 })
  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(100)
  minScore?: number;

  @ApiPropertyOptional({ description: 'Only return leads with email addresses', default: false })
  @IsOptional()
  @IsBoolean()
  requireEmail?: boolean;

  @ApiPropertyOptional({ description: 'Only return leads with phone numbers', default: false })
  @IsOptional()
  @IsBoolean()
  requirePhone?: boolean;

  @ApiPropertyOptional({ description: 'Maximum number of leads to return', default: 50 })
  @IsOptional()
  @IsNumber()
  @Min(1)
  @Max(100)
  limit?: number;
}

/**
 * Main request DTO for lead discovery
 */
export class DiscoverLeadsDto {
  @ApiProperty({ description: 'Search criteria for finding leads' })
  @ValidateNested()
  @Type(() => LeadSearchCriteriaDto)
  criteria: LeadSearchCriteriaDto;

  @ApiPropertyOptional({ description: 'Device context for geo-targeted search' })
  @IsOptional()
  @ValidateNested()
  @Type(() => DeviceContextDto)
  deviceContext?: DeviceContextDto;
}

/**
 * Enrichment request DTO
 */
export class EnrichLeadDto {
  @ApiPropertyOptional({ description: 'Lead full name' })
  @IsOptional()
  @IsString()
  fullName?: string;

  @ApiPropertyOptional({ description: 'Lead email address' })
  @IsOptional()
  @IsString()
  email?: string;

  @ApiPropertyOptional({ description: 'Company name' })
  @IsOptional()
  @IsString()
  company?: string;

  @ApiPropertyOptional({ description: 'Company website/domain' })
  @IsOptional()
  @IsString()
  companyWebsite?: string;

  @ApiPropertyOptional({ description: 'Job title/role' })
  @IsOptional()
  @IsString()
  role?: string;

  @ApiPropertyOptional({ description: 'LinkedIn profile URL' })
  @IsOptional()
  @IsString()
  linkedinUrl?: string;

  @ApiPropertyOptional({ description: 'Find email if missing', default: true })
  @IsOptional()
  @IsBoolean()
  findEmail?: boolean;

  @ApiPropertyOptional({ description: 'Verify existing email', default: true })
  @IsOptional()
  @IsBoolean()
  verifyEmail?: boolean;

  @ApiPropertyOptional({ description: 'Enrich company data', default: true })
  @IsOptional()
  @IsBoolean()
  enrichCompany?: boolean;

  @ApiPropertyOptional({ description: 'Enrich person data', default: true })
  @IsOptional()
  @IsBoolean()
  enrichPerson?: boolean;
}

/**
 * Geocode request DTO
 */
export class GeocodeDto {
  @ApiPropertyOptional({ description: 'Address to geocode' })
  @IsOptional()
  @IsString()
  address?: string;

  @ApiPropertyOptional({ description: 'Latitude for reverse geocoding' })
  @IsOptional()
  @IsNumber()
  latitude?: number;

  @ApiPropertyOptional({ description: 'Longitude for reverse geocoding' })
  @IsOptional()
  @IsNumber()
  longitude?: number;
}

/**
 * Response DTOs
 */
export class ScoreBreakdownDto {
  @ApiProperty()
  dataCompleteness: number;

  @ApiProperty()
  roleMatch: number;

  @ApiProperty()
  industryMatch: number;

  @ApiProperty()
  locationMatch: number;

  @ApiProperty()
  companySize: number;

  @ApiProperty()
  contactability: number;
}

export class DiscoveredLeadDto {
  @ApiProperty()
  id: string;

  @ApiProperty()
  fullName: string;

  @ApiPropertyOptional()
  email?: string;

  @ApiPropertyOptional()
  phone?: string;

  @ApiProperty()
  company: string;

  @ApiPropertyOptional()
  role?: string;

  @ApiPropertyOptional()
  industry?: string;

  @ApiPropertyOptional()
  companySize?: string;

  @ApiPropertyOptional()
  companyWebsite?: string;

  @ApiPropertyOptional()
  linkedinUrl?: string;

  @ApiPropertyOptional()
  location?: string;

  @ApiPropertyOptional()
  city?: string;

  @ApiPropertyOptional()
  distanceKm?: number;

  @ApiProperty()
  score: number;

  @ApiProperty()
  confidence: number;

  @ApiProperty({ type: ScoreBreakdownDto })
  scoreBreakdown: ScoreBreakdownDto;

  @ApiProperty({ type: [String] })
  dataSource: string[];

  @ApiPropertyOptional()
  lastVerified?: Date;

  @ApiPropertyOptional()
  notes?: string;
}

export class DiscoveryResultDto {
  @ApiProperty({ type: [DiscoveredLeadDto] })
  leads: DiscoveredLeadDto[];

  @ApiProperty()
  total: number;

  @ApiProperty({ type: [String] })
  sourcesUsed: string[];

  @ApiProperty({ type: [String] })
  sourcesFailed: string[];

  @ApiPropertyOptional()
  searchLocation?: {
    latitude: number;
    longitude: number;
    city?: string;
    region?: string;
    country?: string;
  };

  @ApiProperty()
  aiGenerated: boolean;

  @ApiProperty()
  processingTime: number;
}
