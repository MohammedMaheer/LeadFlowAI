import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { PrismaService } from '../../prisma/prisma.service';
import { NotificationsService } from '../notifications/notifications.service';

@Injectable()
export class AnalyticsWorkerService {
  private readonly logger = new Logger(AnalyticsWorkerService.name);

  constructor(
    private prisma: PrismaService,
    private notifications: NotificationsService,
  ) {}

  /**
   * Generate daily analytics snapshots for all users
   * Runs at 2 AM every day
   */
  @Cron(CronExpression.EVERY_DAY_AT_2AM)
  async generateDailySnapshots() {
    this.logger.log('Generating daily analytics snapshots...');

    const users = await this.prisma.user.findMany({
      select: { id: true },
    });

    for (const user of users) {
      try {
        await this.generateSnapshotForUser(user.id);
      } catch (error) {
        this.logger.error(`Failed to generate snapshot for user ${user.id}: ${error}`);
      }
    }

    this.logger.log(`Generated snapshots for ${users.length} users`);
  }

  private async generateSnapshotForUser(userId: string) {
    const [
      totalLeads,
      hotLeads,
      messagesSent,
      responsesReceived,
      activeCampaigns,
      pendingFollowUps,
    ] = await Promise.all([
      this.prisma.lead.count({ where: { userId } }),
      this.prisma.lead.count({ where: { userId, score: { gte: 80 } } }),
      this.prisma.messageLog.count({ where: { userId, confirmedSent: true } }),
      this.prisma.messageLog.count({
        where: { userId, outcomeStatus: { in: ['replied', 'positive', 'meeting_booked'] } },
      }),
      this.prisma.campaign.count({ where: { userId, status: 'active' } }),
      this.prisma.followUp.count({ where: { userId, status: 'pending' } }),
    ]);

    const responseRate = messagesSent > 0 ? (responsesReceived / messagesSent) * 100 : 0;

    const now = new Date();
    const periodStart = new Date(now);
    periodStart.setHours(0, 0, 0, 0);
    
    const periodEnd = new Date(periodStart);
    periodEnd.setDate(periodEnd.getDate() + 1);

    await this.prisma.analyticsSnapshot.create({
      data: {
        userId,
        periodType: 'daily',
        periodStart,
        periodEnd,
        newLeads: totalLeads,
        contactedLeads: messagesSent,
        respondedLeads: responsesReceived,
        convertedLeads: 0, // Track conversions separately
        messagesSent,
        messagesOpened: 0,
        responseRate: Math.round(responseRate * 10) / 10,
        channelStats: {}, // Could be populated from detailed queries
        aiInsights: [],
        recommendedActions: [],
      },
    });
  }

  /**
   * Check for leads going cold and notify users
   * Runs every 6 hours
   */
  @Cron('0 */6 * * *')
  async checkColdLeads() {
    this.logger.log('Checking for cold leads...');

    // Find leads not contacted in 7+ days with engaged/contacted status
    const coldLeads = await this.prisma.lead.findMany({
      where: {
        status: { in: ['contacted', 'engaged'] },
        lastContactedAt: {
          lt: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000),
        },
      },
      include: {
        user: { select: { id: true } },
      },
    });

    // Group by user
    const leadsByUser: Record<string, typeof coldLeads> = {};
    for (const lead of coldLeads) {
      if (!leadsByUser[lead.userId]) {
        leadsByUser[lead.userId] = [];
      }
      leadsByUser[lead.userId].push(lead);
    }

    // Notify each user
    for (const [userId, leads] of Object.entries(leadsByUser)) {
      for (const lead of leads.slice(0, 5)) { // Limit to 5 notifications per check
        const daysSince = Math.floor(
          (Date.now() - (lead.lastContactedAt?.getTime() || 0)) / (24 * 60 * 60 * 1000)
        );

        // Check if we already notified about this lead recently
        const recentNotification = await this.prisma.notification.findFirst({
          where: {
            userId,
            type: 'lead_going_cold',
            leadId: lead.id,
            createdAt: { gte: new Date(Date.now() - 3 * 24 * 60 * 60 * 1000) }, // 3 days
          },
        });

        if (!recentNotification) {
          await this.notifications.notifyLeadGoingCold(
            userId,
            lead.id,
            lead.name,
            daysSince,
          );
        }
      }
    }

    this.logger.log(`Checked ${coldLeads.length} cold leads`);
  }

  /**
   * Clean up old data
   * Runs weekly on Sunday at 3 AM
   */
  @Cron('0 3 * * 0')
  async cleanupOldData() {
    this.logger.log('Cleaning up old data...');

    // Delete analytics snapshots older than 1 year
    const snapshotCutoff = new Date();
    snapshotCutoff.setFullYear(snapshotCutoff.getFullYear() - 1);

    const deletedSnapshots = await this.prisma.analyticsSnapshot.deleteMany({
      where: { periodStart: { lt: snapshotCutoff } },
    });

    // Delete old audit logs (90 days)
    const auditCutoff = new Date();
    auditCutoff.setDate(auditCutoff.getDate() - 90);

    const deletedAuditLogs = await this.prisma.auditLog.deleteMany({
      where: { createdAt: { lt: auditCutoff } },
    });

    // Delete read notifications older than 30 days
    const notifCutoff = new Date();
    notifCutoff.setDate(notifCutoff.getDate() - 30);

    const deletedNotifications = await this.prisma.notification.deleteMany({
      where: { read: true, createdAt: { lt: notifCutoff } },
    });

    this.logger.log(`Cleanup complete: ${deletedSnapshots.count} snapshots, ${deletedAuditLogs.count} audit logs, ${deletedNotifications.count} notifications deleted`);
  }

  /**
   * Send weekly summary to users
   * Runs every Monday at 9 AM
   */
  @Cron('0 9 * * 1')
  async sendWeeklySummary() {
    this.logger.log('Generating weekly summaries...');

    const users = await this.prisma.user.findMany({
      select: { id: true, fullName: true },
    });

    const weekAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);

    for (const user of users) {
      const [newLeads, messagesSent, responses, meetings] = await Promise.all([
        this.prisma.lead.count({
          where: { userId: user.id, createdAt: { gte: weekAgo } },
        }),
        this.prisma.messageLog.count({
          where: { userId: user.id, confirmedSent: true, createdAt: { gte: weekAgo } },
        }),
        this.prisma.messageLog.count({
          where: { userId: user.id, outcomeStatus: 'replied', createdAt: { gte: weekAgo } },
        }),
        this.prisma.messageLog.count({
          where: { userId: user.id, outcomeStatus: 'meeting_booked', createdAt: { gte: weekAgo } },
        }),
      ]);

      if (newLeads + messagesSent > 0) {
        await this.notifications.notifyAIInsight(
          user.id,
          `📊 Weekly Summary: ${newLeads} new leads, ${messagesSent} messages sent, ${responses} responses, ${meetings} meetings booked`,
          { newLeads, messagesSent, responses, meetings, period: 'week' },
        );
      }
    }
  }
}
