import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';

@Injectable()
export class UsersService {
  constructor(private prisma: PrismaService) {}

  async findById(id: string) {
    const user = await this.prisma.user.findUnique({
      where: { id },
      select: {
        id: true,
        email: true,
        fullName: true,
        phone: true,
        timezone: true,
        avatarUrl: true,
        isActive: true,
        createdAt: true,
        updatedAt: true,
      },
    });

    if (!user) {
      throw new NotFoundException('User not found');
    }

    return user;
  }

  async findByEmail(email: string) {
    return this.prisma.user.findUnique({
      where: { email: email.toLowerCase() },
    });
  }

  async update(id: string, dto: {
    fullName?: string;
    phone?: string;
    timezone?: string;
    avatarUrl?: string;
  }) {
    return this.prisma.user.update({
      where: { id },
      data: dto,
      select: {
        id: true,
        email: true,
        fullName: true,
        phone: true,
        timezone: true,
        avatarUrl: true,
        updatedAt: true,
      },
    });
  }

  async getConsents(userId: string) {
    const consents = await this.prisma.consent.findMany({
      where: { userId },
    });

    // Return as key-value object for easier frontend use
    const consentMap: Record<string, boolean> = {
      location: false,
      ai_usage: false,
      analytics: false,
      notifications: false,
    };

    for (const consent of consents) {
      consentMap[consent.type] = consent.granted;
    }

    return consentMap;
  }

  async updateConsent(userId: string, type: string, granted: boolean, ipAddress?: string, userAgent?: string) {
    return this.prisma.consent.upsert({
      where: {
        userId_type: { userId, type },
      },
      update: {
        granted,
        grantedAt: granted ? new Date() : null,
        revokedAt: granted ? null : new Date(),
        ipAddress,
        userAgent,
      },
      create: {
        userId,
        type,
        granted,
        grantedAt: granted ? new Date() : null,
        ipAddress,
        userAgent,
      },
    });
  }

  async updateConsents(userId: string, consents: Record<string, boolean>, ipAddress?: string, userAgent?: string) {
    const results = [];
    for (const [type, granted] of Object.entries(consents)) {
      const result = await this.updateConsent(userId, type, granted, ipAddress, userAgent);
      results.push(result);
    }
    return this.getConsents(userId);
  }

  async getDevices(userId: string) {
    return this.prisma.device.findMany({
      where: { userId },
      select: {
        id: true,
        deviceId: true,
        deviceName: true,
        platform: true,
        lastActiveAt: true,
        isActive: true,
        createdAt: true,
      },
      orderBy: { lastActiveAt: 'desc' },
    });
  }

  async removeDevice(userId: string, deviceId: string) {
    const device = await this.prisma.device.findFirst({
      where: { id: deviceId, userId },
    });

    if (!device) {
      throw new NotFoundException('Device not found');
    }

    // Delete associated refresh tokens
    await this.prisma.refreshToken.deleteMany({
      where: { deviceId: device.deviceId },
    });

    await this.prisma.device.delete({
      where: { id: deviceId },
    });

    return { success: true };
  }

  async deleteAccount(userId: string) {
    // Cascade delete will handle related records
    await this.prisma.user.delete({
      where: { id: userId },
    });

    return { success: true, message: 'Account deleted' };
  }
}
