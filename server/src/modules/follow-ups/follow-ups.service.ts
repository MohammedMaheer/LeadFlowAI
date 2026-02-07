import { Injectable, NotFoundException, Logger } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { DecisionEngineService } from '../ai/services/decision-engine.service';
import { MessageGeneratorService } from '../ai/services/message-generator.service';

@Injectable()
export class FollowUpsService {
  private readonly logger = new Logger(FollowUpsService.name);

  constructor(
    private prisma: PrismaService,
    private decisionEngine: DecisionEngineService,
    private messageGenerator: MessageGeneratorService,
  ) {}

  async create(userId: string, dto: {
    leadId: string;
    title: string;
    description?: string;
    dueAt: Date;
    priority?: string;
    suggestedChannel?: string;
    suggestedMessage?: string;
  }) {
    return this.prisma.followUp.create({
      data: {
        userId,
        ...dto,
      },
      include: {
        lead: {
          select: { name: true, company: true },
        },
      },
    });
  }

  async findAll(userId: string, filters?: { 
    status?: string; 
    leadId?: string;
    priority?: string;
  }) {
    const where: any = { userId };
    if (filters?.status) where.status = filters.status;
    if (filters?.leadId) where.leadId = filters.leadId;
    if (filters?.priority) where.priority = filters.priority;

    return this.prisma.followUp.findMany({
      where,
      include: {
        lead: {
          select: { name: true, company: true, score: true },
        },
      },
      orderBy: { dueAt: 'asc' },
    });
  }

  async findUpcoming(userId: string, days: number = 7) {
    const endDate = new Date();
    endDate.setDate(endDate.getDate() + days);

    return this.prisma.followUp.findMany({
      where: {
        userId,
        status: 'pending',
        dueAt: { lte: endDate },
      },
      include: {
        lead: {
          select: { name: true, company: true, score: true },
        },
      },
      orderBy: { dueAt: 'asc' },
    });
  }

  async findOverdue(userId: string) {
    return this.prisma.followUp.findMany({
      where: {
        userId,
        status: 'pending',
        dueAt: { lt: new Date() },
      },
      include: {
        lead: {
          select: { name: true, company: true, score: true },
        },
      },
      orderBy: { dueAt: 'asc' },
    });
  }

  async complete(userId: string, id: string) {
    const followUp = await this.prisma.followUp.findFirst({
      where: { id, userId },
    });

    if (!followUp) {
      throw new NotFoundException('Follow-up not found');
    }

    return this.prisma.followUp.update({
      where: { id },
      data: {
        status: 'completed',
        completedAt: new Date(),
      },
    });
  }

  async snooze(userId: string, id: string, until: Date) {
    const followUp = await this.prisma.followUp.findFirst({
      where: { id, userId },
    });

    if (!followUp) {
      throw new NotFoundException('Follow-up not found');
    }

    return this.prisma.followUp.update({
      where: { id },
      data: {
        status: 'snoozed',
        snoozedUntil: until,
        dueAt: until,
      },
    });
  }

  async skip(userId: string, id: string) {
    const followUp = await this.prisma.followUp.findFirst({
      where: { id, userId },
    });

    if (!followUp) {
      throw new NotFoundException('Follow-up not found');
    }

    return this.prisma.followUp.update({
      where: { id },
      data: { status: 'skipped' },
    });
  }

  async delete(userId: string, id: string) {
    const followUp = await this.prisma.followUp.findFirst({
      where: { id, userId },
    });

    if (!followUp) {
      throw new NotFoundException('Follow-up not found');
    }

    await this.prisma.followUp.delete({ where: { id } });
    return { success: true };
  }

  /**
   * AI-generated follow-up for a lead
   */
  async generateAIFollowUp(userId: string, leadId: string) {
    const lead = await this.prisma.lead.findFirst({
      where: { id: leadId, userId },
      include: {
        messageLogs: {
          orderBy: { createdAt: 'desc' },
          take: 5,
        },
        aiProfile: true,
      },
    });

    if (!lead) {
      throw new NotFoundException('Lead not found');
    }

    // Get AI decision on follow-up
    const decision = await this.decisionEngine.shouldFollowUp({
      lead: {
        name: lead.name,
        company: lead.company || undefined,
        score: lead.score,
        lastContactedAt: lead.lastContactedAt || undefined,
      },
      messageHistory: lead.messageLogs.map((m: { createdAt: Date; outcomeStatus?: string | null }) => ({
        sentAt: m.createdAt,
        outcome: m.outcomeStatus || undefined,
      })),
      campaignActive: false,
    });

    if (!decision.suggestedAction?.shouldFollowUp) {
      return { 
        shouldFollowUp: false, 
        reasoning: decision.reasoning,
      };
    }

    // Generate suggested message
    const suggestedChannel = decision.suggestedAction.suggestedChannel || 'email';
    const message = await this.messageGenerator.generateMessage({
      lead: {
        name: lead.name,
        company: lead.company || undefined,
        role: lead.role || undefined,
      },
      channel: suggestedChannel,
      objective: 'Follow up on previous conversation',
      tone: (lead.aiProfile?.recommendedTone as any) || 'professional',
    });

    // Calculate suggested time
    const bestTime = await this.decisionEngine.suggestBestSendTime({
      channel: suggestedChannel,
    });
    
    const dueAt = new Date();
    dueAt.setDate(dueAt.getDate() + (decision.suggestedAction.suggestedTiming?.days || 2));
    dueAt.setHours(bestTime.hour, bestTime.minute, 0, 0);

    // Create the follow-up
    const followUp = await this.prisma.followUp.create({
      data: {
        userId,
        leadId,
        title: `Follow up with ${lead.name}`,
        description: decision.reasoning,
        dueAt,
        priority: lead.score >= 80 ? 'high' : lead.score >= 50 ? 'medium' : 'low',
        suggestedChannel,
        suggestedMessage: message.body,
        isAiGenerated: true,
        aiReasoning: decision.reasoning,
      },
      include: {
        lead: {
          select: { name: true, company: true },
        },
      },
    });

    return {
      shouldFollowUp: true,
      followUp,
      aiDecision: decision,
    };
  }

  /**
   * Bulk generate AI follow-ups for leads needing attention
   */
  async generateBulkAIFollowUps(userId: string) {
    // Find leads that might need follow-up
    const leads = await this.prisma.lead.findMany({
      where: {
        userId,
        status: { in: ['contacted', 'engaged'] },
        lastContactedAt: {
          lt: new Date(Date.now() - 3 * 24 * 60 * 60 * 1000), // More than 3 days ago
        },
      },
      include: {
        followUps: {
          where: { status: 'pending' },
        },
      },
    });

    // Filter out leads that already have pending follow-ups
    const needsFollowUp = leads.filter((l: { followUps: any[] }) => l.followUps.length === 0);

    const results = [];
    for (const lead of needsFollowUp.slice(0, 10)) { // Limit to 10
      try {
        const result = await this.generateAIFollowUp(userId, lead.id);
        if (result.shouldFollowUp) {
          results.push(result);
        }
      } catch (error) {
        this.logger.error(`Failed to generate follow-up for lead ${lead.id}`, error);
      }
    }

    return { generated: results.length, followUps: results };
  }
}
