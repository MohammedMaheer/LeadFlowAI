import { Module } from '@nestjs/common';
import { BullModule } from '@nestjs/bullmq';
import { PrismaModule } from '../../prisma/prisma.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { FollowUpWorkerProcessor } from './follow-up-worker.processor';

@Module({
  imports: [
    PrismaModule,
    NotificationsModule,
    BullModule.registerQueue({
      name: 'follow-up-reminders',
    }),
  ],
  providers: [FollowUpWorkerProcessor],
})
export class FollowUpWorkerModule {}
