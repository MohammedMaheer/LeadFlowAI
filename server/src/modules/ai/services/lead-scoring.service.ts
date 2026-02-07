import { Injectable } from '@nestjs/common';
import { AiService } from '../ai.service';

export interface ScoreResult {
  score: number;
  category: 'hot' | 'warm' | 'cold';
  reasoning: string;
  factors: {
    factor: string;
    impact: 'positive' | 'negative' | 'neutral';
    weight: number;
  }[];
}

@Injectable()
export class LeadScoringService {
  constructor(private aiService: AiService) {}

  /**
   * Score a lead using AI analysis
   */
  async scoreLead(lead: {
    name: string;
    email?: string;
    company?: string;
    role?: string;
    industry?: string;
    companySize?: string;
    source?: string;
    notes?: string;
    messageHistory?: { outcome: string; channel: string }[];
  }): Promise<ScoreResult> {
    const systemPrompt = `You are a lead scoring AI. Analyze leads and assign a score from 0-100.

Scoring criteria:
- Hot (80-100): Decision maker at relevant company, clear buying signals, engaged
- Warm (50-79): Mid-level professional, some interest shown, relevant industry  
- Cold (0-49): Low seniority, irrelevant industry, no engagement

Score factors (weighted):
- Role/Seniority (25%): C-level, VP, Director = high; Manager = medium; Individual contributor = low
- Company fit (25%): Size, industry, growth stage
- Engagement signals (30%): Response rate, interaction quality
- Source quality (10%): Referral > Inbound > Outbound > Cold
- Timing (10%): Recent activity, buying signals

Be objective and provide clear reasoning.`;

    const userPrompt = `Score this lead:

Name: ${lead.name}
Email: ${lead.email || 'Not provided'}
Company: ${lead.company || 'Unknown'}
Role: ${lead.role || 'Unknown'}
Industry: ${lead.industry || 'Unknown'}
Company Size: ${lead.companySize || 'Unknown'}
Source: ${lead.source || 'Unknown'}
Notes: ${lead.notes || 'None'}
Message History: ${lead.messageHistory?.length || 0} interactions

Return JSON with:
- score: 0-100
- category: hot, warm, or cold
- reasoning: Brief explanation
- factors: Array of scoring factors with impact and weight`;

    const response = await this.aiService.complete({
      systemPrompt,
      userPrompt,
      temperature: 0.3,
      maxTokens: 800,
      responseFormat: 'json',
    });

    const result = await this.aiService.parseJsonResponse<ScoreResult>(response);
    
    if (!result) {
      return this.getDefaultScore(lead);
    }

    return result;
  }

  /**
   * Batch score multiple leads
   */
  async scoreLeadsBatch(leads: { id: string; name: string; company?: string; role?: string }[]): Promise<Map<string, ScoreResult>> {
    const results = new Map<string, ScoreResult>();
    
    // Process in parallel with concurrency limit
    const batchSize = 5;
    for (let i = 0; i < leads.length; i += batchSize) {
      const batch = leads.slice(i, i + batchSize);
      const scores = await Promise.all(batch.map(lead => this.scoreLead(lead)));
      batch.forEach((lead, index) => {
        results.set(lead.id, scores[index]);
      });
    }

    return results;
  }

  /**
   * Update score based on new interaction
   */
  async updateScoreFromInteraction(
    currentScore: number,
    interaction: {
      type: 'message_sent' | 'message_opened' | 'message_clicked' | 'responded' | 'meeting_booked' | 'ignored';
      channel: string;
      sentiment?: 'positive' | 'neutral' | 'negative';
    }
  ): Promise<{ newScore: number; change: number; reasoning: string }> {
    const scoreImpacts: Record<string, number> = {
      message_sent: 0,
      message_opened: 5,
      message_clicked: 10,
      responded: 15,
      meeting_booked: 25,
      ignored: -5,
    };

    const sentimentModifiers: Record<string, number> = {
      positive: 1.5,
      neutral: 1,
      negative: 0.5,
    };

    let change = scoreImpacts[interaction.type] || 0;
    
    if (interaction.sentiment) {
      change *= sentimentModifiers[interaction.sentiment];
    }

    const newScore = Math.max(0, Math.min(100, Math.round(currentScore + change)));

    return {
      newScore,
      change: newScore - currentScore,
      reasoning: `${interaction.type} via ${interaction.channel}${interaction.sentiment ? ` (${interaction.sentiment})` : ''} → ${change > 0 ? '+' : ''}${Math.round(change)} points`,
    };
  }

  private getDefaultScore(lead: { role?: string; company?: string }): ScoreResult {
    // Basic rule-based scoring as fallback
    let score = 50;
    const factors: ScoreResult['factors'] = [];

    const role = (lead.role || '').toLowerCase();
    if (role.includes('ceo') || role.includes('cto') || role.includes('founder')) {
      score += 25;
      factors.push({ factor: 'C-level role', impact: 'positive', weight: 0.25 });
    } else if (role.includes('director') || role.includes('vp') || role.includes('head')) {
      score += 15;
      factors.push({ factor: 'Senior role', impact: 'positive', weight: 0.15 });
    } else if (role.includes('manager')) {
      score += 5;
      factors.push({ factor: 'Manager role', impact: 'positive', weight: 0.05 });
    }

    if (lead.company) {
      score += 5;
      factors.push({ factor: 'Company identified', impact: 'positive', weight: 0.05 });
    }

    const category = score >= 80 ? 'hot' : score >= 50 ? 'warm' : 'cold';

    return {
      score: Math.min(100, score),
      category,
      reasoning: 'Rule-based scoring (AI unavailable)',
      factors,
    };
  }
}
