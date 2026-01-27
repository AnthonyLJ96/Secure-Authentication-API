import { Test, TestingModule } from '@nestjs/testing';
import { UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';

describe('AuthController', () => {
  let controller: AuthController;
  let authService: AuthService;

  const mockUser = {
    id: '1',
    email: 'test@example.com',
    name: 'Test User',
    role: 'CUSTOMER',
    isVerified: true,
  };

  const mockAuthResponse = {
    accessToken: 'accessToken',
    expiresIn: 900,
    tokenType: 'Bearer',
  };

  const mockRefreshResponse = {
    accessToken: 'newAccessToken',
    expiresIn: 900,
    tokenType: 'Bearer',
    newRefreshToken: 'newRefreshToken',
  };

  const mockRequest = {
    user: mockUser,
    cookies: { refreshToken: 'validRefreshToken' },
    headers: { authorization: 'Bearer token' },
  };

  const mockResponse = {
    cookie: jest.fn().mockReturnThis(),
    clearCookie: jest.fn().mockReturnThis(),
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [AuthController],
      providers: [
        {
          provide: AuthService,
          useValue: {
            login: jest.fn(),
            generateRefreshToken: jest.fn(),
            refreshAccessToken: jest.fn(),
            getRefreshTokenExpiry: jest
              .fn()
              .mockReturnValue(7 * 24 * 60 * 60 * 1000),
            logout: jest.fn(),
          },
        },
        {
          provide: ConfigService,
          useValue: {
            get: jest.fn((key: string, defaultValue?: any) => {
              if (key === 'NODE_ENV') return process.env.NODE_ENV;
              return defaultValue;
            }),
          },
        },
      ],
    }).compile();

    controller = module.get<AuthController>(AuthController);
    authService = module.get<AuthService>(AuthService);
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  describe('login', () => {
    it('should login successfully and set refresh token cookie', async () => {
      const refreshToken = 'refreshToken';

      (authService.login as jest.Mock).mockResolvedValue(mockAuthResponse);
      (authService.generateRefreshToken as jest.Mock).mockResolvedValue(
        refreshToken,
      );

      const result = await controller.login(
        mockRequest as any,
        mockResponse as any,
      );

      // eslint-disable-next-line @typescript-eslint/unbound-method
      expect(authService.login).toHaveBeenCalledWith(
        mockUser.id,
        mockUser.email,
      );

      // eslint-disable-next-line @typescript-eslint/unbound-method
      expect(authService.generateRefreshToken).toHaveBeenCalledWith(
        mockUser.id,
        mockUser.email,
      );

      expect(mockResponse.cookie).toHaveBeenCalledWith(
        'refreshToken',
        refreshToken,
        {
          httpOnly: true,
          secure: process.env.NODE_ENV === 'production',
          sameSite: 'strict',
          maxAge: expect.any(Number),
          path: '/auth/refresh',
        },
      );

      expect(result).toEqual(mockAuthResponse);
    });

    it('should set secure cookie in production environment', async () => {
      const originalEnv = process.env.NODE_ENV;
      process.env.NODE_ENV = 'production';

      // Create a new controller instance with production config
      const prodConfigService = {
        get: jest.fn((key: string, defaultValue?: any) => {
          if (key === 'NODE_ENV') return 'production';
          return defaultValue;
        }),
      };

      const prodController = new AuthController(
        authService as any,
        prodConfigService as any,
      );

      const refreshToken = 'refreshToken';

      (authService.login as jest.Mock).mockResolvedValue(mockAuthResponse);
      (authService.generateRefreshToken as jest.Mock).mockResolvedValue(
        refreshToken,
      );

      await prodController.login(mockRequest as any, mockResponse as any);

      expect(mockResponse.cookie).toHaveBeenCalledWith(
        'refreshToken',
        refreshToken,
        {
          httpOnly: true,
          secure: true,
          sameSite: 'strict',
          maxAge: expect.any(Number),
          path: '/auth/refresh',
        },
      );

      process.env.NODE_ENV = originalEnv;
    });
  });

  describe('refresh', () => {
    it('should refresh token successfully', async () => {
      (authService.refreshAccessToken as jest.Mock).mockResolvedValue(
        mockRefreshResponse,
      );

      const result = await controller.refresh(
        mockRequest as any,
        mockResponse as any,
      );

      // eslint-disable-next-line @typescript-eslint/unbound-method
      expect(authService.refreshAccessToken).toHaveBeenCalledWith(
        'validRefreshToken',
      );
      expect(result).toEqual({
        accessToken: mockRefreshResponse.accessToken,
        expiresIn: mockRefreshResponse.expiresIn,
        tokenType: mockRefreshResponse.tokenType,
      });
    });

    it('should throw UnauthorizedException if refresh token is missing', async () => {
      const requestWithoutCookie = { cookies: {} };

      await expect(
        controller.refresh(requestWithoutCookie as any, mockResponse as any),
      ).rejects.toThrow(UnauthorizedException);
      await expect(
        controller.refresh(requestWithoutCookie as any, mockResponse as any),
      ).rejects.toThrow('Refresh token not found');
    });

    it('should throw UnauthorizedException if cookies are undefined', async () => {
      const requestWithoutCookies = {};

      await expect(
        controller.refresh(requestWithoutCookies as any, mockResponse as any),
      ).rejects.toThrow(UnauthorizedException);
    });

    it('should handle authService errors', async () => {
      (authService.refreshAccessToken as jest.Mock).mockRejectedValue(
        new UnauthorizedException('Invalid refresh token'),
      );

      await expect(
        controller.refresh(mockRequest as any, mockResponse as any),
      ).rejects.toThrow(UnauthorizedException);
    });
  });

  describe('logout', () => {
    it('should logout successfully and clear refresh token cookie', async () => {
      (authService.logout as jest.Mock).mockResolvedValue({
        message: 'Logged out successfully',
      });

      const result = await controller.logout(
        mockRequest as any,
        mockResponse as any,
      );

      expect(mockResponse.clearCookie).toHaveBeenCalledWith('refreshToken', {
        httpOnly: true,
        secure: process.env.NODE_ENV === 'production',
        sameSite: 'strict',
        path: '/auth/refresh',
      });

      expect(result).toEqual({ message: 'Logged out successfully' });
    });

    it('should clear secure cookie in production environment', async () => {
      const originalEnv = process.env.NODE_ENV;
      process.env.NODE_ENV = 'production';

      // Create a new controller instance with production config
      const prodConfigService = {
        get: jest.fn((key: string, defaultValue?: any) => {
          if (key === 'NODE_ENV') return 'production';
          return defaultValue;
        }),
      };

      const prodController = new AuthController(
        authService as any,
        prodConfigService as any,
      );

      (authService.logout as jest.Mock).mockResolvedValue({
        message: 'Logged out successfully',
      });

      await prodController.logout(mockRequest as any, mockResponse as any);

      expect(mockResponse.clearCookie).toHaveBeenCalledWith('refreshToken', {
        httpOnly: true,
        secure: true,
        sameSite: 'strict',
        path: '/auth/refresh',
      });

      process.env.NODE_ENV = originalEnv;
    });
  });
});
