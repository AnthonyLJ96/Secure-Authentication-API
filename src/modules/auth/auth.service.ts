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
import { parseTimeStringToMs, parseTimeStringToSeconds } from '../../utils';
import { RedisService } from '../redis/redis.service';
import { TOKEN_TYPE } from '../../utils';
import { UserService } from '../user/user.service';
import { TokenBlacklistService } from './token-blacklist/token-blacklist.service';
import { JwtPayload } from './interfaces/jwt-payload';

@Injectable()
export class AuthService {
  constructor(
    private readonly jwtService: JwtService,
    private readonly userService: UserService,
    private readonly redisService: RedisService,
    private readonly configService: ConfigService,
    private readonly tokenBlacklistService: TokenBlacklistService,
  ) {}

  async comparePasswords(
    password: string,
    hashedPassword: string,
  ): Promise<boolean> {
    return bcrypt.compare(password, hashedPassword);
  }

  async validateUser(
    email: string,
    password: string,
  ): Promise<Omit<User, 'password'> | null> {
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
    return { ...result } as Omit<User, 'password'>;
  }

  async generateAccessToken(userId: string, email: string): Promise<string> {
    const jti = crypto.randomUUID();
    const iat = Math.floor(Date.now() / 1000);
    const payload: JwtPayload = {
      sub: userId,
      email: email,
      jti,
      iat,
    };
    return await this.jwtService.signAsync(payload, {
      secret: this.configService.get<string>('JWT_ACCESS_SECRET'),
      expiresIn: parseTimeStringToSeconds(
        this.configService.get<string>('JWT_ACCESS_EXPIRES_IN', '15m'),
      ),
    });
  }

  async generateRefreshToken(userId: string, email: string): Promise<string> {
    const jti = crypto.randomUUID();
    const iat = Math.floor(Date.now() / 1000);
    const payload: JwtPayload = {
      sub: userId,
      email: email,
      jti,
      iat,
    };
    return await this.jwtService.signAsync(payload, {
      secret: this.configService.get<string>('JWT_REFRESH_SECRET'),
      expiresIn: parseTimeStringToSeconds(
        this.configService.get<string>('JWT_REFRESH_EXPIRES_IN', '7d'),
      ),
    });
  }

  async login(userId: string, email: string): Promise<AuthResponseDto> {
    const accessToken = await this.generateAccessToken(userId, email);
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
        await this.tokenBlacklistService.blacklistToken(
          payload.jti,
          remainingLifetime,
        );
      }

      // Generate new tokens (implementing token rotation)
      const accessToken = await this.generateAccessToken(user.id, user.email);
      const newRefreshToken = await this.generateRefreshToken(
        user.id,
        user.email,
      );
      const expiresIn = this.getAccessTokenExpiryInSeconds();

      return {
        accessToken,
        expiresIn,
        tokenType: TOKEN_TYPE,
        newRefreshToken,
      };
    } catch (error) {
      if (error instanceof Error) {
        if (error.name === 'TokenExpiredError') {
          throw new UnauthorizedException('Refresh token expired');
        }
        if (error.name === 'JsonWebTokenError') {
          throw new UnauthorizedException('Invalid refresh token format');
        }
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
          const refreshPayload: JwtPayload =
            await this.jwtService.verifyAsync<JwtPayload>(refreshToken, {
              secret: this.configService.get<string>('JWT_REFRESH_SECRET'),
            });

          // Calculate remaining lifetime and blacklist only for that duration
          const remainingLifetime =
            this.calculateRemainingLifetime(refreshPayload);
          if (remainingLifetime > 0) {
            await this.tokenBlacklistService.blacklistToken(
              refreshPayload.jti,
              remainingLifetime,
            );
          }
        } catch {
          //
        }
      }

      if (accessToken) {
        try {
          const accessPayload: JwtPayload = await this.jwtService.verifyAsync(
            accessToken,
            {
              secret: this.configService.get<string>('JWT_ACCESS_SECRET'),
            },
          );

          // Calculate remaining lifetime and blacklist only for that duration
          const remainingLifetime =
            this.calculateRemainingLifetime(accessPayload);
          if (remainingLifetime > 0) {
            await this.tokenBlacklistService.blacklistToken(
              accessPayload.jti,
              remainingLifetime,
            );
          }
        } catch {
          //
        }
      }
      return { message: 'Logged out successfully' };
    } catch {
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
      await this.tokenBlacklistService.blacklistAllUserTokens(
        userId,
        maxTokenLifetime,
      );
      return { message: 'Logged out from all devices successfully' };
    } catch {
      // Even if there's an error, return success for security
      return { message: 'Logged out from all devices successfully' };
    }
  }

  async isTokenBlacklisted(payload: JwtPayload): Promise<boolean> {
    // Check if specific token is blacklisted
    const isTokenBlacklisted =
      await this.tokenBlacklistService.isTokenBlacklisted(payload.jti);
    if (isTokenBlacklisted) {
      return true;
    }
    // Check if all user tokens are blacklisted (user logged out from all devices)
    return await this.tokenBlacklistService.isUserTokenBlacklisted(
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
