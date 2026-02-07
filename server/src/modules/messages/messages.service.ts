import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { MessageGeneratorService } from '../ai/services/message-generator.service';
import { LeadScoringService } from '../ai/services/lead-scoring.service';
import { DecisionEngineService } from '../ai/services/decision-engine.service';
import { DeepLinkService } from './deep-link.service';

@Injectable()
export class MessagesService {
  constructor(
    private prisma: PrismaService,
    private messageGenerator: MessageGeneratorService,
    private leadScoring: LeadScoringService,
    private decisionEngine: DecisionEngineService,
    private deepLink: DeepLinkService,
  ) {}

  /**
   * Prepare a message for sending
   * AI generates content, creates deep link, logs the attempt
   */
  async prepareMessage(userId: string, dto: {
    leadId: string;
    channel: 'whatsapp' | 'linkedin' | 'email';
    campaignId?: string;
    campaignStep?: number;
    customMessage?: string;
  }) {
    const lead = await this.prisma.lead.findFirst({
      where: { id: dto.leadId, userId },
      include: { aiProfile: true },
    });

    if (!lead) {
      throw new NotFoundException('Lead not found');
    }

    // Get recipient based on channel
    let recipient: string;
    switch (dto.channel) {
      case 'whatsapp':
        recipient = lead.phone || '';
        if (!recipient) throw new Error('Lead has no phone number');
        break;
      case 'email':
        recipient = lead.email || '';
        if (!recipient) throw new Error('Lead has no email');
        break;
      case 'linkedin':
        // Would need LinkedIn URL - using placeholder
        recipient = `https://linkedin.com/in/${lead.name.toLowerCase().replace(/\s/g, '-')}`;
        break;
    }

    // Generate or use custom message
    let message: string;
    let subject: string | undefined;

    if (dto.customMessage) {
      message = this.messageGenerator.personalizeMessage(dto.customMessage, {
        name: lead.name,
        company: lead.company || undefined,
        role: lead.role || undefined,
      });
    } else {
      const generated = await this.messageGenerator.generateMessage({
        lead: {
          name: lead.name,
          company: lead.company || undefined,
          role: lead.role || undefined,
          industry: lead.industry || undefined,
        },
        channel: dto.channel,
        objective: 'Start conversation and understand their needs',
        tone: (lead.aiProfile?.recommendedTone as any) || 'professional',
      });
      message = generated.body;
      subject = generated.subject;
    }

    // Generate deep link
    const deepLinkResult = this.deepLink.generateDeepLink(
      dto.channel,
      recipient,
      message,
      { subject }
    );

    // Create message log
    const messageLog = await this.prisma.messageLog.create({
      data: {
        userId,
        leadId: dto.leadId,
        campaignId: dto.campaignId,
        campaignStep: dto.campaignStep,
        channel: dto.channel,
        recipient,
        subject,
        messageContent: message,
        deepLinkUrl: deepLinkResult.url,
      },
    });

    return {
      messageLog,
      message,
      subject,
      deepLink: deepLinkResult.url,
      instructions: deepLinkResult.instructions,
      lead: {
        name: lead.name,
        company: lead.company,
      },
    };
  }

  /**
   * Mark deep link as opened (user clicked to open app)
   */
  async markDeepLinkOpened(userId: string, messageLogId: string) {
    const log = await this.prisma.messageLog.findFirst({
      where: { id: messageLogId, userId },
    });

    if (!log) {
      throw new NotFoundException('Message log not found');
    }

    return this.prisma.messageLog.update({
      where: { id: messageLogId },
      data: { deepLinkOpenedAt: new Date() },
    });
  }

  /**
   * HUMAN CONFIRMATION: User confirms they sent the message
   */
  async confirmSent(userId: string, messageLogId: string) {
    const log = await this.prisma.messageLog.findFirst({
      where: { id: messageLogId, userId },
    });

    if (!log) {
      throw new NotFoundException('Message log not found');
    }

    // Update message log
    await this.prisma.messageLog.update({
      where: { id: messageLogId },
      data: {
        confirmedSent: true,
        sentAt: new Date(),
        outcomeStatus: 'sent',
      },
    });

    // Update lead's last contacted timestamp
    if (log.leadId) {
      await this.prisma.lead.update({
        where: { id: log.leadId },
        data: { lastContactedAt: new Date() },
      });
    }

    return { success: true, sentAt: new Date() };
  }

  /**
   * HUMAN CONFIRMATION: User records the outcome
   */
  async recordOutcome(userId: string, messageLogId: string, outcome: {
    status: 'sent' | 'read' | 'responded' | 'ignored';
    responseReceived?: boolean;
    responseSentiment?: 'positive' | 'neutral' | 'negative';
    responseNotes?: string;
  }) {
    const log = await this.prisma.messageLog.findFirst({
      where: { id: messageLogId, userId },
      include: { lead: true },
    });

    if (!log) {
      throw new NotFoundException('Message log not found');
    }

    // Update message log
    const updated = await this.prisma.messageLog.update({
      where: { id: messageLogId },
      data: {
        outcomeStatus: outcome.status,
        responseReceived: outcome.responseReceived || outcome.status === 'responded',
        responseReceivedAt: outcome.status === 'responded' ? new Date() : undefined,
        responseSentiment: outcome.responseSentiment,
        responseNotes: outcome.responseNotes,
      },
    });

    // Update lead score based on interaction
    if (log.leadId && log.lead) {
      const interactionType = outcome.status === 'responded' ? 'responded' 
        : outcome.status === 'read' ? 'message_opened'
        : outcome.status === 'ignored' ? 'ignored'
        : 'message_sent';

      const scoreUpdate = await this.leadScoring.updateScoreFromInteraction(
        log.lead.score,
        {
          type: interactionType as any,
          channel: log.channel,
          sentiment: outcome.responseSentiment,
        }
      );

      await this.prisma.lead.update({
        where: { id: log.leadId },
        data: {
          score: scoreUpdate.newScore,
          scoreCategory: scoreUpdate.newScore >= 80 ? 'hot' : scoreUpdate.newScore >= 50 ? 'warm' : 'cold',
        },
      });
    }

    // Get AI follow-up recommendation
    let aiRecommendation = null;
    if (log.lead && outcome.status !== 'responded') {
      const decision = await this.decisionEngine.shouldFollowUp({
        lead: {
          name: log.lead.name,
          company: log.lead.company || undefined,
          score: log.lead.score,
          lastContactedAt: log.sentAt || undefined,
        },
        messageHistory: [{ sentAt: log.createdAt, outcome: outcome.status }],
        campaignActive: !!log.campaignId,
      });
      
      aiRecommendation = decision.suggestedAction;

      // Save AI decision
      await this.prisma.aIDecision.create({
        data: {
          userId,
          leadId: log.leadId,
          campaignId: log.campaignId,
          decisionType: 'follow_up',
          decision: decision.decision,
          reasoning: decision.reasoning,
          confidence: decision.confidence,
          inputData: { outcome, messageLogId },
        },
      });
    }

    return {
      success: true,
      updated,
      aiRecommendation,
    };
  }

  /**
   * Get message logs for a user
   */
  async getLogs(userId: string, filters?: {
    leadId?: string;
    campaignId?: string;
    channel?: string;
    confirmedSent?: boolean;
    limit?: number;
    offset?: number;
  }) {
    const where: any = { userId };

    if (filters?.leadId) where.leadId = filters.leadId;
    if (filters?.campaignId) where.campaignId = filters.campaignId;
    if (filters?.channel) where.channel = filters.channel;
    if (filters?.confirmedSent !== undefined) where.confirmedSent = filters.confirmedSent;

    const [logs, total] = await Promise.all([
      this.prisma.messageLog.findMany({
        where,
        include: {
          lead: {
            select: { name: true, company: true },
          },
        },
        orderBy: { createdAt: 'desc' },
        take: filters?.limit || 50,
        skip: filters?.offset || 0,
      }),
      this.prisma.messageLog.count({ where }),
    ]);

    return { logs, total };
  }

  /**
   * Get pending messages (prepared but not sent)
   */
  async getPendingMessages(userId: string) {
    return this.prisma.messageLog.findMany({
      where: {
        userId,
        confirmedSent: false,
        deepLinkUrl: { not: null },
      },
      include: {
        lead: {
          select: { name: true, company: true },
        },
      },
      orderBy: { createdAt: 'desc' },
    });
  }
}
