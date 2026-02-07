import { Module } from '@nestjs/common';
import { BullModule } from '@nestjs/bullmq';
import { CampaignsController } from './campaigns.controller';
import { CampaignsService } from './campaigns.service';
import { AiModule } from '../ai/ai.module';
import { MessagesModule } from '../messages/messages.module';

@Module({
  imports: [
    AiModule,
    MessagesModule,
    BullModule.registerQueue({
      name: 'campaign-execution',
    }),
  ],
  controllers: [CampaignsController],
  providers: [CampaignsService],
  exports: [CampaignsService],
})
export class CampaignsModule {}
