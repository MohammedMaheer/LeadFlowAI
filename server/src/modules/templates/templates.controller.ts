import { Controller, Get, Post, Patch, Delete, Body, Param, Query, UseGuards, HttpCode, HttpStatus } from '@nestjs/common';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { TemplatesService } from './templates.service';

@Controller('templates')
@UseGuards(JwtAuthGuard)
export class TemplatesController {
  constructor(private templatesService: TemplatesService) {}

  @Post()
  create(
    @CurrentUser('userId') userId: string,
    @Body() dto: {
      name: string;
      channel: string;
      subject?: string;
      body: string;
      category: string;
      variables?: string[];
      isFavorite?: boolean;
    },
  ) {
    return this.templatesService.create(userId, dto);
  }

  @Get()
  findAll(
    @CurrentUser('userId') userId: string,
    @Query('channel') channel?: string,
    @Query('category') category?: string,
  ) {
    return this.templatesService.findAll(userId, { channel, category });
  }

  @Get('system')
  getSystemTemplates() {
    return this.templatesService.getSystemTemplates();
  }

  @Get(':id')
  findOne(
    @CurrentUser('userId') userId: string,
    @Param('id') id: string,
  ) {
    return this.templatesService.findOne(userId, id);
  }

  @Get('favorite/:channel')
  findFavorite(
    @CurrentUser('userId') userId: string,
    @Param('channel') channel: string,
  ) {
    return this.templatesService.findFavorite(userId, channel);
  }

  @Patch(':id')
  update(
    @CurrentUser('userId') userId: string,
    @Param('id') id: string,
    @Body() dto: {
      name?: string;
      channel?: string;
      subject?: string;
      body?: string;
      category?: string;
      variables?: string[];
      isFavorite?: boolean;
    },
  ) {
    return this.templatesService.update(userId, id, dto);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.OK)
  delete(
    @CurrentUser('userId') userId: string,
    @Param('id') id: string,
  ) {
    return this.templatesService.delete(userId, id);
  }

  @Post(':id/duplicate')
  duplicate(
    @CurrentUser('userId') userId: string,
    @Param('id') id: string,
    @Body('name') name?: string,
  ) {
    return this.templatesService.duplicate(userId, id, name);
  }

  @Patch(':id/favorite')
  @HttpCode(HttpStatus.OK)
  setFavorite(
    @CurrentUser('userId') userId: string,
    @Param('id') id: string,
    @Body('isFavorite') isFavorite: boolean = true,
  ) {
    return this.templatesService.setFavorite(userId, id, isFavorite);
  }

  @Post(':id/preview')
  preview(
    @CurrentUser('userId') userId: string,
    @Param('id') id: string,
    @Body() sampleData?: Record<string, string>,
  ) {
    return this.templatesService.preview(userId, id, sampleData);
  }
}
