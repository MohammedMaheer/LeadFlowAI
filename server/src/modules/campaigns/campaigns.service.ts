import { Injectable, NotFoundException, BadRequestException } from '@nestjs/common';
import { InjectQueue } from '@nestjs/bullmq';
import { Queue } from 'bullmq';
import { PrismaService } from '../../prisma/prisma.service';
import { CampaignGeneratorService } from '../ai/services/campaign-generator.service';
import { MessagesService } from '../messages/messages.service';

@Injectable()
export class CampaignsService {
  constructor(
    private prisma: PrismaService,
    private campaignGenerator: CampaignGeneratorService,
    private messagesService: MessagesService,
    @InjectQueue('campaign-execution') private campaignQueue: Queue,
  ) {}

  async create(userId: string, dto: {
    name: string;
    description?: string;
    objective?: string;
    isAdaptive?: boolean;
    targetICP?: any;
  }) {
    return this.prisma.campaign.create({
      data: {
        userId,
        ...dto,
      },
    });
  }

  async findAll(userId: string, filters?: { status?: string }) {
    const where: any = { userId };
    if (filters?.status) {
      where.status = filters.status;
    }

    const campaigns = await this.prisma.campaign.findMany({
      where,
      include: {
        steps: {
          orderBy: { stepNumber: 'asc' },
        },
        _count: {
          select: { campaignLeads: true },
        },
      },
      orderBy: { createdAt: 'desc' },
    });

    return campaigns;
  }

  async findOne(userId: string, id: string) {
    const campaign = await this.prisma.campaign.findFirst({
      where: { id, userId },
      include: {
        steps: {
          orderBy: { stepNumber: 'asc' },
        },
        campaignLeads: {
          include: {
            lead: {
              select: { id: true, name: true, company: true, score: true },
            },
          },
        },
      },
    });

    if (!campaign) {
      throw new NotFoundException('Campaign not found');
    }

    return campaign;
  }

  async update(userId: string, id: string, dto: {
    name?: string;
    description?: string;
    status?: string;
    isAdaptive?: boolean;
  }) {
    const campaign = await this.prisma.campaign.findFirst({
      where: { id, userId },
    });

    if (!campaign) {
      throw new NotFoundException('Campaign not found');
    }

    return this.prisma.campaign.update({
      where: { id },
      data: dto,
    });
  }

  async delete(userId: string, id: string) {
    const campaign = await this.prisma.campaign.findFirst({
      where: { id, userId },
    });

    if (!campaign) {
      throw new NotFoundException('Campaign not found');
    }

    await this.prisma.campaign.delete({ where: { id } });
    return { success: true };
  }

  /**
   * Generate campaign with AI
   */
  async generateWithAI(userId: string, context: {
    targetAudience: string;
    product?: string;
    goal: string;
    tone: 'formal' | 'casual' | 'friendly' | 'professional';
    preferredChannels?: string[];
    numberOfSteps?: number;
  }) {
    const generated = await this.campaignGenerator.generateCampaign(context);

    // Create campaign
    const campaign = await this.prisma.campaign.create({
      data: {
        userId,
        name: generated.name,
        description: generated.description,
        objective: generated.objective,
        isAdaptive: true,
        targetICP: { targetAudience: context.targetAudience, product: context.product },
      },
    });

    // Create steps
    await this.prisma.campaignStep.createMany({
      data: generated.steps.map(step => ({
        campaignId: campaign.id,
        stepNumber: step.stepNumber,
        name: step.name,
        channel: step.channel,
        subject: step.subject,
        messageTemplate: step.messageTemplate,
        delayDays: step.delayDays,
        delayHours: step.delayHours,
        bestTimeSlot: step.bestTimeSlot,
        triggerCondition: step.triggerCondition,
        skipIfResponded: step.skipIfResponded,
        fallbackChannel: step.fallbackChannel,
        fallbackDelayHours: step.fallbackDelayHours,
      })),
    });

    return this.findOne(userId, campaign.id);
  }

  /**
   * Add/update campaign steps
   */
  async setSteps(userId: string, campaignId: string, steps: {
    stepNumber: number;
    name?: string;
    channel: string;
    subject?: string;
    messageTemplate: string;
    delayDays: number;
    delayHours?: number;
    bestTimeSlot?: string;
    triggerCondition?: string;
    skipIfResponded?: boolean;
  }[]) {
    const campaign = await this.prisma.campaign.findFirst({
      where: { id: campaignId, userId },
    });

    if (!campaign) {
      throw new NotFoundException('Campaign not found');
    }

    // Delete existing steps
    await this.prisma.campaignStep.deleteMany({
      where: { campaignId },
    });

    // Create new steps
    await this.prisma.campaignStep.createMany({
      data: steps.map(step => ({
        campaignId,
        ...step,
      })),
    });

    return this.findOne(userId, campaignId);
  }

  /**
   * Add leads to campaign
   */
  async addLeads(userId: string, campaignId: string, leadIds: string[]) {
    const campaign = await this.prisma.campaign.findFirst({
      where: { id: campaignId, userId },
    });

    if (!campaign) {
      throw new NotFoundException('Campaign not found');
    }

    // Verify leads belong to user
    const leads = await this.prisma.lead.findMany({
      where: { id: { in: leadIds }, userId },
    });

    if (leads.length !== leadIds.length) {
      throw new BadRequestException('Some leads not found');
    }

    // Add leads (ignore duplicates)
    await this.prisma.campaignLead.createMany({
      data: leadIds.map(leadId => ({
        campaignId,
        leadId,
      })),
      skipDuplicates: true,
    });

    // Update campaign stats
    await this.prisma.campaign.update({
      where: { id: campaignId },
      data: {
        totalLeads: {
          increment: leads.length,
        },
      },
    });

    return this.findOne(userId, campaignId);
  }

  /**
   * Remove lead from campaign
   */
  async removeLead(userId: string, campaignId: string, leadId: string) {
    const campaign = await this.prisma.campaign.findFirst({
      where: { id: campaignId, userId },
    });

    if (!campaign) {
      throw new NotFoundException('Campaign not found');
    }

    await this.prisma.campaignLead.deleteMany({
      where: { campaignId, leadId },
    });

    return { success: true };
  }

  /**
   * Start/activate campaign
   */
  async activate(userId: string, campaignId: string) {
    const campaign = await this.findOne(userId, campaignId);

    if (campaign.steps.length === 0) {
      throw new BadRequestException('Campaign must have at least one step');
    }

    if (campaign.campaignLeads.length === 0) {
      throw new BadRequestException('Campaign must have at least one lead');
    }

    await this.prisma.campaign.update({
      where: { id: campaignId },
      data: { status: 'active' },
    });

    // Schedule first step for all leads
    for (const cl of campaign.campaignLeads) {
      await this.scheduleNextStep(userId, campaignId, cl.leadId);
    }

    return this.findOne(userId, campaignId);
  }

  /**
   * Pause campaign
   */
  async pause(userId: string, campaignId: string) {
    const campaign = await this.prisma.campaign.findFirst({
      where: { id: campaignId, userId },
    });

    if (!campaign) {
      throw new NotFoundException('Campaign not found');
    }

    await this.prisma.campaign.update({
      where: { id: campaignId },
      data: { status: 'paused' },
    });

    return this.findOne(userId, campaignId);
  }

  /**
   * Schedule next campaign step for a lead
   */
  async scheduleNextStep(userId: string, campaignId: string, leadId: string) {
    const campaignLead = await this.prisma.campaignLead.findFirst({
      where: { campaignId, leadId },
      include: {
        campaign: {
          include: {
            steps: {
              orderBy: { stepNumber: 'asc' },
            },
          },
        },
      },
    });

    if (!campaignLead) return;

    const nextStepNumber = campaignLead.currentStep + 1;
    const nextStep = campaignLead.campaign.steps.find((s: { stepNumber: number }) => s.stepNumber === nextStepNumber);

    if (!nextStep) {
      // Campaign complete for this lead
      await this.prisma.campaignLead.update({
        where: { id: campaignLead.id },
        data: {
          status: 'completed',
          completedAt: new Date(),
        },
      });
      return;
    }

    // Calculate next step time
    const delayMs = (nextStep.delayDays * 24 * 60 * 60 * 1000) + (nextStep.delayHours * 60 * 60 * 1000);
    const nextStepAt = new Date(Date.now() + delayMs);

    await this.prisma.campaignLead.update({
      where: { id: campaignLead.id },
      data: {
        nextStepAt,
        status: 'in_progress',
      },
    });

    // Queue the job (will be processed by worker)
    await this.campaignQueue.add(
      'execute-step',
      {
        userId,
        campaignId,
        leadId,
        stepNumber: nextStepNumber,
      },
      {
        delay: delayMs,
        jobId: `${campaignId}-${leadId}-${nextStepNumber}`,
      },
    );
  }

  /**
   * Get ready-to-send messages for a campaign
   * These are messages where it's time to send and human needs to act
   */
  async getReadyToSend(userId: string, campaignId?: string) {
    const where: any = {
      status: 'in_progress',
      nextStepAt: { lte: new Date() },
      campaign: { userId, status: 'active' },
    };

    if (campaignId) {
      where.campaignId = campaignId;
    }

    const ready = await this.prisma.campaignLead.findMany({
      where,
      include: {
        lead: true,
        campaign: {
          include: {
            steps: true,
          },
        },
      },
    });

    // Prepare messages for each ready lead
    return Promise.all(
      ready.map(async (cl: any) => {
        const step = cl.campaign.steps.find((s: { stepNumber: number }) => s.stepNumber === cl.currentStep + 1);
        if (!step) return null;

        return {
          campaignLeadId: cl.id,
          lead: cl.lead,
          campaign: cl.campaign,
          step,
          currentStep: cl.currentStep + 1,
        };
      }),
    ).then(results => results.filter(Boolean));
  }

  /**
   * Execute a campaign step (called after human sends)
   */
  async markStepExecuted(userId: string, campaignId: string, leadId: string, outcome: {
    sent: boolean;
    responded?: boolean;
  }) {
    const campaignLead = await this.prisma.campaignLead.findFirst({
      where: { campaignId, leadId, campaign: { userId } },
    });

    if (!campaignLead) {
      throw new NotFoundException('Campaign lead not found');
    }

    const newStep = campaignLead.currentStep + 1;

    await this.prisma.campaignLead.update({
      where: { id: campaignLead.id },
      data: {
        currentStep: newStep,
        lastStepAt: new Date(),
        ...(outcome.responded && { respondedAt: new Date(), status: 'responded' }),
      },
    });

    // Update campaign stats
    await this.prisma.campaign.update({
      where: { id: campaignId },
      data: {
        sentCount: { increment: 1 },
        ...(outcome.responded && { responseCount: { increment: 1 } }),
      },
    });

    // If not responded, schedule next step
    if (!outcome.responded) {
      await this.scheduleNextStep(userId, campaignId, leadId);
    }

    return { success: true };
  }
}
