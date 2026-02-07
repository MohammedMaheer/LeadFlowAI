import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { ScheduleModule } from '@nestjs/schedule';
import { ThrottlerModule } from '@nestjs/throttler';
import { BullModule } from '@nestjs/bullmq';

// Health check
import { HealthController } from './health.controller';

// Core modules
import { PrismaModule } from './prisma/prisma.module';
import { AuthModule } from './modules/auth/auth.module';
import { UsersModule } from './modules/users/users.module';
import { LeadsModule } from './modules/leads/leads.module';
import { CampaignsModule } from './modules/campaigns/campaigns.module';
import { MessagesModule } from './modules/messages/messages.module';
import { FollowUpsModule } from './modules/follow-ups/follow-ups.module';
import { NotificationsModule } from './modules/notifications/notifications.module';
import { AnalyticsModule } from './modules/analytics/analytics.module';
import { AiModule } from './modules/ai/ai.module';
import { LocationModule } from './modules/location/location.module';
import { TemplatesModule } from './modules/templates/templates.module';
import { AuditModule } from './modules/audit/audit.module';
import { LeadDiscoveryModule } from './modules/lead-discovery/lead-discovery.module';

// Workers
import { CampaignWorkerModule } from './modules/workers/campaign-worker.module';
import { FollowUpWorkerModule } from './modules/workers/follow-up-worker.module';
import { AnalyticsWorkerModule } from './modules/workers/analytics-worker.module';

@Module({
  imports: [
    // Configuration
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: '.env',
    }),

    // Rate limiting
    ThrottlerModule.forRoot([
      {
        ttl: 60000, // 1 minute
        limit: 100, // 100 requests per minute
      },
    ]),

    // Scheduling
    ScheduleModule.forRoot(),

    // BullMQ for background jobs
    BullModule.forRoot({
      connection: {
        host: process.env.REDIS_HOST || 'localhost',
        port: parseInt(process.env.REDIS_PORT || '6379'),
        password: process.env.REDIS_PASSWORD || undefined,
      },
    }),

    // Database
    PrismaModule,

    // Feature modules
    AuthModule,
    UsersModule,
    LeadsModule,
    CampaignsModule,
    MessagesModule,
    FollowUpsModule,
    NotificationsModule,
    AnalyticsModule,
    AiModule,
    LocationModule,
    TemplatesModule,
    AuditModule,
    LeadDiscoveryModule, // In-house lead discovery (OpenAI fallback only)

    // Workers
    CampaignWorkerModule,
    FollowUpWorkerModule,
    AnalyticsWorkerModule,
  ],
  controllers: [HealthController],
})
export class AppModule {}
