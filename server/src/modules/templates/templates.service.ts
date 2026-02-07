import { Injectable, NotFoundException, ConflictException } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';

@Injectable()
export class TemplatesService {
  constructor(private prisma: PrismaService) {}

  async create(userId: string, dto: {
    name: string;
    channel: string;
    subject?: string;
    body: string;
    category: string;
    variables?: string[];
    isFavorite?: boolean;
  }) {
    return this.prisma.messageTemplate.create({
      data: {
        userId,
        name: dto.name,
        channel: dto.channel,
        subject: dto.subject,
        body: dto.body,
        category: dto.category,
        variables: dto.variables || [],
        isFavorite: dto.isFavorite ?? false,
      },
    });
  }

  async findAll(userId: string, filters?: { channel?: string; category?: string }) {
    const where: any = { userId };
    if (filters?.channel) where.channel = filters.channel;
    if (filters?.category) where.category = filters.category;

    return this.prisma.messageTemplate.findMany({
      where,
      orderBy: [
        { isFavorite: 'desc' },
        { useCount: 'desc' },
        { name: 'asc' },
      ],
    });
  }

  async findOne(userId: string, id: string) {
    const template = await this.prisma.messageTemplate.findFirst({
      where: { id, userId },
    });

    if (!template) {
      throw new NotFoundException('Template not found');
    }

    return template;
  }

  async findFavorite(userId: string, channel: string) {
    return this.prisma.messageTemplate.findFirst({
      where: { userId, channel, isFavorite: true },
    });
  }

  async update(userId: string, id: string, dto: {
    name?: string;
    channel?: string;
    subject?: string;
    body?: string;
    category?: string;
    variables?: string[];
    isFavorite?: boolean;
  }) {
    const template = await this.prisma.messageTemplate.findFirst({
      where: { id, userId },
    });

    if (!template) {
      throw new NotFoundException('Template not found');
    }

    return this.prisma.messageTemplate.update({
      where: { id },
      data: dto,
    });
  }

  async delete(userId: string, id: string) {
    const template = await this.prisma.messageTemplate.findFirst({
      where: { id, userId },
    });

    if (!template) {
      throw new NotFoundException('Template not found');
    }

    await this.prisma.messageTemplate.delete({ where: { id } });
    return { success: true };
  }

  async duplicate(userId: string, id: string, newName?: string) {
    const template = await this.prisma.messageTemplate.findFirst({
      where: { id, userId },
    });

    if (!template) {
      throw new NotFoundException('Template not found');
    }

    return this.prisma.messageTemplate.create({
      data: {
        userId,
        name: newName || `${template.name} (Copy)`,
        channel: template.channel,
        subject: template.subject,
        body: template.body,
        category: template.category,
        variables: template.variables || [],
        isFavorite: false,
      },
    });
  }

  async setFavorite(userId: string, id: string, isFavorite: boolean) {
    const template = await this.prisma.messageTemplate.findFirst({
      where: { id, userId },
    });

    if (!template) {
      throw new NotFoundException('Template not found');
    }

    return this.prisma.messageTemplate.update({
      where: { id },
      data: { isFavorite },
    });
  }

  async incrementUsage(userId: string, id: string) {
    const template = await this.prisma.messageTemplate.findFirst({
      where: { id, userId },
    });

    if (!template) {
      throw new NotFoundException('Template not found');
    }

    return this.prisma.messageTemplate.update({
      where: { id },
      data: {
        useCount: { increment: 1 },
      },
    });
  }

  /**
   * Fill template variables with actual values
   */
  fillVariables(body: string, variables: Record<string, string>): string {
    let filled = body;
    for (const [key, value] of Object.entries(variables)) {
      filled = filled.replace(new RegExp(`\\{\\{${key}\\}\\}`, 'g'), value);
    }
    return filled;
  }

  /**
   * Extract variables from template body
   */
  extractVariables(body: string): string[] {
    const matches = body.match(/\{\{([^}]+)\}\}/g) || [];
    return [...new Set(matches.map(m => m.slice(2, -2)))];
  }

  /**
   * Preview template with sample data
   */
  async preview(userId: string, id: string, sampleData?: Record<string, string>) {
    const template = await this.findOne(userId, id);

    const defaultSamples: Record<string, string> = {
      name: 'John',
      firstName: 'John',
      lastName: 'Doe',
      company: 'Acme Corp',
      role: 'Product Manager',
      industry: 'Technology',
      location: 'San Francisco',
      email: 'john@example.com',
      phone: '+1234567890',
      ...sampleData,
    };

    const filledBody = this.fillVariables(template.body, defaultSamples);
    const filledSubject = template.subject 
      ? this.fillVariables(template.subject, defaultSamples) 
      : undefined;

    return {
      ...template,
      preview: {
        subject: filledSubject,
        body: filledBody,
      },
    };
  }

  /**
   * Get system templates (predefined)
   */
  async getSystemTemplates() {
    return [
      {
        id: 'sys-email-intro',
        name: 'Email Introduction',
        channel: 'email',
        category: 'introduction',
        subject: 'Quick introduction from {{yourName}}',
        body: `Hi {{name}},

I came across {{company}} and was impressed by what you're doing in the {{industry}} space.

I'm reaching out because I believe we could help you {{valueProposition}}.

Would you be open to a quick 15-minute call this week?

Best,
{{yourName}}`,
        variables: ['name', 'company', 'industry', 'valueProposition', 'yourName'],
      },
      {
        id: 'sys-whatsapp-follow-up',
        name: 'WhatsApp Follow-up',
        channel: 'whatsapp',
        category: 'follow-up',
        body: `Hey {{name}}! 👋

Following up on my earlier message. Would love to chat about how we can help {{company}}.

When works best for a quick call?`,
        variables: ['name', 'company'],
      },
      {
        id: 'sys-linkedin-connect',
        name: 'LinkedIn Connection',
        channel: 'linkedin',
        category: 'connection',
        body: `Hi {{name}},

I noticed your impressive work at {{company}}. I'd love to connect and share some insights that might be valuable for your team.

Looking forward to connecting!`,
        variables: ['name', 'company'],
      },
      {
        id: 'sys-email-follow-up',
        name: 'Email Follow-up',
        channel: 'email',
        category: 'follow-up',
        subject: 'Following up - {{company}}',
        body: `Hi {{name}},

I wanted to follow up on my previous email. I know things can get busy, so I thought I'd reach out again.

Our clients in {{industry}} have seen great results with our solution. Would love to show you how.

Are you available for a brief call this week?

Best,
{{yourName}}`,
        variables: ['name', 'company', 'industry', 'yourName'],
      },
    ];
  }
}
