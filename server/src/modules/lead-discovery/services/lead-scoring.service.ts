/**
 * Lead Scoring Service
 * 
 * Algorithmic lead scoring without AI dependency.
 * Uses configurable weights and business rules to calculate quality scores.
 */

import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { DiscoveredLead, LeadSearchCriteria, ScoreBreakdown } from '../lead-discovery.service';

interface ScoringResult {
  total: number;
  breakdown: ScoreBreakdown;
  confidence: number;
  category: 'hot' | 'warm' | 'cold';
}

interface ScoringWeights {
  dataCompleteness: number;
  roleMatch: number;
  industryMatch: number;
  locationMatch: number;
  companySize: number;
  contactability: number;
}

@Injectable()
export class LeadScoringService {
  private readonly logger = new Logger(LeadScoringService.name);
  private readonly weights: ScoringWeights;

  // Decision maker job titles (higher scores)
  private readonly decisionMakerTitles = [
    'ceo', 'cto', 'cfo', 'coo', 'cmo', 'cio', 'chief',
    'founder', 'co-founder', 'owner', 'president',
    'director', 'vp', 'vice president', 'head of',
    'general manager', 'managing director', 'partner',
  ];

  // Influencer job titles (medium scores)
  private readonly influencerTitles = [
    'manager', 'lead', 'senior', 'principal',
    'architect', 'specialist', 'consultant',
    'supervisor', 'coordinator',
  ];

  constructor(private config: ConfigService) {
    // Default weights (can be configured via env)
    this.weights = {
      dataCompleteness: 25,
      roleMatch: 25,
      industryMatch: 15,
      locationMatch: 15,
      companySize: 10,
      contactability: 10,
    };
  }

  /**
   * Calculate comprehensive lead score
   */
  calculateScore(
    lead: Partial<DiscoveredLead>,
    criteria: LeadSearchCriteria,
  ): ScoringResult {
    const breakdown: ScoreBreakdown = {
      dataCompleteness: this.scoreDataCompleteness(lead),
      roleMatch: this.scoreRoleMatch(lead, criteria),
      industryMatch: this.scoreIndustryMatch(lead, criteria),
      locationMatch: this.scoreLocationMatch(lead, criteria),
      companySize: this.scoreCompanySize(lead, criteria),
      contactability: this.scoreContactability(lead),
    };

    // Calculate weighted total
    const total = Math.round(
      (breakdown.dataCompleteness * this.weights.dataCompleteness +
       breakdown.roleMatch * this.weights.roleMatch +
       breakdown.industryMatch * this.weights.industryMatch +
       breakdown.locationMatch * this.weights.locationMatch +
       breakdown.companySize * this.weights.companySize +
       breakdown.contactability * this.weights.contactability) / 100
    );

    // Calculate confidence based on data sources and completeness
    const confidence = this.calculateConfidence(lead, breakdown);

    // Categorize
    const category = this.categorize(total);

    return { total, breakdown, confidence, category };
  }

  /**
   * Score data completeness (0-100)
   */
  private scoreDataCompleteness(lead: Partial<DiscoveredLead>): number {
    const fields = [
      { value: lead.fullName, weight: 15 },
      { value: lead.email, weight: 20 },
      { value: lead.phone, weight: 15 },
      { value: lead.company, weight: 15 },
      { value: lead.role, weight: 10 },
      { value: lead.industry, weight: 5 },
      { value: lead.location, weight: 5 },
      { value: lead.companyWebsite, weight: 5 },
      { value: lead.linkedinUrl, weight: 10 },
    ];

    let score = 0;
    for (const field of fields) {
      if (field.value && String(field.value).trim() !== '') {
        score += field.weight;
      }
    }

    return score;
  }

  /**
   * Score role/title match (0-100)
   */
  private scoreRoleMatch(
    lead: Partial<DiscoveredLead>,
    criteria: LeadSearchCriteria,
  ): number {
    const role = (lead.role || '').toLowerCase();
    
    // If criteria specifies a job title, check for match
    if (criteria.jobTitle) {
      const targetTitle = criteria.jobTitle.toLowerCase();
      
      // Exact match
      if (role.includes(targetTitle)) {
        return 100;
      }
      
      // Partial match
      const titleWords = targetTitle.split(' ');
      const matchingWords = titleWords.filter(word => role.includes(word));
      if (matchingWords.length > 0) {
        return 60 + (matchingWords.length / titleWords.length) * 30;
      }
    }

    // Score based on decision-maker status
    if (this.isDecisionMaker(role)) {
      return 90;
    }
    if (this.isInfluencer(role)) {
      return 70;
    }
    if (role) {
      return 50;
    }

    return 30; // Unknown role
  }

  /**
   * Check if role indicates decision maker
   */
  private isDecisionMaker(role: string): boolean {
    return this.decisionMakerTitles.some(title => role.includes(title));
  }

  /**
   * Check if role indicates influencer
   */
  private isInfluencer(role: string): boolean {
    return this.influencerTitles.some(title => role.includes(title));
  }

  /**
   * Score industry match (0-100)
   */
  private scoreIndustryMatch(
    lead: Partial<DiscoveredLead>,
    criteria: LeadSearchCriteria,
  ): number {
    if (!criteria.industry) {
      return 70; // No industry filter, neutral score
    }

    const targetIndustry = criteria.industry.toLowerCase();
    const leadIndustry = (lead.industry || '').toLowerCase();

    if (!leadIndustry) {
      return 50; // Unknown industry
    }

    // Exact match
    if (leadIndustry.includes(targetIndustry) || targetIndustry.includes(leadIndustry)) {
      return 100;
    }

    // Related industries mapping
    const relatedIndustries: Record<string, string[]> = {
      'technology': ['software', 'it', 'tech', 'saas', 'internet', 'digital'],
      'healthcare': ['medical', 'health', 'pharma', 'hospital', 'biotech'],
      'finance': ['banking', 'fintech', 'insurance', 'investment', 'financial'],
      'retail': ['ecommerce', 'commerce', 'shop', 'store', 'consumer'],
      'manufacturing': ['industrial', 'production', 'factory', 'automotive'],
      'real estate': ['property', 'construction', 'housing', 'development'],
    };

    for (const [industry, related] of Object.entries(relatedIndustries)) {
      if (targetIndustry.includes(industry) || related.some(r => targetIndustry.includes(r))) {
        if (leadIndustry.includes(industry) || related.some(r => leadIndustry.includes(r))) {
          return 80; // Related industry
        }
      }
    }

    return 40; // Different industry
  }

  /**
   * Score location match (0-100)
   */
  private scoreLocationMatch(
    lead: Partial<DiscoveredLead>,
    criteria: LeadSearchCriteria,
  ): number {
    if (!criteria.location && !criteria.useDeviceLocation) {
      return 70; // No location filter, neutral score
    }

    const leadLocation = (lead.location || lead.city || '').toLowerCase();
    
    if (!leadLocation) {
      return 50; // Unknown location
    }

    // If device location with distance
    if (lead.distanceKm !== undefined) {
      const radius = criteria.radius || 50;
      if (lead.distanceKm <= radius * 0.5) {
        return 100; // Very close
      }
      if (lead.distanceKm <= radius) {
        return 80; // Within radius
      }
      if (lead.distanceKm <= radius * 2) {
        return 60; // Nearby
      }
      return 40; // Far
    }

    // Text-based location match
    if (criteria.location) {
      const targetLocation = criteria.location.toLowerCase();
      
      // Same city/region
      if (leadLocation.includes(targetLocation) || targetLocation.includes(leadLocation)) {
        return 100;
      }
      
      // Check for partial match (state, country)
      const locationParts = targetLocation.split(',').map(s => s.trim());
      const leadParts = leadLocation.split(',').map(s => s.trim());
      
      for (const target of locationParts) {
        for (const leadPart of leadParts) {
          if (target.includes(leadPart) || leadPart.includes(target)) {
            return 75;
          }
        }
      }
    }

    return 50;
  }

  /**
   * Score company size match (0-100)
   */
  private scoreCompanySize(
    lead: Partial<DiscoveredLead>,
    criteria: LeadSearchCriteria,
  ): number {
    if (!criteria.companySize) {
      return 70; // No size filter, neutral score
    }

    const leadSize = lead.companySize;
    if (!leadSize) {
      return 50; // Unknown size
    }

    // Parse criteria size
    const targetRange = this.parseSizeRange(criteria.companySize);
    const leadRange = this.parseSizeRange(leadSize);

    if (!targetRange || !leadRange) {
      return 50;
    }

    // Check overlap
    if (leadRange.max >= targetRange.min && leadRange.min <= targetRange.max) {
      return 100; // Perfect match
    }

    // Check proximity
    const diff = Math.min(
      Math.abs(leadRange.min - targetRange.max),
      Math.abs(leadRange.max - targetRange.min)
    );

    if (diff < 50) return 80;
    if (diff < 200) return 60;
    
    return 40;
  }

  /**
   * Parse company size string to range
   */
  private parseSizeRange(size: string): { min: number; max: number } | null {
    const sizeMap: Record<string, { min: number; max: number }> = {
      '1-10': { min: 1, max: 10 },
      '11-50': { min: 11, max: 50 },
      '51-200': { min: 51, max: 200 },
      '201-500': { min: 201, max: 500 },
      '501-1000': { min: 501, max: 1000 },
      '1001-5000': { min: 1001, max: 5000 },
      '5001-10000': { min: 5001, max: 10000 },
      '10000+': { min: 10000, max: 100000 },
    };

    // Try exact match
    for (const [key, range] of Object.entries(sizeMap)) {
      if (size.toLowerCase().includes(key.toLowerCase()) ||
          key.toLowerCase().includes(size.toLowerCase())) {
        return range;
      }
    }

    // Try to parse number ranges
    const rangeMatch = size.match(/(\d+)\s*[-to]+\s*(\d+)/i);
    if (rangeMatch) {
      return { min: parseInt(rangeMatch[1]), max: parseInt(rangeMatch[2]) };
    }

    // Single number
    const numMatch = size.match(/(\d+)/);
    if (numMatch) {
      const num = parseInt(numMatch[1]);
      return { min: num, max: num };
    }

    return null;
  }

  /**
   * Score contactability (0-100)
   */
  private scoreContactability(lead: Partial<DiscoveredLead>): number {
    let score = 0;

    // Email is most valuable
    if (lead.email) {
      score += 40;
      // Verified email bonus
      if (lead.lastVerified) {
        score += 10;
      }
    }

    // Phone is highly valuable
    if (lead.phone) {
      score += 30;
    }

    // LinkedIn for professional reach
    if (lead.linkedinUrl) {
      score += 15;
    }

    // Company website for research
    if (lead.companyWebsite) {
      score += 5;
    }

    return Math.min(score, 100);
  }

  /**
   * Calculate confidence score
   */
  private calculateConfidence(
    lead: Partial<DiscoveredLead>,
    breakdown: ScoreBreakdown,
  ): number {
    let confidence = 0;

    // Multiple data sources increase confidence
    const sourceCount = lead.dataSource?.length || 1;
    confidence += Math.min(sourceCount * 20, 40);

    // High data completeness increases confidence
    if (breakdown.dataCompleteness >= 80) {
      confidence += 30;
    } else if (breakdown.dataCompleteness >= 50) {
      confidence += 15;
    }

    // Verified data increases confidence
    if (lead.lastVerified) {
      confidence += 20;
    }

    // Contact info increases confidence
    if (lead.email && lead.phone) {
      confidence += 10;
    }

    return Math.min(confidence, 100) / 100; // Return as decimal
  }

  /**
   * Categorize lead based on score
   */
  private categorize(score: number): 'hot' | 'warm' | 'cold' {
    if (score >= 75) return 'hot';
    if (score >= 50) return 'warm';
    return 'cold';
  }
}
