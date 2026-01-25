import {
  Controller,
  Post,
  UseGuards,
  Request,
  Response,
  UnauthorizedException,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import express from 'express';
import { AuthService } from './auth.service';
import { AuthResponseDto, RefreshResponseDto } from './dto/auth-response.dto';
import { LocalAuthGuard } from './guards/local-auth.guard';
import { JwtAuthGuard } from './guards/jwt-auth.guard';
import { REFRESH_TOKEN_PATH } from '../../utils';
import { ConfigService } from '@nestjs/config';
import { User } from '@prisma/client';
import { ValidatedUser } from './interfaces/validate-user';

@Controller('auth')
export class AuthController {
  private readonly isProduction: boolean;

  constructor(
    private readonly authService: AuthService,
    private readonly configService: ConfigService,
  ) {
    this.isProduction =
      this.configService.get('NODE_ENV', 'development') === 'production';
  }

  @UseGuards(LocalAuthGuard)
  @Post('login')
  @HttpCode(HttpStatus.OK)
  async login(
    @Request() req,
    @Response({ passthrough: true }) res: express.Response,
  ): Promise<AuthResponseDto> {
    const user: Omit<User, 'password'> = req.user;

    const authResponse = await this.authService.login(user.id, user.email);
    const refreshToken = await this.authService.generateRefreshToken(
      user.id,
      user.email,
    );

    const refreshTokenExpiry = this.authService.getRefreshTokenExpiry();
    res.cookie('refreshToken', refreshToken, {
      httpOnly: true,
      secure: this.isProduction,
      sameSite: 'strict',
      maxAge: refreshTokenExpiry,
      path: REFRESH_TOKEN_PATH,
    });
    return authResponse;
  }

  @Post('refresh')
  @HttpCode(HttpStatus.OK)
  async refresh(
    @Request() req: express.Request,
    @Response({ passthrough: true }) res: express.Response,
  ): Promise<RefreshResponseDto> {
    const refreshToken = req.cookies?.refreshToken as string;
    if (!refreshToken) {
      throw new UnauthorizedException('Refresh token not found');
    }

    const result = await this.authService.refreshAccessToken(refreshToken);

    const refreshTokenExpiry = this.authService.getRefreshTokenExpiry();
    res.cookie('refreshToken', result.newRefreshToken, {
      httpOnly: true,
      secure: this.isProduction,
      sameSite: 'strict',
      maxAge: refreshTokenExpiry,
      path: REFRESH_TOKEN_PATH,
    });
    return {
      accessToken: result.accessToken,
      expiresIn: result.expiresIn,
      tokenType: result.tokenType,
    };
  }

  @Post('logout')
  @HttpCode(HttpStatus.OK)
  async logout(
    @Request() req: express.Request,
    @Response({ passthrough: true }) res: express.Response,
  ): Promise<{ message: string }> {
    const refreshToken = req.cookies?.refreshToken as string;
    const authHeader = req.headers.authorization as string;
    const accessToken = authHeader?.startsWith('Bearer ')
      ? authHeader.substring(7)
      : null;
    // Clear the refresh token cookie first
    res.clearCookie('refreshToken', {
      httpOnly: true,
      secure: this.isProduction,
      sameSite: 'strict',
      path: '/api/auth/refresh',
    });
    return this.authService.logout(refreshToken, accessToken);
  }

  @UseGuards(JwtAuthGuard)
  @Post('logout-all-devices')
  @HttpCode(HttpStatus.OK)
  async logoutFromAllDevices(
    @Request() req: express.Request,
    @Response({ passthrough: true }) res: express.Response,
  ): Promise<{ message: string }> {
    const userId = (req.user as ValidatedUser)?.id;
    if (!userId) {
      throw new UnauthorizedException('User not authenticated');
    }

    res.clearCookie('refreshToken', {
      httpOnly: true,
      secure: this.isProduction,
      sameSite: 'strict',
      path: REFRESH_TOKEN_PATH,
    });

    // Invalidate ALL user tokens across all devices
    return this.authService.logoutFromAllDevices(userId);
  }
}
