import { Controller, Get, Post, Put, Delete, Body, Param, Query, UseGuards } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { CampaignsService } from './campaigns.service';

@ApiTags('Campaigns')
@Controller('campaigns')
@UseGuards(JwtAuthGuard)
@ApiBearerAuth()
export class CampaignsController {
  constructor(private campaignsService: CampaignsService) {}

  @Post()
  @ApiOperation({ summary: 'Create a new campaign' })
  create(
    @CurrentUser('id') userId: string,
    @Body() dto: {
      name: string;
      description?: string;
      objective?: string;
    },
  ) {
    return this.campaignsService.create(userId, dto);
  }

  @Post('generate')
  @ApiOperation({ summary: 'Generate campaign with AI' })
  generateWithAI(
    @CurrentUser('id') userId: string,
    @Body() dto: {
      targetAudience: string;
      product?: string;
      goal: string;
      tone: 'formal' | 'casual' | 'friendly' | 'professional';
      preferredChannels?: string[];
      numberOfSteps?: number;
    },
  ) {
    return this.campaignsService.generateWithAI(userId, dto);
  }

  @Get()
  @ApiOperation({ summary: 'Get all campaigns' })
  findAll(
    @CurrentUser('id') userId: string,
    @Query('status') status?: string,
  ) {
    return this.campaignsService.findAll(userId, { status });
  }

  @Get('ready-to-send')
  @ApiOperation({ summary: 'Get campaign messages ready for human to send' })
  getReadyToSend(
    @CurrentUser('id') userId: string,
    @Query('campaignId') campaignId?: string,
  ) {
    return this.campaignsService.getReadyToSend(userId, campaignId);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get a single campaign' })
  findOne(@CurrentUser('id') userId: string, @Param('id') id: string) {
    return this.campaignsService.findOne(userId, id);
  }

  @Put(':id')
  @ApiOperation({ summary: 'Update a campaign' })
  update(
    @CurrentUser('id') userId: string,
    @Param('id') id: string,
    @Body() dto: {
      name?: string;
      description?: string;
      status?: string;
    },
  ) {
    return this.campaignsService.update(userId, id, dto);
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Delete a campaign' })
  delete(@CurrentUser('id') userId: string, @Param('id') id: string) {
    return this.campaignsService.delete(userId, id);
  }

  @Put(':id/steps')
  @ApiOperation({ summary: 'Set campaign steps' })
  setSteps(
    @CurrentUser('id') userId: string,
    @Param('id') id: string,
    @Body() dto: {
      steps: {
        stepNumber: number;
        name?: string;
        channel: string;
        subject?: string;
        messageTemplate: string;
        delayDays: number;
        delayHours?: number;
        bestTimeSlot?: string;
      }[];
    },
  ) {
    return this.campaignsService.setSteps(userId, id, dto.steps);
  }

  @Post(':id/leads')
  @ApiOperation({ summary: 'Add leads to campaign' })
  addLeads(
    @CurrentUser('id') userId: string,
    @Param('id') id: string,
    @Body() dto: { leadIds: string[] },
  ) {
    return this.campaignsService.addLeads(userId, id, dto.leadIds);
  }

  @Delete(':id/leads/:leadId')
  @ApiOperation({ summary: 'Remove lead from campaign' })
  removeLead(
    @CurrentUser('id') userId: string,
    @Param('id') id: string,
    @Param('leadId') leadId: string,
  ) {
    return this.campaignsService.removeLead(userId, id, leadId);
  }

  @Post(':id/activate')
  @ApiOperation({ summary: 'Activate/start campaign' })
  activate(@CurrentUser('id') userId: string, @Param('id') id: string) {
    return this.campaignsService.activate(userId, id);
  }

  @Post(':id/pause')
  @ApiOperation({ summary: 'Pause campaign' })
  pause(@CurrentUser('id') userId: string, @Param('id') id: string) {
    return this.campaignsService.pause(userId, id);
  }

  @Post(':id/step-executed')
  @ApiOperation({ summary: 'Mark campaign step as executed by human' })
  markStepExecuted(
    @CurrentUser('id') userId: string,
    @Param('id') id: string,
    @Body() dto: {
      leadId: string;
      sent: boolean;
      responded?: boolean;
    },
  ) {
    return this.campaignsService.markStepExecuted(userId, id, dto.leadId, dto);
  }
}
