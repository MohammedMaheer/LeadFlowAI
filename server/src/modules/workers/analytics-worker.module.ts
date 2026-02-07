import { Module } from '@nestjs/common';
import { ScheduleModule } from '@nestjs/schedule';
import { PrismaModule } from '../../prisma/prisma.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { AnalyticsWorkerService } from './analytics-worker.service';

@Module({
  imports: [
    PrismaModule,
    NotificationsModule,
    ScheduleModule.forRoot(),
  ],
  providers: [AnalyticsWorkerService],
})
export class AnalyticsWorkerModule {}
