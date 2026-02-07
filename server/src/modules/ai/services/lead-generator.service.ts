import { Injectable } from '@nestjs/common';
import { AiService } from '../ai.service';

export interface GeneratedLead {
  name: string;
  email?: string;
  phone?: string;
  company: string;
  role: string;
  industry: string;
  companySize?: string;
  techStack?: string[];
  painPoints?: string[];
  score: number;
  scoreCategory: 'hot' | 'warm' | 'cold';
  outreachHypothesis: string;
  qualificationNotes: string;
}

export interface ICPCriteria {
  industry?: string;
  companySize?: string;
  geography?: string;
  roles?: string[];
  painPoints?: string[];
  keywords?: string[];
}

export interface LocationContext {
  latitude: number;
  longitude: number;
  city?: string;
  country?: string;
  areaType?: string;
}

@Injectable()
export class LeadGeneratorService {
  constructor(private aiService: AiService) {}

  /**
   * Generate leads based on ICP (Ideal Customer Profile)
   * These are PROSPECTING HYPOTHESES, not scraped data
   */
  async generateFromICP(criteria: ICPCriteria, count: number = 10): Promise<GeneratedLead[]> {
    const systemPrompt = `You are an expert B2B sales intelligence AI. Your job is to generate realistic prospecting hypotheses - potential leads that match the given criteria.

IMPORTANT: These are NOT real people. They are AI-generated prospecting profiles to help sales teams identify who to look for. Generate realistic but synthetic profiles.

For each lead, provide:
- name: Realistic professional name (diverse backgrounds)
- company: Plausible company name in the target industry
- role: Job title matching criteria
- industry: Industry sector
- companySize: Estimated employees (e.g., "10-50", "100-500")
- techStack: Array of likely technologies they use
- painPoints: Array of likely business challenges
- score: Qualification score 0-100
- scoreCategory: "hot" (80+), "warm" (50-79), "cold" (<50)
- outreachHypothesis: Why they might be interested
- qualificationNotes: Key things to verify in outreach

Make profiles varied and realistic. Include a mix of score categories.`;

    const userPrompt = `Generate ${Math.min(count, 25)} prospecting hypotheses matching:

Industry: ${criteria.industry || 'Technology / SaaS'}
Company Size: ${criteria.companySize || 'SMB to Mid-Market'}
Geography: ${criteria.geography || 'Global'}
Target Roles: ${criteria.roles?.join(', ') || 'Decision makers, C-level, Directors'}
Pain Points: ${criteria.painPoints?.join(', ') || 'Growth, efficiency, automation'}
Keywords: ${criteria.keywords?.join(', ') || 'None specified'}

Return a JSON object with a "leads" array containing the profiles.`;

    const response = await this.aiService.complete({
      systemPrompt,
      userPrompt,
      temperature: 0.9,
      maxTokens: 4000,
      responseFormat: 'json',
    });

    const result = await this.aiService.parseJsonResponse<{ leads: GeneratedLead[] }>(response);
    return result?.leads || [];
  }

  /**
   * Generate location-based leads using device geolocation
   */
  async generateFromLocation(location: LocationContext, criteria?: ICPCriteria, count: number = 10): Promise<GeneratedLead[]> {
    const systemPrompt = `You are an expert B2B sales intelligence AI with location awareness. Generate prospecting hypotheses for businesses likely to be in the given area.

Based on the location type, suggest appropriate business profiles:
- Business District: Corporate offices, professional services, finance
- Tech Park: Software companies, startups, IT services
- Industrial Zone: Manufacturing, logistics, suppliers
- Startup Hub: Early-stage companies, venture-backed, innovative
- Retail Area: Retail chains, F&B, local services

Generate realistic but SYNTHETIC profiles. These are prospecting hypotheses.`;

    const userPrompt = `Generate ${Math.min(count, 20)} prospecting hypotheses for:

Location: ${location.city || 'Unknown'}, ${location.country || 'Unknown'}
Coordinates: ${location.latitude}, ${location.longitude}
Area Type: ${location.areaType || 'Unknown - infer from coordinates'}

${criteria ? `Additional criteria:
Industry: ${criteria.industry || 'Any'}
Company Size: ${criteria.companySize || 'Any'}
Target Roles: ${criteria.roles?.join(', ') || 'Decision makers'}` : ''}

Return a JSON object with:
- "areaAnalysis": Brief analysis of the business environment
- "suggestedCategories": Array of business categories likely in this area
- "leads": Array of lead profiles`;

    const response = await this.aiService.complete({
      systemPrompt,
      userPrompt,
      temperature: 0.85,
      maxTokens: 4000,
      responseFormat: 'json',
    });

    const result = await this.aiService.parseJsonResponse<{ 
      areaAnalysis: string;
      suggestedCategories: string[];
      leads: GeneratedLead[];
    }>(response);

    return result?.leads || [];
  }

  /**
   * Enrich an existing lead with AI-generated insights
   */
  async enrichLead(lead: { name: string; company?: string; role?: string; industry?: string }): Promise<{
    companyDescription: string;
    potentialTechStack: string[];
    businessChallenges: string[];
    budgetRange: string;
    bestChannel: string;
    recommendedTone: string;
    suggestedHooks: string[];
    responselikelihood: number;
  }> {
    const systemPrompt = `You are a B2B sales intelligence AI. Analyze the lead information and generate enrichment data.

All enrichment is INFERENCE-BASED. You are making educated guesses based on:
- Role/title implications
- Industry patterns
- Company size indicators
- Common pain points for similar profiles

Be helpful but acknowledge these are hypotheses to be validated.`;

    const userPrompt = `Enrich this lead profile:

Name: ${lead.name}
Company: ${lead.company || 'Unknown'}
Role: ${lead.role || 'Unknown'}
Industry: ${lead.industry || 'Unknown'}

Provide JSON with:
- companyDescription: Brief description of likely company profile
- potentialTechStack: Array of technologies they might use
- businessChallenges: Array of likely pain points
- budgetRange: Estimated budget range for solutions
- bestChannel: whatsapp, linkedin, or email
- recommendedTone: formal, casual, friendly, or professional
- suggestedHooks: Array of conversation starters
- responselikelihood: 0-1 probability of responding`;

    const response = await this.aiService.complete({
      systemPrompt,
      userPrompt,
      temperature: 0.7,
      maxTokens: 1500,
      responseFormat: 'json',
    });

    const result = await this.aiService.parseJsonResponse<any>(response);
    return result || {
      companyDescription: 'Unable to generate description',
      potentialTechStack: [],
      businessChallenges: [],
      budgetRange: 'Unknown',
      bestChannel: 'email',
      recommendedTone: 'professional',
      suggestedHooks: [],
      responselikelihood: 0.5,
    };
  }
}
