import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import OpenAI from 'openai';
import { ConfigService } from '@nestjs/config';

@Injectable()
export class AnalyticsService {
  private readonly logger = new Logger(AnalyticsService.name);
  private openai: OpenAI | null = null;

  constructor(
    private prisma: PrismaService,
    private config: ConfigService,
  ) {
    const apiKey = this.config.get<string>('OPENAI_API_KEY');
    if (apiKey) {
      this.openai = new OpenAI({ apiKey });
    } else {
      this.logger.warn('OpenAI API key not configured - AI insights will be disabled');
    }
  }

  async getDashboardStats(userId: string) {
    const [
      totalLeads,
      newLeadsThisWeek,
      hotLeads,
      messagesSent,
      responsesReceived,
      activeCampaigns,
      pendingFollowUps,
      overdueFollowUps,
    ] = await Promise.all([
      this.prisma.lead.count({ where: { userId } }),
      this.prisma.lead.count({
        where: {
          userId,
          createdAt: { gte: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000) },
        },
      }),
      this.prisma.lead.count({
        where: { userId, score: { gte: 80 } },
      }),
      this.prisma.messageLog.count({
        where: { userId, confirmedSent: true },
      }),
      this.prisma.messageLog.count({
        where: { userId, outcomeStatus: { in: ['replied', 'positive', 'meeting_booked'] } },
      }),
      this.prisma.campaign.count({
        where: { userId, status: 'active' },
      }),
      this.prisma.followUp.count({
        where: { userId, status: 'pending' },
      }),
      this.prisma.followUp.count({
        where: { userId, status: 'pending', dueAt: { lt: new Date() } },
      }),
    ]);

    const responseRate = messagesSent > 0 ? (responsesReceived / messagesSent) * 100 : 0;

    return {
      leads: {
        total: totalLeads,
        newThisWeek: newLeadsThisWeek,
        hot: hotLeads,
      },
      messages: {
        sent: messagesSent,
        responses: responsesReceived,
        responseRate: Math.round(responseRate * 10) / 10,
      },
      campaigns: {
        active: activeCampaigns,
      },
      followUps: {
        pending: pendingFollowUps,
        overdue: overdueFollowUps,
      },
    };
  }

  async getLeadsByStatus(userId: string) {
    const results = await this.prisma.lead.groupBy({
      by: ['status'],
      where: { userId },
      _count: { id: true },
    });

    return results.map((r: { status: string; _count: { id: number } }) => ({
      status: r.status,
      count: r._count.id,
    }));
  }

  async getLeadsBySource(userId: string) {
    const results = await this.prisma.lead.groupBy({
      by: ['source'],
      where: { userId },
      _count: { id: true },
    });

    return results.map((r: { source: string | null; _count: { id: number } }) => ({
      source: r.source,
      count: r._count.id,
    }));
  }

  async getMessagesByChannel(userId: string) {
    const results = await this.prisma.messageLog.groupBy({
      by: ['channel'],
      where: { userId, confirmedSent: true },
      _count: { id: true },
    });

    return results.map((r: { channel: string; _count: { id: number } }) => ({
      channel: r.channel,
      count: r._count.id,
    }));
  }

  async getResponseRateByChannel(userId: string) {
    const channels = ['email', 'whatsapp', 'linkedin', 'sms'];
    const results = [];

    for (const channel of channels) {
      const [sent, responded] = await Promise.all([
        this.prisma.messageLog.count({
          where: { userId, channel, confirmedSent: true },
        }),
        this.prisma.messageLog.count({
          where: { userId, channel, outcomeStatus: { in: ['replied', 'positive', 'meeting_booked'] } },
        }),
      ]);

      if (sent > 0) {
        results.push({
          channel,
          sent,
          responded,
          rate: Math.round((responded / sent) * 1000) / 10,
        });
      }
    }

    return results;
  }

  async getActivityTimeline(userId: string, days: number = 30) {
    const startDate = new Date();
    startDate.setDate(startDate.getDate() - days);

    const messages = await this.prisma.messageLog.findMany({
      where: {
        userId,
        confirmedSent: true,
        createdAt: { gte: startDate },
      },
      select: {
        createdAt: true,
        channel: true,
        outcomeStatus: true,
      },
      orderBy: { createdAt: 'asc' },
    });

    // Group by date
    const timeline: Record<string, { sent: number; responses: number }> = {};
    
    for (const msg of messages) {
      const date = msg.createdAt.toISOString().split('T')[0];
      if (!timeline[date]) {
        timeline[date] = { sent: 0, responses: 0 };
      }
      timeline[date].sent++;
      if (['replied', 'positive', 'meeting_booked'].includes(msg.outcomeStatus || '')) {
        timeline[date].responses++;
      }
    }

    return Object.entries(timeline).map(([date, data]) => ({
      date,
      ...data,
    }));
  }

  async getCampaignPerformance(userId: string) {
    const campaigns = await this.prisma.campaign.findMany({
      where: { userId },
      include: {
        campaignLeads: {
          include: {
            lead: {
              select: { status: true },
            },
          },
        },
        _count: {
          select: { steps: true },
        },
      },
    });

    return campaigns.map((c: any) => {
      const totalLeads = c.campaignLeads.length;
      const converted = c.campaignLeads.filter((cl: { lead: { status: string }; status: string }) => 
        cl.lead.status === 'converted' || cl.status === 'converted'
      ).length;
      const responded = c.campaignLeads.filter((cl: { status: string }) => 
        ['responded', 'converted'].includes(cl.status)
      ).length;

      return {
        id: c.id,
        name: c.name,
        status: c.status,
        totalLeads,
        converted,
        responded,
        conversionRate: totalLeads > 0 ? Math.round((converted / totalLeads) * 1000) / 10 : 0,
        responseRate: totalLeads > 0 ? Math.round((responded / totalLeads) * 1000) / 10 : 0,
        stepsCount: c._count.steps,
      };
    });
  }

  async getTopPerformingLeads(userId: string, limit: number = 10) {
    return this.prisma.lead.findMany({
      where: { userId },
      orderBy: { score: 'desc' },
      take: limit,
      select: {
        id: true,
        name: true,
        company: true,
        score: true,
        status: true,
        lastContactedAt: true,
      },
    });
  }

  async getAIInsights(userId: string) {
    const stats = await this.getDashboardStats(userId);
    const byChannel = await this.getResponseRateByChannel(userId);
    const byStatus = await this.getLeadsByStatus(userId);
    const campaigns = await this.getCampaignPerformance(userId);

    const prompt = `
Analyze these sales outreach metrics and provide 3-5 actionable insights:

Dashboard Stats:
- Total Leads: ${stats.leads.total}
- Hot Leads (score 80+): ${stats.leads.hot}
- Messages Sent: ${stats.messages.sent}
- Response Rate: ${stats.messages.responseRate}%
- Active Campaigns: ${stats.campaigns.active}
- Pending Follow-ups: ${stats.followUps.pending}
- Overdue Follow-ups: ${stats.followUps.overdue}

Response Rate by Channel:
${byChannel.map(c => `- ${c.channel}: ${c.rate}% (${c.responded}/${c.sent})`).join('\n')}

Leads by Status:
${byStatus.map((s: { status: string; count: number }) => `- ${s.status}: ${s.count}`).join('\n')}

Campaign Performance:
${campaigns.map((c: { name: string; responseRate: number; conversionRate: number }) => `- ${c.name}: ${c.responseRate}% response, ${c.conversionRate}% conversion`).join('\n')}

Provide insights in JSON format:
{
  "insights": [
    {
      "type": "success|warning|opportunity|tip",
      "title": "Short title",
      "message": "Detailed insight",
      "actionable": "Specific action to take"
    }
  ]
}
`;

    // Check if OpenAI is configured
    if (!this.openai) {
      return {
        insights: [{
          type: 'tip',
          title: 'AI Insights Unavailable',
          message: 'Configure your OpenAI API key to enable AI-powered insights',
          actionable: 'Add OPENAI_API_KEY to your environment variables'
        }],
        generatedAt: new Date(),
      };
    }

    try {
      const response = await this.openai.chat.completions.create({
        model: this.config.get('OPENAI_MODEL', 'gpt-4o-mini'),
        messages: [{ role: 'user', content: prompt }],
        temperature: 0.7,
      });

      const content = response.choices[0]?.message?.content || '{}';
      const parsed = JSON.parse(content.replace(/```json\n?|\n?```/g, ''));

      return {
        insights: parsed.insights || [],
        generatedAt: new Date(),
      };
    } catch (error) {
      this.logger.error('Failed to generate AI insights', error);
      return {
        insights: [],
        error: 'Failed to generate AI insights',
      };
    }
  }

  async createSnapshot(userId: string, periodType: string = 'daily') {
    const stats = await this.getDashboardStats(userId);
    const byChannel = await this.getResponseRateByChannel(userId);
    const byStatus = await this.getLeadsByStatus(userId);

    const now = new Date();
    const periodStart = new Date(now);
    periodStart.setHours(0, 0, 0, 0);
    
    const periodEnd = new Date(periodStart);
    periodEnd.setDate(periodEnd.getDate() + 1);

    return this.prisma.analyticsSnapshot.create({
      data: {
        userId,
        periodType,
        periodStart,
        periodEnd,
        newLeads: stats.leads.newThisWeek,
        contactedLeads: stats.messages.sent,
        respondedLeads: stats.messages.responses,
        convertedLeads: 0, // Would need to track this
        messagesSent: stats.messages.sent,
        messagesOpened: 0, // Would need tracking pixels
        responseRate: stats.messages.responseRate,
        channelStats: byChannel as any,
        aiInsights: [],
        recommendedActions: [],
      },
    });
  }

  async getSnapshots(userId: string, days: number = 30) {
    const startDate = new Date();
    startDate.setDate(startDate.getDate() - days);

    return this.prisma.analyticsSnapshot.findMany({
      where: {
        userId,
        periodStart: { gte: startDate },
      },
      orderBy: { periodStart: 'asc' },
    });
  }
}
