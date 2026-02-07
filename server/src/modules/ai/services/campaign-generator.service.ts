import { Injectable } from '@nestjs/common';
import { AiService } from '../ai.service';

export interface CampaignStep {
  stepNumber: number;
  name: string;
  channel: 'whatsapp' | 'linkedin' | 'email';
  subject?: string;
  messageTemplate: string;
  delayDays: number;
  delayHours: number;
  bestTimeSlot: 'morning' | 'afternoon' | 'evening';
  triggerCondition?: string;
  skipIfResponded: boolean;
  fallbackChannel?: string;
  fallbackDelayHours?: number;
}

export interface GeneratedCampaign {
  name: string;
  description: string;
  objective: 'intro' | 'follow_up' | 'reactivation' | 'closing' | 'nurture';
  steps: CampaignStep[];
  totalDuration: number;
  expectedResponseRate: number;
  reasoning: string;
}

export interface CampaignContext {
  targetAudience: string;
  product?: string;
  goal: string;
  tone: 'formal' | 'casual' | 'friendly' | 'professional';
  preferredChannels?: string[];
  numberOfSteps?: number;
}

@Injectable()
export class CampaignGeneratorService {
  constructor(private aiService: AiService) {}

  /**
   * Generate a complete multi-step campaign
   */
  async generateCampaign(context: CampaignContext): Promise<GeneratedCampaign> {
    const systemPrompt = `You are an expert sales campaign strategist. Design multi-step outreach campaigns that are:
- Personalized and human-centered
- Respectful of the recipient's time
- Optimized for response, not spam

IMPORTANT: This is a HUMAN-IN-THE-LOOP system. The AI plans the campaign, but a human will manually send each message. Design accordingly.

Campaign structure guidelines:
- Step 1 (Day 1): Initial outreach - introduce value proposition
- Step 2 (Day 3-5): Follow-up - different angle, add value
- Step 3 (Day 7-10): Reminder - social proof or case study
- Step 4 (Day 14+): Breakup message - leave door open

Channel strategy:
- LinkedIn: Professional intro, thought leadership
- WhatsApp: Quick, conversational follow-ups
- Email: Detailed information, attachments

For each step, include:
- Channel selection with reasoning
- Message template with {{name}}, {{company}} placeholders
- Optimal timing
- Fallback options if no response`;

    const userPrompt = `Create a sales campaign:

Target Audience: ${context.targetAudience}
Product/Service: ${context.product || 'Our solution'}
Goal: ${context.goal}
Tone: ${context.tone}
Preferred Channels: ${context.preferredChannels?.join(', ') || 'All channels'}
Number of Steps: ${context.numberOfSteps || 4}

Return JSON with:
- name: Campaign name
- description: Brief description
- objective: intro, follow_up, reactivation, closing, or nurture
- steps: Array of campaign steps
- totalDuration: Total days from first to last message
- expectedResponseRate: Expected response rate (0-1)
- reasoning: Why this campaign structure works`;

    const response = await this.aiService.complete({
      systemPrompt,
      userPrompt,
      temperature: 0.8,
      maxTokens: 3000,
      responseFormat: 'json',
    });

    const result = await this.aiService.parseJsonResponse<GeneratedCampaign>(response);
    
    if (!result) {
      // Return default campaign structure
      return this.getDefaultCampaign(context);
    }

    return result;
  }

  /**
   * Generate adaptive next step based on campaign performance
   */
  async generateAdaptiveStep(context: {
    campaign: { name: string; objective: string };
    currentStep: number;
    lead: { name: string; company?: string };
    previousOutcome: 'no_response' | 'opened' | 'clicked' | 'responded';
    daysSinceLastStep: number;
  }): Promise<CampaignStep> {
    const systemPrompt = `You are an adaptive campaign AI. Based on the lead's response (or lack thereof) to previous messages, determine the optimal next step.

Adaptation rules:
- No response after 3 days → Try different channel
- Opened but didn't respond → More compelling CTA, maybe different angle
- Clicked but didn't respond → They're interested, be more direct
- Responded → Pause automation, let human handle

Consider:
- Diminishing returns after too many follow-ups
- Channel switching can re-engage
- Tone shifts (formal → casual) can help
- Know when to stop (max 4-5 touches)`;

    const userPrompt = `Determine next step:

Campaign: ${context.campaign.name}
Objective: ${context.campaign.objective}
Lead: ${context.lead.name} at ${context.lead.company || 'Unknown company'}

Current Step: ${context.currentStep}
Previous Outcome: ${context.previousOutcome}
Days Since Last Step: ${context.daysSinceLastStep}

Return JSON with the next step details or { "action": "pause", "reason": "..." } if automation should stop.`;

    const response = await this.aiService.complete({
      systemPrompt,
      userPrompt,
      temperature: 0.7,
      maxTokens: 1000,
      responseFormat: 'json',
    });

    const result = await this.aiService.parseJsonResponse<CampaignStep | { action: string; reason: string }>(response);
    
    if (!result || 'action' in result) {
      return null as any; // Signal to pause
    }

    return result;
  }

  private getDefaultCampaign(context: CampaignContext): GeneratedCampaign {
    return {
      name: `${context.goal} Campaign`,
      description: `AI-generated campaign for ${context.targetAudience}`,
      objective: 'intro',
      steps: [
        {
          stepNumber: 1,
          name: 'Initial Outreach',
          channel: 'linkedin',
          messageTemplate: `Hi {{name}}, I noticed you're at {{company}}. I'd love to connect and share some insights about ${context.product || 'our solution'}. Would you be open to a brief chat?`,
          delayDays: 0,
          delayHours: 0,
          bestTimeSlot: 'morning',
          skipIfResponded: true,
        },
        {
          stepNumber: 2,
          name: 'WhatsApp Follow-up',
          channel: 'whatsapp',
          messageTemplate: `Hey {{name}}! Following up on my LinkedIn message. Quick question - is ${context.goal.toLowerCase()} a priority for {{company}} right now?`,
          delayDays: 3,
          delayHours: 0,
          bestTimeSlot: 'afternoon',
          triggerCondition: 'no_response',
          skipIfResponded: true,
        },
        {
          stepNumber: 3,
          name: 'Email Value-Add',
          channel: 'email',
          subject: `Quick thought for {{company}}`,
          messageTemplate: `Hi {{name}},\n\nI've been thinking about {{company}} and wanted to share a quick insight...\n\n[Value proposition here]\n\nWould you have 15 minutes this week to discuss?\n\nBest regards`,
          delayDays: 7,
          delayHours: 0,
          bestTimeSlot: 'morning',
          triggerCondition: 'no_response',
          skipIfResponded: true,
        },
        {
          stepNumber: 4,
          name: 'Breakup Message',
          channel: 'email',
          subject: `Closing the loop`,
          messageTemplate: `Hi {{name}},\n\nI've reached out a few times but haven't heard back - totally understand you're busy!\n\nIf timing isn't right, no worries at all. I'll leave the door open in case things change.\n\nWishing {{company}} all the best!`,
          delayDays: 14,
          delayHours: 0,
          bestTimeSlot: 'morning',
          triggerCondition: 'no_response',
          skipIfResponded: true,
        },
      ],
      totalDuration: 14,
      expectedResponseRate: 0.15,
      reasoning: 'Standard multi-channel campaign starting with LinkedIn for professional context, moving to WhatsApp for quick engagement, then email for detailed follow-up.',
    };
  }
}
