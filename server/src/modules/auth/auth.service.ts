import { Injectable, UnauthorizedException, ConflictException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import * as bcrypt from 'bcryptjs';
import { v4 as uuidv4 } from 'uuid';
import { PrismaService } from '../../prisma/prisma.service';
import { SignUpDto, SignInDto, RefreshTokenDto } from './dto/auth.dto';

@Injectable()
export class AuthService {
  constructor(
    private prisma: PrismaService,
    private jwtService: JwtService,
    private configService: ConfigService,
  ) {}

  async signUp(dto: SignUpDto) {
    // Check if user exists
    const existingUser = await this.prisma.user.findUnique({
      where: { email: dto.email.toLowerCase() },
    });

    if (existingUser) {
      throw new ConflictException('Email already registered');
    }

    // Hash password
    const passwordHash = await bcrypt.hash(dto.password, 10);

    // Create user
    const user = await this.prisma.user.create({
      data: {
        email: dto.email.toLowerCase(),
        passwordHash,
        fullName: dto.fullName,
        phone: dto.phone,
      },
    });

    // Create default consents
    await this.prisma.consent.createMany({
      data: [
        { userId: user.id, type: 'location', granted: false },
        { userId: user.id, type: 'ai_usage', granted: true },
        { userId: user.id, type: 'analytics', granted: true },
        { userId: user.id, type: 'notifications', granted: true },
      ],
    });

    // Generate tokens
    const tokens = await this.generateTokens(user.id, dto.deviceId);

    return {
      user: this.sanitizeUser(user),
      ...tokens,
    };
  }

  async signIn(dto: SignInDto) {
    const user = await this.prisma.user.findUnique({
      where: { email: dto.email.toLowerCase() },
    });

    if (!user || !user.isActive) {
      throw new UnauthorizedException('Invalid credentials');
    }

    const isPasswordValid = await bcrypt.compare(dto.password, user.passwordHash);
    if (!isPasswordValid) {
      throw new UnauthorizedException('Invalid credentials');
    }

    // Update or create device
    if (dto.deviceId) {
      await this.prisma.device.upsert({
        where: {
          userId_deviceId: {
            userId: user.id,
            deviceId: dto.deviceId,
          },
        },
        create: {
          userId: user.id,
          deviceId: dto.deviceId,
          deviceName: dto.deviceName,
          platform: dto.platform || 'web',
        },
        update: {
          lastActiveAt: new Date(),
          deviceName: dto.deviceName,
          platform: dto.platform,
        },
      });
    }

    // Generate tokens
    const tokens = await this.generateTokens(user.id, dto.deviceId);

    return {
      user: this.sanitizeUser(user),
      ...tokens,
    };
  }

  async refreshToken(dto: RefreshTokenDto) {
    const storedToken = await this.prisma.refreshToken.findUnique({
      where: { token: dto.refreshToken },
      include: { user: true },
    });

    if (!storedToken || storedToken.expiresAt < new Date()) {
      throw new UnauthorizedException('Invalid refresh token');
    }

    // Delete old refresh token
    await this.prisma.refreshToken.delete({
      where: { id: storedToken.id },
    });

    // Generate new tokens
    const tokens = await this.generateTokens(storedToken.userId, storedToken.deviceId || undefined);

    return {
      user: this.sanitizeUser(storedToken.user),
      ...tokens,
    };
  }

  async signOut(userId: string, refreshToken?: string) {
    if (refreshToken) {
      await this.prisma.refreshToken.deleteMany({
        where: { userId, token: refreshToken },
      });
    } else {
      // Sign out from all devices
      await this.prisma.refreshToken.deleteMany({
        where: { userId },
      });
    }
    return { success: true };
  }

  async getProfile(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      include: {
        consents: true,
        devices: {
          where: { isActive: true },
          orderBy: { lastActiveAt: 'desc' },
        },
      },
    });

    if (!user) {
      throw new UnauthorizedException('User not found');
    }

    return this.sanitizeUser(user);
  }

  async updateProfile(userId: string, data: { fullName?: string; phone?: string; timezone?: string }) {
    const user = await this.prisma.user.update({
      where: { id: userId },
      data,
    });
    return this.sanitizeUser(user);
  }

  async changePassword(userId: string, oldPassword: string, newPassword: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
    });

    if (!user) {
      throw new UnauthorizedException('User not found');
    }

    const isPasswordValid = await bcrypt.compare(oldPassword, user.passwordHash);
    if (!isPasswordValid) {
      throw new UnauthorizedException('Current password is incorrect');
    }

    const passwordHash = await bcrypt.hash(newPassword, 10);
    await this.prisma.user.update({
      where: { id: userId },
      data: { passwordHash },
    });

    // Invalidate all refresh tokens
    await this.prisma.refreshToken.deleteMany({
      where: { userId },
    });

    return { success: true };
  }

  async updateConsent(userId: string, type: string, granted: boolean, ipAddress?: string, userAgent?: string) {
    return this.prisma.consent.upsert({
      where: {
        userId_type: { userId, type },
      },
      create: {
        userId,
        type,
        granted,
        grantedAt: granted ? new Date() : null,
        ipAddress,
        userAgent,
      },
      update: {
        granted,
        grantedAt: granted ? new Date() : undefined,
        revokedAt: !granted ? new Date() : undefined,
        ipAddress,
        userAgent,
      },
    });
  }

  private async generateTokens(userId: string, deviceId?: string) {
    const accessToken = this.jwtService.sign({ sub: userId });
    
    const refreshToken = uuidv4();
    const refreshExpiration = this.configService.get('JWT_REFRESH_EXPIRATION') || '7d';
    const expiresAt = new Date();
    expiresAt.setDate(expiresAt.getDate() + parseInt(refreshExpiration));

    await this.prisma.refreshToken.create({
      data: {
        userId,
        token: refreshToken,
        deviceId,
        expiresAt,
      },
    });

    return { accessToken, refreshToken };
  }

  private sanitizeUser(user: any) {
    const { passwordHash, ...sanitized } = user;
    return sanitized;
  }
}
