import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';

export enum NotificationType {
  // Send timing alerts
  SEND_NOW = 'send_now',
  OPTIMAL_TIME = 'optimal_time',
  
  // Lead alerts
  HIGH_INTENT = 'high_intent',
  LEAD_GOING_COLD = 'lead_going_cold',
  LEAD_SCORE_CHANGED = 'lead_score_changed',
  
  // Campaign alerts
  CAMPAIGN_READY = 'campaign_ready',
  CAMPAIGN_STEP_DUE = 'campaign_step_due',
  CAMPAIGN_COMPLETED = 'campaign_completed',
  
  // Follow-up alerts
  FOLLOW_UP_DUE = 'follow_up_due',
  FOLLOW_UP_OVERDUE = 'follow_up_overdue',
  
  // AI insights
  AI_SUGGESTION = 'ai_suggestion',
  AI_INSIGHT = 'ai_insight',
  
  // System
  SYSTEM = 'system',
}

@Injectable()
export class NotificationsService {
  constructor(private prisma: PrismaService) {}

  async create(userId: string, dto: {
    type: string;
    title: string;
    message: string;
    priority?: string;
    actionUrl?: string;
    leadId?: string;
    campaignId?: string;
    actionData?: any;
    expiresAt?: Date;
    isAiTriggered?: boolean;
    aiReasoning?: string;
  }) {
    return this.prisma.notification.create({
      data: {
        userId,
        type: dto.type,
        title: dto.title,
        message: dto.message,
        priority: dto.priority,
        actionUrl: dto.actionUrl,
        leadId: dto.leadId,
        campaignId: dto.campaignId,
        actionData: dto.actionData,
        expiresAt: dto.expiresAt,
        isAiTriggered: dto.isAiTriggered ?? false,
        aiReasoning: dto.aiReasoning,
      },
    });
  }

  async findAll(userId: string, filters?: {
    read?: boolean;
    type?: string;
    priority?: string;
  }) {
    const where: any = { userId };
    if (filters?.read !== undefined) where.read = filters.read;
    if (filters?.type) where.type = filters.type;
    if (filters?.priority) where.priority = filters.priority;

    return this.prisma.notification.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      take: 100,
    });
  }

  async findUnread(userId: string) {
    return this.prisma.notification.findMany({
      where: { userId, read: false },
      orderBy: { createdAt: 'desc' },
    });
  }

  async getUnreadCount(userId: string) {
    const count = await this.prisma.notification.count({
      where: { userId, read: false },
    });
    return { count };
  }

  async markAsRead(userId: string, id: string) {
    const notification = await this.prisma.notification.findFirst({
      where: { id, userId },
    });

    if (!notification) {
      throw new NotFoundException('Notification not found');
    }

    return this.prisma.notification.update({
      where: { id },
      data: { read: true, readAt: new Date() },
    });
  }

  async markAllAsRead(userId: string) {
    await this.prisma.notification.updateMany({
      where: { userId, read: false },
      data: { read: true },
    });
    return { success: true };
  }

  async delete(userId: string, id: string) {
    const notification = await this.prisma.notification.findFirst({
      where: { id, userId },
    });

    if (!notification) {
      throw new NotFoundException('Notification not found');
    }

    await this.prisma.notification.delete({ where: { id } });
    return { success: true };
  }

  async deleteAll(userId: string) {
    await this.prisma.notification.deleteMany({ where: { userId } });
    return { success: true };
  }

  // AI-triggered notification helpers
  async notifySendNow(userId: string, leadId: string, leadName: string, channel: string, reason: string) {
    return this.create(userId, {
      type: NotificationType.SEND_NOW,
      title: `Perfect time to reach ${leadName}!`,
      message: reason,
      priority: 'high',
      actionUrl: `/leads/${leadId}`,
      leadId,
      actionData: { channel, actionLabel: `Message on ${channel}` },
      isAiTriggered: true,
      aiReasoning: reason,
    });
  }

  async notifyHighIntent(userId: string, leadId: string, leadName: string, signals: string[]) {
    return this.create(userId, {
      type: NotificationType.HIGH_INTENT,
      title: `🔥 ${leadName} showing high buying intent!`,
      message: `Signals: ${signals.join(', ')}`,
      priority: 'high',
      actionUrl: `/leads/${leadId}`,
      leadId,
      actionData: { signals, actionLabel: 'View Lead' },
      isAiTriggered: true,
    });
  }

  async notifyLeadGoingCold(userId: string, leadId: string, leadName: string, daysSinceContact: number) {
    return this.create(userId, {
      type: NotificationType.LEAD_GOING_COLD,
      title: `⚠️ ${leadName} going cold`,
      message: `No contact in ${daysSinceContact} days. Consider following up soon.`,
      priority: 'medium',
      actionUrl: `/leads/${leadId}`,
      leadId,
      actionData: { daysSinceContact, actionLabel: 'Follow Up' },
      isAiTriggered: true,
    });
  }

  async notifyCampaignReady(userId: string, campaignId: string, campaignName: string, leadsCount: number) {
    return this.create(userId, {
      type: NotificationType.CAMPAIGN_READY,
      title: `Campaign "${campaignName}" ready to launch`,
      message: `${leadsCount} leads are ready for outreach`,
      priority: 'medium',
      actionUrl: `/campaigns/${campaignId}`,
      campaignId,
      actionData: { leadsCount, actionLabel: 'View Campaign' },
    });
  }

  async notifyCampaignStepDue(userId: string, campaignId: string, campaignName: string, stepNumber: number, leadsReady: number) {
    return this.create(userId, {
      type: NotificationType.CAMPAIGN_STEP_DUE,
      title: `Step ${stepNumber} ready: ${campaignName}`,
      message: `${leadsReady} leads ready for step ${stepNumber}`,
      priority: 'high',
      actionUrl: `/campaigns/${campaignId}`,
      campaignId,
      actionData: { stepNumber, leadsReady, actionLabel: 'Execute Step' },
    });
  }

  async notifyFollowUpDue(userId: string, leadId: string, leadName: string, followUpId: string) {
    return this.create(userId, {
      type: NotificationType.FOLLOW_UP_DUE,
      title: `Follow-up reminder: ${leadName}`,
      message: `Your scheduled follow-up is due`,
      priority: 'high',
      actionUrl: `/leads/${leadId}`,
      leadId,
      actionData: { followUpId, actionLabel: 'Follow Up' },
    });
  }

  async notifyAISuggestion(userId: string, title: string, suggestion: string, actionUrl?: string, leadId?: string) {
    return this.create(userId, {
      type: NotificationType.AI_SUGGESTION,
      title,
      message: suggestion,
      priority: 'low',
      actionUrl,
      leadId,
      isAiTriggered: true,
      aiReasoning: suggestion,
    });
  }

  async notifyAIInsight(userId: string, insight: string, details: any) {
    return this.create(userId, {
      type: NotificationType.AI_INSIGHT,
      title: '💡 AI Insight',
      message: insight,
      priority: 'low',
      actionData: details,
      isAiTriggered: true,
    });
  }
}
