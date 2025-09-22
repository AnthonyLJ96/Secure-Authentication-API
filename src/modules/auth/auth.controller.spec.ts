import { Test, TestingModule } from '@nestjs/testing';
import { UnauthorizedException } from '@nestjs/common';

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
    user: mockUser,
  };

  const mockRefreshResponse = {
    accessToken: 'newAccessToken',
  };

  const mockRequest = {
    user: mockUser,
    cookies: { refreshToken: 'validRefreshToken' },
  };

  const mockResponse = {
    cookie: jest.fn(),
    clearCookie: jest.fn(),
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
    const loginDto = {
      email: 'test@example.com',
      password: 'testPassword',
    };

    it('should login successfully and set refresh token cookie', async () => {
      const refreshToken = 'refreshToken';

      (authService.login as jest.Mock).mockResolvedValue(mockAuthResponse);
      (authService.generateRefreshToken as jest.Mock).mockResolvedValue(
        refreshToken,
      );

      const result = await controller.login(
        loginDto,
        mockRequest,
        mockResponse as any,
      );

      expect(authService.login).toHaveBeenCalledWith(mockUser);
      expect(authService.generateRefreshToken).toHaveBeenCalledWith(mockUser);

      expect(mockResponse.cookie).toHaveBeenCalledWith(
        'refreshToken',
        refreshToken,
        {
          httpOnly: true,
          secure: process.env.NODE_ENV === 'production',
          sameSite: 'strict',
          maxAge: expect.any(Number),
          path: '/api/auth/refresh',
        },
      );

      expect(result).toEqual(mockAuthResponse);
    });

    it('should set secure cookie in production environment', async () => {
      const originalEnv = process.env.NODE_ENV;
      process.env.NODE_ENV = 'production';

      const refreshToken = 'refreshToken';

      (authService.login as jest.Mock).mockResolvedValue(mockAuthResponse);
      (authService.generateRefreshToken as jest.Mock).mockResolvedValue(
        refreshToken,
      );

      await controller.login(loginDto, mockRequest, mockResponse as any);

      expect(mockResponse.cookie).toHaveBeenCalledWith(
        'refreshToken',
        refreshToken,
        {
          httpOnly: true,
          secure: true,
          sameSite: 'strict',
          maxAge: expect.any(Number),
          path: '/api/auth/refresh',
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

      const result = await controller.refresh(mockRequest as any);

      expect(authService.refreshAccessToken).toHaveBeenCalledWith(
        'validRefreshToken',
      );
      expect(result).toEqual(mockRefreshResponse);
    });

    it('should throw UnauthorizedException if refresh token is missing', async () => {
      const requestWithoutCookie = { cookies: {} };

      await expect(
        controller.refresh(requestWithoutCookie as any),
      ).rejects.toThrow(UnauthorizedException);
      await expect(
        controller.refresh(requestWithoutCookie as any),
      ).rejects.toThrow('Refresh token not found');
    });

    it('should throw UnauthorizedException if cookies are undefined', async () => {
      const requestWithoutCookies = {};

      await expect(
        controller.refresh(requestWithoutCookies as any),
      ).rejects.toThrow(UnauthorizedException);
    });

    it('should handle authService errors', async () => {
      (authService.refreshAccessToken as jest.Mock).mockRejectedValue(
        new UnauthorizedException('Invalid refresh token'),
      );

      await expect(controller.refresh(mockRequest as any)).rejects.toThrow(
        UnauthorizedException,
      );
    });
  });

  describe('logout', () => {
    it('should logout successfully and clear refresh token cookie', async () => {
      const result = await controller.logout(mockResponse as any);

      expect(mockResponse.clearCookie).toHaveBeenCalledWith('refreshToken', {
        httpOnly: true,
        secure: process.env.NODE_ENV === 'production',
        sameSite: 'strict',
        path: '/api/auth/refresh',
      });

      expect(result).toEqual({ message: 'Logged out successfully' });
    });

    it('should clear secure cookie in production environment', async () => {
      const originalEnv = process.env.NODE_ENV;
      process.env.NODE_ENV = 'production';

      await controller.logout(mockResponse as any);

      expect(mockResponse.clearCookie).toHaveBeenCalledWith('refreshToken', {
        httpOnly: true,
        secure: true,
        sameSite: 'strict',
        path: '/api/auth/refresh',
      });

      process.env.NODE_ENV = originalEnv;
    });
  });

  describe('getRefreshTokenExpiry', () => {
    it('should return default expiry time in milliseconds', () => {
      const expectedExpiry = 7 * 24 * 60 * 60 * 1000; // 7 days
      const result = (controller as any).getRefreshTokenExpiry();

      expect(result).toBe(expectedExpiry);
    });
  });
});
