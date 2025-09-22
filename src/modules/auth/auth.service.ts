import { Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import * as bcrypt from 'bcrypt';
import * as crypto from 'crypto';
import {
  AuthResponseDto,
  RefreshResponseWithNewToken,
} from './dto/auth-response.dto';
import { User } from '@prisma/client';
import { parseTimeStringToMs } from '../../utils';
import { RedisService } from '../redis/redis.service';
import { TOKEN_TYPE } from '../../utils';
import { UserService } from '../user/user.service';

export interface JwtPayload {
  sub: string; // user id
  email: string;
  jti: string; // JWT ID for blacklisting
  iat: number; // issued at timestamp
  exp?: number; // expiration timestamp (added automatically by JWT library)
}

@Injectable()
export class AuthService {
  constructor(
    private readonly jwtService: JwtService,
    private readonly userService: UserService,
    private readonly redisService: RedisService,
    private readonly configService: ConfigService,
  ) {}

  async comparePasswords(
    password: string,
    hashedPassword: string,
  ): Promise<boolean> {
    return bcrypt.compare(password, hashedPassword);
  }

  async validateUser(email: string, password: string): Promise<User | null> {
    const user = await this.userService.findByEmail(email);

    if (!user) {
      return null;
    }

    const isValid = await this.comparePasswords(password, user.password);
    if (!isValid) {
      return null;
    }

    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    const { password: _, ...result } = user;
    return result as User;
  }

  async generateAccessToken(user: any): Promise<string> {
    const jti = crypto.randomUUID();
    const iat = Math.floor(Date.now() / 1000);
    const payload: JwtPayload = {
      sub: user.id,
      email: user.email,
      jti,
      iat,
    };
    return await this.jwtService.signAsync(payload, {
      secret: this.configService.get<string>('JWT_ACCESS_SECRET'),
      expiresIn: this.configService.get<string>('JWT_ACCESS_EXPIRES_IN', '15m'),
    });
  }

  async generateRefreshToken(user: any): Promise<string> {
    const jti = crypto.randomUUID();
    const iat = Math.floor(Date.now() / 1000);
    const payload: JwtPayload = {
      sub: user.id,
      email: user.email,
      jti,
      iat,
    };
    return await this.jwtService.signAsync(payload, {
      secret: this.configService.get<string>('JWT_REFRESH_SECRET'),
      expiresIn: this.configService.get<string>('JWT_REFRESH_EXPIRES_IN', '7d'),
    });
  }

  async login(user: any): Promise<AuthResponseDto> {
    const accessToken = await this.generateAccessToken(user);
    const expiresIn = this.getAccessTokenExpiryInSeconds();
    return { accessToken, expiresIn, tokenType: TOKEN_TYPE };
  }

  async refreshAccessToken(
    refreshToken: string,
  ): Promise<RefreshResponseWithNewToken> {
    try {
      const payload = this.jwtService.verify<JwtPayload>(refreshToken, {
        secret: this.configService.get<string>('JWT_REFRESH_SECRET'),
      });

      // Check if token is blacklisted
      const isBlacklisted = await this.isTokenBlacklisted(payload);
      if (isBlacklisted) {
        throw new UnauthorizedException('Refresh token has been revoked');
      }

      // Verify user still exists
      const user = await this.userService.findById(payload.sub);
      if (!user) {
        throw new UnauthorizedException('User not found');
      }

      // Calculate remaining lifetime of the old refresh token
      const remainingLifetime = this.calculateRemainingLifetime(payload);

      // Blacklist the old refresh token for its remaining lifetime only
      if (remainingLifetime > 0) {
        await this.redisService.blacklistToken(payload.jti, remainingLifetime);
      }

      // Generate new tokens (implementing token rotation)
      const accessToken = await this.generateAccessToken(user);
      const newRefreshToken = await this.generateRefreshToken(user);
      const expiresIn = this.getAccessTokenExpiryInSeconds();

      return {
        accessToken,
        expiresIn,
        tokenType: TOKEN_TYPE,
        newRefreshToken,
      };
    } catch (error) {
      if (error.name === 'TokenExpiredError') {
        throw new UnauthorizedException('Refresh token expired');
      }
      if (error.name === 'JsonWebTokenError') {
        throw new UnauthorizedException('Invalid refresh token format');
      }
      if (error instanceof UnauthorizedException) {
        throw error;
      }
      throw new UnauthorizedException('Invalid refresh token');
    }
  }

  getRefreshTokenExpiry(): number {
    const configuredExpiry = this.configService.get<string>(
      'JWT_REFRESH_EXPIRES_IN',
      '7d',
    );
    // Convert time string to milliseconds using utility function
    return parseTimeStringToMs(configuredExpiry);
  }

  getAccessTokenExpiryInSeconds(): number {
    const configuredExpiry = this.configService.get<string>(
      'JWT_ACCESS_EXPIRES_IN',
      '15m',
    );
    // Convert time string to milliseconds, then to seconds
    const expiryMs = parseTimeStringToMs(configuredExpiry);
    return Math.floor(expiryMs / 1000);
  }

  async logout(
    refreshToken?: string | null,
    accessToken?: string | null,
  ): Promise<{ message: string }> {
    try {
      if (refreshToken) {
        try {
          const refreshPayload = this.jwtService.verify(refreshToken, {
            secret: this.configService.get<string>('JWT_REFRESH_SECRET'),
          }) as JwtPayload;

          // Calculate remaining lifetime and blacklist only for that duration
          const remainingLifetime =
            this.calculateRemainingLifetime(refreshPayload);
          if (remainingLifetime > 0) {
            await this.redisService.blacklistToken(
              refreshPayload.jti,
              remainingLifetime,
            );
          }
        } catch (error) {}
      }

      if (accessToken) {
        try {
          const accessPayload = this.jwtService.verify(accessToken, {
            secret: this.configService.get<string>('JWT_ACCESS_SECRET'),
          }) as JwtPayload;

          // Calculate remaining lifetime and blacklist only for that duration
          const remainingLifetime =
            this.calculateRemainingLifetime(accessPayload);
          if (remainingLifetime > 0) {
            await this.redisService.blacklistToken(
              accessPayload.jti,
              remainingLifetime,
            );
          }
        } catch (error) {}
      }
      return { message: 'Logged out successfully' };
    } catch (error) {
      return { message: 'Logged out successfully' };
    }
  }

  /**
   * Logout from all devices - invalidates ALL user tokens across all sessions
   * @param userId - The user ID to logout from all devices
   * @returns Success message
   */
  async logoutFromAllDevices(userId: string): Promise<{ message: string }> {
    try {
      const maxTokenLifetime = Math.max(
        this.getAccessTokenExpiryInSeconds(),
        this.getRefreshTokenExpiry() / 1000,
      );

      // Blacklist all user tokens with timestamp-based invalidation
      await this.redisService.blacklistAllUserTokens(userId, maxTokenLifetime);
      return { message: 'Logged out from all devices successfully' };
    } catch (error) {
      // Even if there's an error, return success for security
      return { message: 'Logged out from all devices successfully' };
    }
  }

  async isTokenBlacklisted(payload: JwtPayload): Promise<boolean> {
    // Check if specific token is blacklisted
    const isTokenBlacklisted = await this.redisService.isTokenBlacklisted(
      payload.jti,
    );
    if (isTokenBlacklisted) {
      return true;
    }
    // Check if all user tokens are blacklisted (user logged out from all devices)
    return await this.redisService.isUserTokenBlacklisted(
      payload.sub,
      payload.iat,
    );
  }

  /**
   * Calculate the remaining lifetime of a JWT token in seconds
   * @param payload The decoded JWT payload
   * @returns Remaining lifetime in seconds, or 0 if token is expired
   */
  private calculateRemainingLifetime(payload: JwtPayload): number {
    const currentTime = Math.floor(Date.now() / 1000);
    const expiresAt = payload.exp;

    if (!expiresAt) {
      // If no exp claim, calculate from iat + token lifetime
      // This is a fallback, but JWT should always have exp claim
      const tokenLifetime =
        'tokenVersion' in payload
          ? this.getRefreshTokenExpiry() / 1000 // Refresh token
          : this.getAccessTokenExpiryInSeconds(); // Access token
      return Math.max(0, payload.iat + tokenLifetime - currentTime);
    }

    return Math.max(0, expiresAt - currentTime);
  }
}
