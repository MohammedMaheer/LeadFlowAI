import { Controller, Get, Post, Put, Body, Param, Query, UseGuards } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { MessagesService } from './messages.service';
import { DeepLinkService } from './deep-link.service';

@ApiTags('Messages')
@Controller('messages')
@UseGuards(JwtAuthGuard)
@ApiBearerAuth()
export class MessagesController {
  constructor(
    private messagesService: MessagesService,
    private deepLinkService: DeepLinkService,
  ) {}

  /**
   * STEP 1: Prepare a message with AI
   * Returns the message, deep link, and instructions
   */
  @Post('prepare')
  @ApiOperation({ summary: 'Prepare a message for sending (AI generates, creates deep link)' })
  prepareMessage(
    @CurrentUser('id') userId: string,
    @Body() dto: {
      leadId: string;
      channel: 'whatsapp' | 'linkedin' | 'email';
      campaignId?: string;
      campaignStep?: number;
      customMessage?: string;
    },
  ) {
    return this.messagesService.prepareMessage(userId, dto);
  }

  /**
   * STEP 2: Mark that user opened the deep link
   */
  @Post(':id/opened')
  @ApiOperation({ summary: 'Mark that user opened the app via deep link' })
  markDeepLinkOpened(
    @CurrentUser('id') userId: string,
    @Param('id') messageLogId: string,
  ) {
    return this.messagesService.markDeepLinkOpened(userId, messageLogId);
  }

  /**
   * STEP 3: Human confirms they sent the message
   */
  @Post(':id/confirm-sent')
  @ApiOperation({ summary: 'Human confirms they manually sent the message' })
  confirmSent(
    @CurrentUser('id') userId: string,
    @Param('id') messageLogId: string,
  ) {
    return this.messagesService.confirmSent(userId, messageLogId);
  }

  /**
   * STEP 4: Human records the outcome
   */
  @Post(':id/outcome')
  @ApiOperation({ summary: 'Human records the message outcome (read, responded, ignored)' })
  recordOutcome(
    @CurrentUser('id') userId: string,
    @Param('id') messageLogId: string,
    @Body() outcome: {
      status: 'sent' | 'read' | 'responded' | 'ignored';
      responseReceived?: boolean;
      responseSentiment?: 'positive' | 'neutral' | 'negative';
      responseNotes?: string;
    },
  ) {
    return this.messagesService.recordOutcome(userId, messageLogId, outcome);
  }

  /**
   * Get message logs
   */
  @Get('logs')
  @ApiOperation({ summary: 'Get message logs' })
  getLogs(
    @CurrentUser('id') userId: string,
    @Query() filters: {
      leadId?: string;
      campaignId?: string;
      channel?: string;
      confirmedSent?: boolean;
      limit?: number;
      offset?: number;
    },
  ) {
    return this.messagesService.getLogs(userId, filters);
  }

  /**
   * Get pending messages (prepared but not sent)
   */
  @Get('pending')
  @ApiOperation({ summary: 'Get pending messages awaiting human action' })
  getPendingMessages(@CurrentUser('id') userId: string) {
    return this.messagesService.getPendingMessages(userId);
  }

  /**
   * Generate a deep link directly (utility endpoint)
   */
  @Post('deep-link')
  @ApiOperation({ summary: 'Generate a deep link for any channel' })
  generateDeepLink(
    @Body() dto: {
      channel: 'whatsapp' | 'linkedin' | 'email' | 'sms';
      recipient: string;
      message: string;
      subject?: string;
    },
  ) {
    return this.deepLinkService.generateDeepLink(
      dto.channel,
      dto.recipient,
      dto.message,
      { subject: dto.subject },
    );
  }
}
