import { Module } from '@nestjs/common';
import { BullModule } from '@nestjs/bullmq';
import { PrismaModule } from '../../prisma/prisma.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { CampaignWorkerProcessor } from './campaign-worker.processor';

@Module({
  imports: [
    PrismaModule,
    NotificationsModule,
    BullModule.registerQueue({
      name: 'campaign-execution',
    }),
  ],
  providers: [CampaignWorkerProcessor],
})
export class CampaignWorkerModule {}
