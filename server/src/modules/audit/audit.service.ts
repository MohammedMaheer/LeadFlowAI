import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';

export enum AuditAction {
  // Auth
  LOGIN = 'auth.login',
  LOGOUT = 'auth.logout',
  REGISTER = 'auth.register',
  PASSWORD_CHANGE = 'auth.password_change',
  
  // Leads
  LEAD_CREATE = 'lead.create',
  LEAD_UPDATE = 'lead.update',
  LEAD_DELETE = 'lead.delete',
  LEAD_IMPORT = 'lead.import',
  LEAD_AI_GENERATE = 'lead.ai_generate',
  LEAD_AI_ENRICH = 'lead.ai_enrich',
  
  // Messages
  MESSAGE_PREPARE = 'message.prepare',
  MESSAGE_LINK_OPENED = 'message.link_opened',
  MESSAGE_SENT = 'message.sent',
  MESSAGE_OUTCOME = 'message.outcome',
  
  // Campaigns
  CAMPAIGN_CREATE = 'campaign.create',
  CAMPAIGN_UPDATE = 'campaign.update',
  CAMPAIGN_ACTIVATE = 'campaign.activate',
  CAMPAIGN_PAUSE = 'campaign.pause',
  CAMPAIGN_DELETE = 'campaign.delete',
  CAMPAIGN_AI_GENERATE = 'campaign.ai_generate',
  
  // Follow-ups
  FOLLOW_UP_CREATE = 'follow_up.create',
  FOLLOW_UP_COMPLETE = 'follow_up.complete',
  FOLLOW_UP_SNOOZE = 'follow_up.snooze',
  FOLLOW_UP_AI_GENERATE = 'follow_up.ai_generate',
  
  // Templates
  TEMPLATE_CREATE = 'template.create',
  TEMPLATE_UPDATE = 'template.update',
  TEMPLATE_DELETE = 'template.delete',
  
  // Settings
  SETTINGS_UPDATE = 'settings.update',
  CONSENT_UPDATE = 'consent.update',
  
  // Data
  DATA_EXPORT = 'data.export',
  DATA_DELETE = 'data.delete',
}

@Injectable()
export class AuditService {
  constructor(private prisma: PrismaService) {}

  async log(params: {
    userId: string;
    action: string;
    entityType: string;
    entityId?: string;
    oldValue?: any;
    newValue?: any;
    ipAddress?: string;
    userAgent?: string;
    deviceId?: string;
  }) {
    return this.prisma.auditLog.create({
      data: {
        userId: params.userId,
        action: params.action,
        entityType: params.entityType,
        entityId: params.entityId,
        oldValue: params.oldValue,
        newValue: params.newValue,
        ipAddress: params.ipAddress,
        userAgent: params.userAgent,
        deviceId: params.deviceId,
      },
    });
  }

  async findAll(userId: string, filters?: {
    action?: string;
    entityType?: string;
    entityId?: string;
    startDate?: Date;
    endDate?: Date;
    limit?: number;
    offset?: number;
  }) {
    const where: any = { userId };
    
    if (filters?.action) where.action = filters.action;
    if (filters?.entityType) where.entityType = filters.entityType;
    if (filters?.entityId) where.entityId = filters.entityId;
    if (filters?.startDate || filters?.endDate) {
      where.createdAt = {};
      if (filters.startDate) where.createdAt.gte = filters.startDate;
      if (filters.endDate) where.createdAt.lte = filters.endDate;
    }

    const [items, total] = await Promise.all([
      this.prisma.auditLog.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        take: filters?.limit || 50,
        skip: filters?.offset || 0,
      }),
      this.prisma.auditLog.count({ where }),
    ]);

    return { items, total };
  }

  async findByEntity(userId: string, entityType: string, entityId: string) {
    return this.prisma.auditLog.findMany({
      where: { userId, entityType, entityId },
      orderBy: { createdAt: 'desc' },
    });
  }

  async getActivitySummary(userId: string, days: number = 7) {
    const startDate = new Date();
    startDate.setDate(startDate.getDate() - days);

    const logs = await this.prisma.auditLog.findMany({
      where: {
        userId,
        createdAt: { gte: startDate },
      },
      select: { action: true },
    });

    const summary: Record<string, number> = {};
    for (const log of logs) {
      summary[log.action] = (summary[log.action] || 0) + 1;
    }

    return summary;
  }

  // Convenience methods for common actions
  async logAuth(userId: string, action: 'login' | 'logout' | 'register', newValue?: any, ipAddress?: string, userAgent?: string) {
    return this.log({
      userId,
      action: `auth.${action}`,
      entityType: 'user',
      entityId: userId,
      newValue,
      ipAddress,
      userAgent,
    });
  }

  async logLeadAction(userId: string, action: string, leadId: string, newValue?: any, oldValue?: any) {
    return this.log({
      userId,
      action: `lead.${action}`,
      entityType: 'lead',
      entityId: leadId,
      newValue,
      oldValue,
    });
  }

  async logMessageAction(userId: string, action: string, messageId: string, newValue?: any) {
    return this.log({
      userId,
      action: `message.${action}`,
      entityType: 'message',
      entityId: messageId,
      newValue,
    });
  }

  async logCampaignAction(userId: string, action: string, campaignId: string, newValue?: any, oldValue?: any) {
    return this.log({
      userId,
      action: `campaign.${action}`,
      entityType: 'campaign',
      entityId: campaignId,
      newValue,
      oldValue,
    });
  }

  async cleanOldLogs(olderThanDays: number = 90) {
    const cutoffDate = new Date();
    cutoffDate.setDate(cutoffDate.getDate() - olderThanDays);

    const result = await this.prisma.auditLog.deleteMany({
      where: { createdAt: { lt: cutoffDate } },
    });

    return { deleted: result.count };
  }
}
