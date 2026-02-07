import { Controller, Get, Patch, Delete, Body, UseGuards, HttpCode, HttpStatus } from '@nestjs/common';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { UsersService } from './users.service';

@Controller('users')
@UseGuards(JwtAuthGuard)
export class UsersController {
  constructor(private usersService: UsersService) {}

  @Get('me')
  getProfile(@CurrentUser('userId') userId: string) {
    return this.usersService.findById(userId);
  }

  @Patch('me')
  updateProfile(
    @CurrentUser('userId') userId: string,
    @Body() dto: {
      name?: string;
      phone?: string;
      company?: string;
      role?: string;
      timezone?: string;
      preferences?: any;
    },
  ) {
    return this.usersService.update(userId, dto);
  }

  @Get('me/consents')
  getConsents(@CurrentUser('userId') userId: string) {
    return this.usersService.getConsents(userId);
  }

  @Patch('me/consents')
  @HttpCode(HttpStatus.OK)
  updateConsents(
    @CurrentUser('userId') userId: string,
    @Body() dto: {
      dataProcessing?: boolean;
      analytics?: boolean;
      marketing?: boolean;
      thirdPartySharing?: boolean;
    },
  ) {
    return this.usersService.updateConsents(userId, dto);
  }

  @Get('me/devices')
  getDevices(@CurrentUser('userId') userId: string) {
    return this.usersService.getDevices(userId);
  }

  @Delete('me/devices/:deviceId')
  @HttpCode(HttpStatus.OK)
  removeDevice(
    @CurrentUser('userId') userId: string,
    @Body('deviceId') deviceId: string,
  ) {
    return this.usersService.removeDevice(userId, deviceId);
  }

  @Delete('me')
  @HttpCode(HttpStatus.OK)
  deleteAccount(@CurrentUser('userId') userId: string) {
    return this.usersService.deleteAccount(userId);
  }
}
