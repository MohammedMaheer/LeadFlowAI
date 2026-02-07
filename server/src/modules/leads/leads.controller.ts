import { Controller, Get, Post, Put, Delete, Body, Param, Query, UseGuards } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { LeadsService } from './leads.service';
import { CreateLeadDto, UpdateLeadDto, LeadFilters } from './dto/lead.dto';

@ApiTags('Leads')
@Controller('leads')
@UseGuards(JwtAuthGuard)
@ApiBearerAuth()
export class LeadsController {
  constructor(private leadsService: LeadsService) {}

  @Post()
  @ApiOperation({ summary: 'Create a new lead' })
  create(@CurrentUser('id') userId: string, @Body() dto: CreateLeadDto) {
    return this.leadsService.create(userId, dto);
  }

  @Get()
  @ApiOperation({ summary: 'Get all leads with filters' })
  findAll(@CurrentUser('id') userId: string, @Query() filters: LeadFilters) {
    return this.leadsService.findAll(userId, filters);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get a single lead' })
  findOne(@CurrentUser('id') userId: string, @Param('id') id: string) {
    return this.leadsService.findOne(userId, id);
  }

  @Put(':id')
  @ApiOperation({ summary: 'Update a lead' })
  update(
    @CurrentUser('id') userId: string,
    @Param('id') id: string,
    @Body() dto: UpdateLeadDto,
  ) {
    return this.leadsService.update(userId, id, dto);
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Delete a lead' })
  delete(@CurrentUser('id') userId: string, @Param('id') id: string) {
    return this.leadsService.delete(userId, id);
  }

  @Put(':id/star')
  @ApiOperation({ summary: 'Toggle lead star status' })
  toggleStar(@CurrentUser('id') userId: string, @Param('id') id: string) {
    return this.leadsService.toggleStar(userId, id);
  }

  @Post('bulk')
  @ApiOperation({ summary: 'Bulk create leads' })
  bulkCreate(
    @CurrentUser('id') userId: string,
    @Body() dto: { leads: CreateLeadDto[] },
  ) {
    return this.leadsService.bulkCreate(userId, dto.leads);
  }

  @Post(':id/enrich')
  @ApiOperation({ summary: 'Enrich lead with AI' })
  enrichWithAI(@CurrentUser('id') userId: string, @Param('id') id: string) {
    return this.leadsService.enrichWithAI(userId, id);
  }

  @Post(':id/rescore')
  @ApiOperation({ summary: 'Re-score lead with AI' })
  rescore(@CurrentUser('id') userId: string, @Param('id') id: string) {
    return this.leadsService.rescore(userId, id);
  }

  @Put(':id/location')
  @ApiOperation({ summary: 'Update lead location data' })
  updateLocation(
    @CurrentUser('id') userId: string,
    @Param('id') id: string,
    @Body() location: {
      latitude: number;
      longitude: number;
      city?: string;
      state?: string;
      country?: string;
      areaType?: string;
    },
  ) {
    return this.leadsService.updateLocation(userId, id, location);
  }
}
