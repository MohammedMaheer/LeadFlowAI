import { Processor, WorkerHost, OnWorkerEvent } from '@nestjs/bullmq';
import { Job } from 'bullmq';
import { PrismaService } from '../../prisma/prisma.service';
import { NotificationsService } from '../notifications/notifications.service';
import { Injectable, Logger } from '@nestjs/common';

@Injectable()
@Processor('campaign-execution')
export class CampaignWorkerProcessor extends WorkerHost {
  private readonly logger = new Logger(CampaignWorkerProcessor.name);

  constructor(
    private prisma: PrismaService,
    private notifications: NotificationsService,
  ) {
    super();
  }

  async process(job: Job<{ campaignId: string; stepNumber: number; userId: string }>) {
    const { campaignId, stepNumber, userId } = job.data;
    
    this.logger.log(`Processing campaign step: ${campaignId} - Step ${stepNumber}`);

    try {
      // Get the campaign with step details
      const campaign = await this.prisma.campaign.findUnique({
        where: { id: campaignId },
        include: {
          steps: {
            where: { stepNumber },
          },
          campaignLeads: {
            where: { currentStep: { lt: stepNumber } },
            include: { lead: true },
          },
        },
      });

      if (!campaign) {
        this.logger.warn(`Campaign not found: ${campaignId}`);
        return { success: false, reason: 'Campaign not found' };
      }

      if (campaign.status !== 'active') {
        this.logger.log(`Campaign not active: ${campaignId}`);
        return { success: false, reason: 'Campaign not active' };
      }

      const step = campaign.steps[0];
      if (!step) {
        this.logger.warn(`Step not found: ${campaignId} - Step ${stepNumber}`);
        return { success: false, reason: 'Step not found' };
      }

      // Get leads ready for this step
      const eligibleLeads = campaign.campaignLeads.filter((cl: { status: string }) => 
        cl.status === 'in_progress' || cl.status === 'pending'
      );

      if (eligibleLeads.length === 0) {
        this.logger.log(`No eligible leads for step ${stepNumber}`);
        return { success: true, leadsReady: 0 };
      }

      // Notify user that step is ready to execute
      await this.notifications.notifyCampaignStepDue(
        userId,
        campaignId,
        campaign.name,
        stepNumber,
        eligibleLeads.length,
      );

      this.logger.log(`Campaign step ready: ${eligibleLeads.length} leads for step ${stepNumber}`);

      return {
        success: true,
        leadsReady: eligibleLeads.length,
        stepId: step.id,
        notificationSent: true,
      };
    } catch (error) {
      this.logger.error(`Error processing campaign step: ${error}`);
      throw error;
    }
  }

  @OnWorkerEvent('completed')
  onCompleted(job: Job) {
    this.logger.log(`Job ${job.id} completed`);
  }

  @OnWorkerEvent('failed')
  onFailed(job: Job, error: Error) {
    this.logger.error(`Job ${job.id} failed: ${error.message}`);
  }
}
