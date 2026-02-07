import { Module } from '@nestjs/common';
import { MessagesController } from './messages.controller';
import { MessagesService } from './messages.service';
import { DeepLinkService } from './deep-link.service';
import { AiModule } from '../ai/ai.module';

@Module({
  imports: [AiModule],
  controllers: [MessagesController],
  providers: [MessagesService, DeepLinkService],
  exports: [MessagesService, DeepLinkService],
})
export class MessagesModule {}
