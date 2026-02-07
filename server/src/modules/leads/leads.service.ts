import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { LeadScoringService } from '../ai/services/lead-scoring.service';
import { LeadGeneratorService } from '../ai/services/lead-generator.service';
import { CreateLeadDto, UpdateLeadDto, LeadFilters } from './dto/lead.dto';

@Injectable()
export class LeadsService {
  constructor(
    private prisma: PrismaService,
    private leadScoring: LeadScoringService,
    private leadGenerator: LeadGeneratorService,
  ) {}

  async create(userId: string, dto: CreateLeadDto) {
    // Score the lead with AI
    const scoreResult = await this.leadScoring.scoreLead(dto);

    const lead = await this.prisma.lead.create({
      data: {
        userId,
        ...dto,
        score: scoreResult.score,
        scoreCategory: scoreResult.category,
        qualificationNotes: scoreResult.reasoning,
      },
    });

    return lead;
  }

  async findAll(userId: string, filters?: LeadFilters) {
    const where: any = { userId };

    if (filters?.status) {
      where.status = filters.status;
    }
    if (filters?.scoreCategory) {
      where.scoreCategory = filters.scoreCategory;
    }
    if (filters?.isStarred !== undefined) {
      where.isStarred = filters.isStarred;
    }
    if (filters?.source) {
      where.source = filters.source;
    }
    if (filters?.search) {
      where.OR = [
        { name: { contains: filters.search, mode: 'insensitive' } },
        { company: { contains: filters.search, mode: 'insensitive' } },
        { email: { contains: filters.search, mode: 'insensitive' } },
      ];
    }

    const [leads, total] = await Promise.all([
      this.prisma.lead.findMany({
        where,
        include: {
          location: true,
          aiProfile: true,
        },
        orderBy: filters?.orderBy 
          ? { [filters.orderBy]: filters.orderDir || 'desc' }
          : { createdAt: 'desc' },
        skip: filters?.offset || 0,
        take: filters?.limit || 50,
      }),
      this.prisma.lead.count({ where }),
    ]);

    return { leads, total };
  }

  async findOne(userId: string, id: string) {
    const lead = await this.prisma.lead.findFirst({
      where: { id, userId },
      include: {
        location: true,
        aiProfile: true,
        messageLogs: {
          orderBy: { createdAt: 'desc' },
          take: 10,
        },
        followUps: {
          where: { status: 'pending' },
          orderBy: { dueAt: 'asc' },
        },
        campaignLeads: {
          include: {
            campaign: true,
          },
        },
      },
    });

    if (!lead) {
      throw new NotFoundException('Lead not found');
    }

    return lead;
  }

  async update(userId: string, id: string, dto: UpdateLeadDto) {
    const lead = await this.prisma.lead.findFirst({
      where: { id, userId },
    });

    if (!lead) {
      throw new NotFoundException('Lead not found');
    }

    return this.prisma.lead.update({
      where: { id },
      data: dto,
    });
  }

  async delete(userId: string, id: string) {
    const lead = await this.prisma.lead.findFirst({
      where: { id, userId },
    });

    if (!lead) {
      throw new NotFoundException('Lead not found');
    }

    await this.prisma.lead.delete({ where: { id } });
    return { success: true };
  }

  async toggleStar(userId: string, id: string) {
    const lead = await this.prisma.lead.findFirst({
      where: { id, userId },
    });

    if (!lead) {
      throw new NotFoundException('Lead not found');
    }

    return this.prisma.lead.update({
      where: { id },
      data: { isStarred: !lead.isStarred },
    });
  }

  async bulkCreate(userId: string, leads: CreateLeadDto[]) {
    const created = await Promise.all(
      leads.map(lead => this.create(userId, lead)),
    );
    return { created: created.length, leads: created };
  }

  async importAILeads(userId: string, leadIds: string[], source: string = 'ai_generated') {
    // This would be called after user reviews AI-generated leads
    // For now, just create them with the source marker
    return { imported: leadIds.length };
  }

  async enrichWithAI(userId: string, id: string) {
    const lead = await this.findOne(userId, id);
    
    const enrichment = await this.leadGenerator.enrichLead({
      name: lead.name,
      company: lead.company || undefined,
      role: lead.role || undefined,
      industry: lead.industry || undefined,
    });

    // Update or create AI profile
    await this.prisma.aILeadProfile.upsert({
      where: { leadId: id },
      create: {
        leadId: id,
        ...enrichment,
        confidence: 0.7,
      },
      update: {
        ...enrichment,
        generatedAt: new Date(),
      },
    });

    return this.findOne(userId, id);
  }

  async updateLocation(userId: string, leadId: string, location: {
    latitude: number;
    longitude: number;
    city?: string;
    state?: string;
    country?: string;
    areaType?: string;
    areaConfidence?: number;
  }) {
    const lead = await this.prisma.lead.findFirst({
      where: { id: leadId, userId },
    });

    if (!lead) {
      throw new NotFoundException('Lead not found');
    }

    return this.prisma.leadLocation.upsert({
      where: { leadId },
      create: {
        leadId,
        ...location,
      },
      update: location,
    });
  }

  async rescore(userId: string, id: string) {
    const lead = await this.findOne(userId, id);
    
    // Get message history
    const messageHistory = lead.messageLogs?.map((m: { outcomeStatus?: string | null; channel: string }) => ({
      outcome: m.outcomeStatus || 'unknown',
      channel: m.channel,
    })) || [];

    // Convert null to undefined for optional fields
    const scoreResult = await this.leadScoring.scoreLead({
      name: lead.name,
      email: lead.email ?? undefined,
      company: lead.company ?? undefined,
      role: lead.role ?? undefined,
      industry: lead.industry ?? undefined,
      companySize: lead.companySize ?? undefined,
      source: lead.source ?? undefined,
      notes: lead.qualificationNotes ?? undefined,
      messageHistory,
    });

    return this.prisma.lead.update({
      where: { id },
      data: {
        score: scoreResult.score,
        scoreCategory: scoreResult.category,
        qualificationNotes: scoreResult.reasoning,
      },
    });
  }
}
