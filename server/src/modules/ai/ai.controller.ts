import { Controller, Post, Body, UseGuards } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { LeadGeneratorService, ICPCriteria, LocationContext } from './services/lead-generator.service';
import { CampaignGeneratorService, CampaignContext } from './services/campaign-generator.service';
import { MessageGeneratorService, MessageContext } from './services/message-generator.service';
import { DecisionEngineService } from './services/decision-engine.service';
import { LeadScoringService } from './services/lead-scoring.service';
import { LocationIntelligenceService } from './services/location-intelligence.service';

@ApiTags('AI')
@Controller('ai')
@UseGuards(JwtAuthGuard)
@ApiBearerAuth()
export class AiController {
  constructor(
    private leadGenerator: LeadGeneratorService,
    private campaignGenerator: CampaignGeneratorService,
    private messageGenerator: MessageGeneratorService,
    private decisionEngine: DecisionEngineService,
    private leadScoring: LeadScoringService,
    private locationIntelligence: LocationIntelligenceService,
  ) {}

  // ==================== LEAD GENERATION ====================

  @Post('generate-leads')
  @ApiOperation({ summary: 'Generate leads based on ICP criteria' })
  async generateLeads(
    @Body() dto: { criteria: ICPCriteria; count?: number },
  ) {
    const leads = await this.leadGenerator.generateFromICP(dto.criteria, dto.count);
    return { leads, total: leads.length };
  }

  @Post('generate-leads-from-location')
  @ApiOperation({ summary: 'Generate location-based leads' })
  async generateLeadsFromLocation(
    @Body() dto: { location: LocationContext; criteria?: ICPCriteria; count?: number },
  ) {
    const leads = await this.leadGenerator.generateFromLocation(
      dto.location,
      dto.criteria,
      dto.count,
    );
    return { leads, total: leads.length };
  }

  @Post('enrich-lead')
  @ApiOperation({ summary: 'AI-enrich an existing lead' })
  async enrichLead(
    @Body() dto: { lead: { name: string; company?: string; role?: string; industry?: string } },
  ) {
    return this.leadGenerator.enrichLead(dto.lead);
  }

  // ==================== LEAD SCORING ====================

  @Post('score-lead')
  @ApiOperation({ summary: 'Score a lead using AI' })
  async scoreLead(
    @Body() dto: { lead: any },
  ) {
    return this.leadScoring.scoreLead(dto.lead);
  }

  @Post('score-leads-batch')
  @ApiOperation({ summary: 'Batch score multiple leads' })
  async scoreLeadsBatch(
    @Body() dto: { leads: { id: string; name: string; company?: string; role?: string }[] },
  ) {
    const results = await this.leadScoring.scoreLeadsBatch(dto.leads);
    return Object.fromEntries(results);
  }

  // ==================== CAMPAIGN GENERATION ====================

  @Post('generate-campaign')
  @ApiOperation({ summary: 'Generate a complete campaign' })
  async generateCampaign(
    @Body() dto: CampaignContext,
  ) {
    return this.campaignGenerator.generateCampaign(dto);
  }

  @Post('generate-adaptive-step')
  @ApiOperation({ summary: 'Generate adaptive next step based on performance' })
  async generateAdaptiveStep(
    @Body() dto: {
      campaign: { name: string; objective: string };
      currentStep: number;
      lead: { name: string; company?: string };
      previousOutcome: 'no_response' | 'opened' | 'clicked' | 'responded';
      daysSinceLastStep: number;
    },
  ) {
    return this.campaignGenerator.generateAdaptiveStep(dto);
  }

  // ==================== MESSAGE GENERATION ====================

  @Post('generate-message')
  @ApiOperation({ summary: 'Generate a personalized outreach message' })
  async generateMessage(
    @Body() dto: MessageContext,
  ) {
    return this.messageGenerator.generateMessage(dto);
  }

  @Post('generate-follow-up')
  @ApiOperation({ summary: 'Generate a follow-up message' })
  async generateFollowUp(
    @Body() dto: {
      lead: { name: string; company?: string };
      channel: 'whatsapp' | 'linkedin' | 'email';
      previousMessage: string;
      daysSince: number;
      outcome: 'no_response' | 'opened' | 'partial_response';
    },
  ) {
    return this.messageGenerator.generateFollowUp(dto);
  }

  @Post('personalize-message')
  @ApiOperation({ summary: 'Personalize a template message' })
  async personalizeMessage(
    @Body() dto: { template: string; lead: { name: string; company?: string; role?: string } },
  ) {
    const personalized = this.messageGenerator.personalizeMessage(dto.template, dto.lead);
    return { message: personalized };
  }

  // ==================== DECISION ENGINE ====================

  @Post('should-follow-up')
  @ApiOperation({ summary: 'AI decides if lead needs follow-up' })
  async shouldFollowUp(
    @Body() dto: {
      lead: { name: string; company?: string; score: number; lastContactedAt?: Date };
      messageHistory: { sentAt: Date; outcome?: string }[];
      campaignActive: boolean;
    },
  ) {
    return this.decisionEngine.shouldFollowUp(dto);
  }

  @Post('should-switch-channel')
  @ApiOperation({ summary: 'AI decides if channel should be switched' })
  async shouldSwitchChannel(
    @Body() dto: {
      currentChannel: string;
      attempts: { channel: string; outcome: string }[];
      leadPreferences?: string[];
    },
  ) {
    return this.decisionEngine.shouldSwitchChannel(dto);
  }

  @Post('prioritize-leads')
  @ApiOperation({ summary: 'AI prioritizes leads for outreach' })
  async prioritizeLeads(
    @Body() dto: {
      leads: { id: string; name: string; company?: string; score: number; lastActivity?: Date }[];
    },
  ) {
    return this.decisionEngine.prioritizeLeads(dto.leads);
  }

  @Post('suggest-send-time')
  @ApiOperation({ summary: 'AI suggests optimal send time' })
  async suggestSendTime(
    @Body() dto: {
      leadTimezone?: string;
      channel: string;
      dayOfWeek?: number;
    },
  ) {
    return this.decisionEngine.suggestBestSendTime(dto);
  }

  // ==================== LOCATION INTELLIGENCE ====================

  @Post('analyze-location')
  @ApiOperation({ summary: 'Analyze location for business context' })
  async analyzeLocation(
    @Body() dto: {
      latitude: number;
      longitude: number;
      city?: string;
      state?: string;
      country?: string;
      address?: string;
    },
  ) {
    return this.locationIntelligence.analyzeLocation(dto);
  }
}
