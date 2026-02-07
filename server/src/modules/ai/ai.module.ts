import { Module } from '@nestjs/common';
import { AiController } from './ai.controller';
import { AiService } from './ai.service';
import { LeadGeneratorService } from './services/lead-generator.service';
import { CampaignGeneratorService } from './services/campaign-generator.service';
import { MessageGeneratorService } from './services/message-generator.service';
import { DecisionEngineService } from './services/decision-engine.service';
import { LeadScoringService } from './services/lead-scoring.service';
import { LocationIntelligenceService } from './services/location-intelligence.service';

@Module({
  controllers: [AiController],
  providers: [
    AiService,
    LeadGeneratorService,
    CampaignGeneratorService,
    MessageGeneratorService,
    DecisionEngineService,
    LeadScoringService,
    LocationIntelligenceService,
  ],
  exports: [
    AiService,
    LeadGeneratorService,
    CampaignGeneratorService,
    MessageGeneratorService,
    DecisionEngineService,
    LeadScoringService,
    LocationIntelligenceService,
  ],
})
export class AiModule {}
