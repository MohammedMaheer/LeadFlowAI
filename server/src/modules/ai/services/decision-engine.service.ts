import { Injectable } from '@nestjs/common';
import { AiService } from '../ai.service';

export interface AIDecision {
  decisionType: string;
  decision: string;
  reasoning: string;
  confidence: number;
  suggestedAction?: any;
}

export interface DecisionContext {
  userId: string;
  leadId?: string;
  campaignId?: string;
  type: 'follow_up' | 'channel_switch' | 'tone_change' | 'pause_campaign' | 'prioritize' | 'score_update';
  inputData: any;
}

@Injectable()
export class DecisionEngineService {
  constructor(private aiService: AiService) {}

  /**
   * Decide whether to follow up with a lead
   */
  async shouldFollowUp(context: {
    lead: { name: string; company?: string; score: number; lastContactedAt?: Date };
    messageHistory: { sentAt: Date; outcome?: string }[];
    campaignActive: boolean;
  }): Promise<AIDecision> {
    const daysSinceContact = context.lead.lastContactedAt
      ? Math.floor((Date.now() - new Date(context.lead.lastContactedAt).getTime()) / (1000 * 60 * 60 * 24))
      : null;

    const systemPrompt = `You are a sales decision AI. Determine if and when to follow up with a lead.

Decision factors:
- Lead score (higher = more valuable)
- Time since last contact
- Number of previous attempts
- Response patterns
- Campaign status

Be conservative - quality over quantity. Don't recommend following up if:
- Too many attempts already (>4)
- Very recent contact (<2 days)
- Lead score is very low (<20)
- Lead has explicitly declined`;

    const userPrompt = `Should we follow up?

Lead: ${context.lead.name} at ${context.lead.company || 'Unknown'}
Score: ${context.lead.score}/100
Days since last contact: ${daysSinceContact ?? 'Never contacted'}
Previous attempts: ${context.messageHistory.length}
Last outcomes: ${context.messageHistory.slice(-3).map(m => m.outcome || 'unknown').join(', ')}
In active campaign: ${context.campaignActive}

Return JSON with:
- shouldFollowUp: boolean
- reasoning: Why or why not
- suggestedTiming: When to follow up (if applicable)
- suggestedChannel: Best channel to use
- confidence: 0-1`;

    const response = await this.aiService.complete({
      systemPrompt,
      userPrompt,
      temperature: 0.5,
      maxTokens: 500,
      responseFormat: 'json',
    });

    const result = await this.aiService.parseJsonResponse<any>(response);
    
    return {
      decisionType: 'follow_up',
      decision: result?.shouldFollowUp ? 'Follow up recommended' : 'Do not follow up',
      reasoning: result?.reasoning || 'Unable to determine',
      confidence: result?.confidence || 0.5,
      suggestedAction: result,
    };
  }

  /**
   * Decide if channel should be switched for better engagement
   */
  async shouldSwitchChannel(context: {
    currentChannel: string;
    attempts: { channel: string; outcome: string }[];
    leadPreferences?: string[];
  }): Promise<AIDecision> {
    const systemPrompt = `You are a channel optimization AI. Determine if switching communication channels would improve engagement.

Channel switching guidelines:
- LinkedIn → WhatsApp: If professional intro done, need quick response
- WhatsApp → Email: If WhatsApp not responded, need more detail
- Email → LinkedIn: If email bounced or ignored, try social
- Any → Phone: Only for high-intent, warm leads

Consider:
- Previous channel performance
- Lead's apparent preferences
- Number of attempts per channel`;

    const userPrompt = `Should we switch channels?

Current channel: ${context.currentChannel}
Attempt history: ${JSON.stringify(context.attempts.slice(-5))}
Lead preferences: ${context.leadPreferences?.join(', ') || 'Unknown'}

Return JSON with:
- shouldSwitch: boolean
- suggestedChannel: The channel to switch to
- reasoning: Why
- confidence: 0-1`;

    const response = await this.aiService.complete({
      systemPrompt,
      userPrompt,
      temperature: 0.5,
      maxTokens: 400,
      responseFormat: 'json',
    });

    const result = await this.aiService.parseJsonResponse<any>(response);
    
    return {
      decisionType: 'channel_switch',
      decision: result?.shouldSwitch ? `Switch to ${result.suggestedChannel}` : 'Keep current channel',
      reasoning: result?.reasoning || 'Unable to determine',
      confidence: result?.confidence || 0.5,
      suggestedAction: result,
    };
  }

  /**
   * Decide lead prioritization
   */
  async prioritizeLeads(leads: {
    id: string;
    name: string;
    company?: string;
    score: number;
    lastActivity?: Date;
    responseRate?: number;
  }[]): Promise<{ prioritizedIds: string[]; reasoning: string }> {
    const systemPrompt = `You are a sales prioritization AI. Rank leads by likelihood to convert and urgency of follow-up.

Prioritization factors:
- Lead score (higher = more valuable)
- Recent activity (warm leads cool quickly)
- Response rate (engaged leads first)
- Company size/potential deal size
- Time sensitivity

Return top leads in order of priority with brief reasoning.`;

    const userPrompt = `Prioritize these leads for today's outreach:

${leads.map(l => `- ${l.name} (${l.company || 'Unknown'}): Score ${l.score}, Last active ${l.lastActivity || 'never'}`).join('\n')}

Return JSON with:
- prioritizedIds: Array of lead IDs in priority order
- reasoning: Brief explanation of prioritization`;

    const response = await this.aiService.complete({
      systemPrompt,
      userPrompt,
      temperature: 0.3,
      maxTokens: 500,
      responseFormat: 'json',
    });

    const result = await this.aiService.parseJsonResponse<{ prioritizedIds: string[]; reasoning: string }>(response);
    
    return {
      prioritizedIds: result?.prioritizedIds || leads.map(l => l.id),
      reasoning: result?.reasoning || 'Default priority by score',
    };
  }

  /**
   * Decide optimal send time
   */
  async suggestBestSendTime(context: {
    leadTimezone?: string;
    channel: string;
    dayOfWeek?: number;
    historicalPerformance?: { hour: number; responseRate: number }[];
  }): Promise<{ hour: number; minute: number; reasoning: string }> {
    const systemPrompt = `You are a send-time optimization AI. Determine the best time to send a message for maximum engagement.

General guidelines:
- B2B: Tuesday-Thursday, 9-11am or 2-4pm local time
- LinkedIn: Tuesday-Thursday, 8-10am
- WhatsApp: Weekdays 10am-6pm, avoid early morning
- Email: Tuesday-Thursday, 10am or 2pm

Avoid:
- Monday morning (inbox overload)
- Friday afternoon (weekend mindset)
- Lunch hours (12-1pm)
- After 6pm (work-life balance)`;

    const userPrompt = `When should we send?

Channel: ${context.channel}
Lead timezone: ${context.leadTimezone || 'Unknown (assume local)'}
Day of week: ${context.dayOfWeek !== undefined ? ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'][context.dayOfWeek] : 'Any'}
${context.historicalPerformance ? `Historical best hours: ${JSON.stringify(context.historicalPerformance)}` : ''}

Return JSON with:
- hour: 0-23
- minute: 0 or 30
- reasoning: Why this time`;

    const response = await this.aiService.complete({
      systemPrompt,
      userPrompt,
      temperature: 0.3,
      maxTokens: 300,
      responseFormat: 'json',
    });

    const result = await this.aiService.parseJsonResponse<{ hour: number; minute: number; reasoning: string }>(response);
    
    return {
      hour: result?.hour ?? 10,
      minute: result?.minute ?? 0,
      reasoning: result?.reasoning || 'Default optimal time',
    };
  }
}
