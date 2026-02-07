import { Processor, WorkerHost, OnWorkerEvent } from '@nestjs/bullmq';
import { Job } from 'bullmq';
import { PrismaService } from '../../prisma/prisma.service';
import { NotificationsService } from '../notifications/notifications.service';
import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';

@Injectable()
@Processor('follow-up-reminders')
export class FollowUpWorkerProcessor extends WorkerHost {
  private readonly logger = new Logger(FollowUpWorkerProcessor.name);

  constructor(
    private prisma: PrismaService,
    private notifications: NotificationsService,
  ) {
    super();
  }

  async process(job: Job<{ followUpId: string; userId: string; leadId: string; leadName: string }>) {
    const { followUpId, userId, leadId, leadName } = job.data;
    
    this.logger.log(`Processing follow-up reminder: ${followUpId}`);

    try {
      const followUp = await this.prisma.followUp.findUnique({
        where: { id: followUpId },
        include: { lead: { select: { name: true, company: true } } },
      });

      if (!followUp) {
        return { success: false, reason: 'Follow-up not found' };
      }

      if (followUp.status !== 'pending') {
        return { success: false, reason: 'Follow-up not pending' };
      }

      // Check if already notified recently
      const recentNotification = await this.prisma.notification.findFirst({
        where: {
          userId,
          type: 'follow_up_due',
          leadId: followUpId, // Use leadId field to track which follow-up
          createdAt: { gte: new Date(Date.now() - 4 * 60 * 60 * 1000) }, // 4 hours
        },
      });

      if (recentNotification) {
        return { success: true, skipped: true, reason: 'Already notified recently' };
      }

      // Send notification
      await this.notifications.notifyFollowUpDue(
        userId,
        leadId,
        leadName || followUp.lead?.name || 'Unknown',
        followUpId,
      );

      return { success: true, notificationSent: true };
    } catch (error) {
      this.logger.error(`Error processing follow-up: ${error}`);
      throw error;
    }
  }

  /**
   * Scheduled job to check for due follow-ups
   * Runs every 15 minutes
   */
  @Cron(CronExpression.EVERY_30_MINUTES)
  async checkDueFollowUps() {
    this.logger.log('Checking for due follow-ups...');

    const dueFollowUps = await this.prisma.followUp.findMany({
      where: {
        status: 'pending',
        dueAt: { lte: new Date() },
      },
      include: {
        lead: { select: { name: true } },
      },
    });

    this.logger.log(`Found ${dueFollowUps.length} due follow-ups`);

    for (const followUp of dueFollowUps) {
      // Check if already notified by looking for recent notification for this lead
      const recentNotification = await this.prisma.notification.findFirst({
        where: {
          userId: followUp.userId,
          type: 'follow_up_due',
          leadId: followUp.leadId,
          createdAt: { gte: new Date(Date.now() - 4 * 60 * 60 * 1000) },
        },
      });

      if (!recentNotification) {
        await this.notifications.notifyFollowUpDue(
          followUp.userId,
          followUp.leadId,
          followUp.lead?.name || 'Unknown',
          followUp.id,
        );
      }
    }
  }

  /**
   * Check for overdue follow-ups and send reminders
   * Runs every hour
   */
  @Cron(CronExpression.EVERY_HOUR)
  async checkOverdueFollowUps() {
    this.logger.log('Checking for overdue follow-ups...');

    const overdueFollowUps = await this.prisma.followUp.findMany({
      where: {
        status: 'pending',
        dueAt: { lt: new Date(Date.now() - 24 * 60 * 60 * 1000) }, // More than 1 day overdue
      },
      include: {
        lead: { select: { name: true } },
      },
    });

    for (const followUp of overdueFollowUps) {
      await this.prisma.notification.create({
        data: {
          userId: followUp.userId,
          type: 'follow_up_overdue',
          title: `⚠️ Overdue: ${followUp.lead?.name || 'Unknown'}`,
          message: followUp.title,
          priority: 'high',
          actionUrl: `/leads/${followUp.leadId}`,
          leadId: followUp.leadId,
          actionData: { followUpId: followUp.id },
        },
      });
    }
  }

  @OnWorkerEvent('completed')
  onCompleted(job: Job) {
    this.logger.log(`Follow-up job ${job.id} completed`);
  }

  @OnWorkerEvent('failed')
  onFailed(job: Job, error: Error) {
    this.logger.error(`Follow-up job ${job.id} failed: ${error.message}`);
  }
}
