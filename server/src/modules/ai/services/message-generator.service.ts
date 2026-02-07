import { Injectable } from '@nestjs/common';
import { AiService } from '../ai.service';

export interface MessageContext {
  lead: {
    name: string;
    company?: string;
    role?: string;
    industry?: string;
  };
  channel: 'whatsapp' | 'linkedin' | 'email';
  objective: string;
  tone: 'formal' | 'casual' | 'friendly' | 'professional';
  previousMessages?: string[];
  additionalContext?: string;
}

export interface GeneratedMessage {
  subject?: string; // For email
  body: string;
  hooks: string[]; // Alternative opening lines
  callToAction: string;
  reasoning: string;
}

@Injectable()
export class MessageGeneratorService {
  constructor(private aiService: AiService) {}

  /**
   * Generate a personalized outreach message
   */
  async generateMessage(context: MessageContext): Promise<GeneratedMessage> {
    const channelGuidance = this.getChannelGuidance(context.channel);

    const systemPrompt = `You are an expert sales copywriter. Generate personalized outreach messages that:
- Feel human and genuine, not robotic
- Provide value upfront
- Respect the recipient's time
- Have a clear but soft call-to-action

${channelGuidance}

IMPORTANT: This message will be sent manually by a human via their own device. Design for copy-paste.

Personalization variables available:
- {{name}} - Lead's name
- {{company}} - Company name
- {{role}} - Job title`;

    const userPrompt = `Generate a ${context.channel} message:

Lead: ${context.lead.name}
Company: ${context.lead.company || 'Unknown'}
Role: ${context.lead.role || 'Professional'}
Industry: ${context.lead.industry || 'Unknown'}

Objective: ${context.objective}
Tone: ${context.tone}
${context.previousMessages?.length ? `Previous attempts: ${context.previousMessages.length}` : 'First contact'}
${context.additionalContext ? `Context: ${context.additionalContext}` : ''}

Return JSON with:
- subject: Email subject line (only for email)
- body: Message body with personalization placeholders
- hooks: Array of 3 alternative opening lines
- callToAction: The specific ask
- reasoning: Why this approach works`;

    const response = await this.aiService.complete({
      systemPrompt,
      userPrompt,
      temperature: 0.85,
      maxTokens: 1500,
      responseFormat: 'json',
    });

    const result = await this.aiService.parseJsonResponse<GeneratedMessage>(response);
    
    if (!result) {
      return this.getDefaultMessage(context);
    }

    return result;
  }

  /**
   * Generate follow-up message based on previous interaction
   */
  async generateFollowUp(context: {
    lead: { name: string; company?: string };
    channel: 'whatsapp' | 'linkedin' | 'email';
    previousMessage: string;
    daysSince: number;
    outcome: 'no_response' | 'opened' | 'partial_response';
  }): Promise<GeneratedMessage> {
    const systemPrompt = `You are an expert at crafting follow-up messages. Your follow-ups:
- Reference the previous outreach naturally
- Add new value or perspective
- Don't sound desperate or pushy
- Acknowledge they're busy
- Offer an easy way to engage or opt out

Timing context:
- 2-3 days: Quick nudge, keep it short
- 5-7 days: Different angle, more value
- 10+ days: Soft breakup or re-engagement`;

    const userPrompt = `Generate a follow-up for:

Lead: ${context.lead.name} at ${context.lead.company || 'Unknown'}
Channel: ${context.channel}
Days since last message: ${context.daysSince}
Previous outcome: ${context.outcome}

Previous message sent:
"${context.previousMessage.substring(0, 200)}..."

Return JSON with the follow-up message.`;

    const response = await this.aiService.complete({
      systemPrompt,
      userPrompt,
      temperature: 0.8,
      maxTokens: 1000,
      responseFormat: 'json',
    });

    const result = await this.aiService.parseJsonResponse<GeneratedMessage>(response);
    return result || this.getDefaultMessage({ 
      lead: context.lead, 
      channel: context.channel, 
      objective: 'follow-up',
      tone: 'friendly',
    });
  }

  /**
   * Personalize a template message for a specific lead
   */
  personalizeMessage(template: string, lead: { name: string; company?: string; role?: string }): string {
    return template
      .replace(/\{\{name\}\}/g, lead.name)
      .replace(/\{\{firstName\}\}/g, lead.name.split(' ')[0])
      .replace(/\{\{company\}\}/g, lead.company || 'your company')
      .replace(/\{\{role\}\}/g, lead.role || 'your role');
  }

  private getChannelGuidance(channel: string): string {
    switch (channel) {
      case 'whatsapp':
        return `WhatsApp guidelines:
- Keep under 200 characters if possible
- Conversational, friendly tone
- No formal salutations
- Quick to read on mobile
- Use emoji sparingly (1-2 max)`;
      
      case 'linkedin':
        return `LinkedIn guidelines:
- Professional but personable
- Reference something specific about them
- Keep under 300 characters for connection requests
- For InMail, can be longer but still concise
- No hard sell`;
      
      case 'email':
        return `Email guidelines:
- Subject line: 5-8 words, intriguing not clickbait
- Opening: Personal, not generic
- Body: Clear value proposition
- CTA: Specific and low-commitment
- Keep under 150 words total`;
      
      default:
        return '';
    }
  }

  private getDefaultMessage(context: MessageContext): GeneratedMessage {
    const firstName = context.lead.name.split(' ')[0];
    
    if (context.channel === 'whatsapp') {
      return {
        body: `Hey ${firstName}! Quick question - is {{company}} looking to improve ${context.objective}? I have some ideas that might help. Let me know if you'd be open to a quick chat! 👋`,
        hooks: [
          `Hi ${firstName}!`,
          `Hey there!`,
          `Hi ${firstName}, hope you're well!`,
        ],
        callToAction: 'Quick chat?',
        reasoning: 'Short, friendly WhatsApp message that gets to the point.',
      };
    }

    if (context.channel === 'linkedin') {
      return {
        body: `Hi {{name}}, I came across your profile and was impressed by your work at {{company}}. I'm working on something that helps companies with ${context.objective}. Would love to connect and share some insights if you're interested.`,
        hooks: [
          `Hi {{name}}, your background caught my attention...`,
          `Hi {{name}}, I noticed we share an interest in...`,
          `Hi {{name}}, congrats on your work at {{company}}...`,
        ],
        callToAction: 'Would love to connect',
        reasoning: 'Professional LinkedIn message that shows genuine interest.',
      };
    }

    return {
      subject: `Quick thought for {{company}}`,
      body: `Hi {{name}},

I hope this finds you well. I've been following {{company}}'s work in the ${context.lead.industry || 'industry'} and had a thought I wanted to share.

${context.objective}

Would you have 15 minutes this week for a quick call?

Best regards`,
      hooks: [
        `I noticed {{company}} is working on...`,
        `After researching {{company}}, I thought...`,
        `Your team's approach to...`,
      ],
      callToAction: '15 minute call',
      reasoning: 'Professional email with clear value proposition.',
    };
  }
}
