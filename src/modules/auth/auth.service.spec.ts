import { Test, TestingModule } from '@nestjs/testing';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import { UnauthorizedException } from '@nestjs/common';
import * as bcrypt from 'bcrypt';

import { AuthService } from './auth.service';
import { RedisService } from '../redis/redis.service';
import { UserService } from '../user/user.service';
import { TokenBlacklistService } from './token-blacklist/token-blacklist.service';

// Mock bcrypt
jest.mock('bcrypt');
const mockBcrypt = bcrypt as jest.Mocked<typeof bcrypt>;

describe('AuthService', () => {
  let service: AuthService;
  let userService: UserService;
  let jwtService: JwtService;
  let configService: ConfigService;
  let tokenBlacklistService: TokenBlacklistService;

  const mockUser = {
    id: '1',
    email: 'test@example.com',
    password: 'hashedPassword',
    name: 'Test User',
    role: 'CUSTOMER',
    isVerified: true,
    createdAt: new Date(),
    updatedAt: new Date(),
  };

  const mockUserWithoutPassword = {
    id: '1',
    email: 'test@example.com',
    name: 'Test User',
    role: 'CUSTOMER',
    isVerified: true,
    createdAt: new Date(),
    updatedAt: new Date(),
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AuthService,
        {
          provide: UserService,
          useValue: {
            findByEmail: jest.fn(),
            findById: jest.fn(),
          },
        },
        {
          provide: JwtService,
          useValue: {
            sign: jest.fn(),
            signAsync: jest.fn(),
            verify: jest.fn(),
          },
        },
        {
          provide: ConfigService,
          useValue: {
            get: jest.fn(),
          },
        },
        {
          provide: RedisService,
          useValue: {
            getClient: jest.fn(),
          },
        },
        {
          provide: TokenBlacklistService,
          useValue: {
            blacklistToken: jest.fn(),
            blacklistAllUserTokens: jest.fn(),
            isTokenBlacklisted: jest.fn(),
            isUserTokenBlacklisted: jest.fn(),
          },
        },
      ],
    }).compile();

    service = module.get<AuthService>(AuthService);
    userService = module.get<UserService>(UserService);
    jwtService = module.get<JwtService>(JwtService);
    configService = module.get<ConfigService>(ConfigService);
    tokenBlacklistService = module.get<TokenBlacklistService>(
      TokenBlacklistService,
    );
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  describe('comparePasswords', () => {
    it('should return true for matching passwords', async () => {
      const password = 'testPassword';
      const hashedPassword = 'hashedPassword';

      mockBcrypt.compare.mockResolvedValue(true as never);

      const result = await service.comparePasswords(password, hashedPassword);

      expect(mockBcrypt.compare).toHaveBeenCalledWith(password, hashedPassword);
      expect(result).toBe(true);
    });

    it('should return false for non-matching passwords', async () => {
      const password = 'testPassword';
      const hashedPassword = 'hashedPassword';

      mockBcrypt.compare.mockResolvedValue(false as never);

      const result = await service.comparePasswords(password, hashedPassword);

      expect(result).toBe(false);
    });
  });

  describe('validateUser', () => {
    it('should return user without password for valid credentials', async () => {
      const email = 'test@example.com';
      const password = 'testPassword';

      (userService.findByEmail as jest.Mock).mockResolvedValue(mockUser);
      mockBcrypt.compare.mockResolvedValue(true as never);

      const result = await service.validateUser(email, password);

      // eslint-disable-next-line @typescript-eslint/unbound-method
      expect(userService.findByEmail).toHaveBeenCalledWith(email);
      expect(mockBcrypt.compare).toHaveBeenCalledWith(
        password,
        mockUser.password,
      );
      expect(result).toEqual(mockUserWithoutPassword);
    });

    it('should return null for non-existent user', async () => {
      const email = 'nonexistent@example.com';
      const password = 'testPassword';

      (userService.findByEmail as jest.Mock).mockResolvedValue(null);

      const result = await service.validateUser(email, password);

      expect(result).toBeNull();
    });

    it('should return null for invalid password', async () => {
      const email = 'test@example.com';
      const password = 'wrongPassword';

      (userService.findByEmail as jest.Mock).mockResolvedValue(mockUser);
      mockBcrypt.compare.mockResolvedValue(false as never);

      const result = await service.validateUser(email, password);

      expect(result).toBeNull();
    });
  });

  describe('generateAccessToken', () => {
    it('should generate access token with correct payload', async () => {
      const token = 'accessToken';
      const user = mockUserWithoutPassword;

      (configService.get as jest.Mock)
        .mockReturnValueOnce('accessSecret')
        .mockReturnValueOnce('15m');
      (jwtService.signAsync as jest.Mock).mockResolvedValue(token);

      const result = await service.generateAccessToken(user.id, user.email);

      // eslint-disable-next-line @typescript-eslint/unbound-method
      expect(jwtService.signAsync).toHaveBeenCalledWith(
        expect.objectContaining({
          sub: user.id,
          email: user.email,
          jti: expect.any(String),
          iat: expect.any(Number),
        }),
        {
          secret: 'accessSecret',
          expiresIn: 900,
        },
      );
      expect(result).toBe(token);
    });
  });

  describe('generateRefreshToken', () => {
    it('should generate refresh token with correct payload', async () => {
      const token = 'refreshToken';
      const user = mockUserWithoutPassword;

      (configService.get as jest.Mock)
        .mockReturnValueOnce('refreshSecret')
        .mockReturnValueOnce('7d');
      (jwtService.signAsync as jest.Mock).mockResolvedValue(token);

      const result = await service.generateRefreshToken(user.id, user.email);

      // eslint-disable-next-line @typescript-eslint/unbound-method
      expect(jwtService.signAsync).toHaveBeenCalledWith(
        expect.objectContaining({
          sub: user.id,
          email: user.email,
          jti: expect.any(String),
          iat: expect.any(Number),
        }),
        {
          secret: 'refreshSecret',
          expiresIn: 604800,
        },
      );
      expect(result).toBe(token);
    });
  });

  describe('login', () => {
    it('should return auth response with access token and expiresIn', async () => {
      const user = mockUserWithoutPassword;
      const accessToken = 'accessToken';

      (configService.get as jest.Mock)
        .mockReturnValueOnce('accessSecret')
        .mockReturnValueOnce('15m')
        .mockReturnValueOnce('15m'); // For expiresIn calculation
      (jwtService.signAsync as jest.Mock).mockResolvedValue(accessToken);

      const result = await service.login(user.id, user.email);

      expect(result).toEqual({
        accessToken,
        expiresIn: 15 * 60, // 15 minutes in seconds
        tokenType: 'Bearer',
      });
    });
  });

  describe('getRefreshTokenExpiry', () => {
    it('should use ConfigService to get refresh token expiry', () => {
      (configService.get as jest.Mock).mockReturnValue('24h');

      const result = service.getRefreshTokenExpiry();

      // eslint-disable-next-line @typescript-eslint/unbound-method
      expect(configService.get).toHaveBeenCalledWith(
        'JWT_REFRESH_EXPIRES_IN',
        '7d',
      );
      expect(result).toBe(24 * 60 * 60 * 1000); // 24 hours in ms
    });

    it('should use default value when config is not provided', () => {
      (configService.get as jest.Mock).mockReturnValue('7d');

      const result = service.getRefreshTokenExpiry();

      expect(result).toBe(7 * 24 * 60 * 60 * 1000); // 7 days in ms
    });
  });

  describe('getAccessTokenExpiryInSeconds', () => {
    it('should return access token expiry in seconds', () => {
      (configService.get as jest.Mock).mockReturnValue('15m');

      const result = service.getAccessTokenExpiryInSeconds();

      // eslint-disable-next-line @typescript-eslint/unbound-method
      expect(configService.get).toHaveBeenCalledWith(
        'JWT_ACCESS_EXPIRES_IN',
        '15m',
      );
      expect(result).toBe(15 * 60); // 15 minutes in seconds
    });

    it('should handle different time units', () => {
      const testCases = [
        { input: '30s', expected: 30 },
        { input: '5m', expected: 5 * 60 },
        { input: '2h', expected: 2 * 60 * 60 },
        { input: '1d', expected: 1 * 24 * 60 * 60 },
      ];

      testCases.forEach(({ input, expected }) => {
        (configService.get as jest.Mock).mockReturnValue(input);
        expect(service.getAccessTokenExpiryInSeconds()).toBe(expected);
      });
    });

    it('should use default (15m) when config is not provided', () => {
      (configService.get as jest.Mock).mockReturnValue('15m');

      const result = service.getAccessTokenExpiryInSeconds();

      expect(result).toBe(15 * 60); // 15 minutes in seconds
    });
  });

  describe('refreshAccessToken', () => {
    it('should return new access token for valid refresh token', async () => {
      const refreshToken = 'validRefreshToken';
      const payload = {
        sub: '1',
        email: 'test@example.com',
        jti: 'token-id-123',
        iat: Math.floor(Date.now() / 1000),
      };
      const accessToken = 'newAccessToken';

      (configService.get as jest.Mock)
        .mockReturnValueOnce('refreshSecret') // JWT_REFRESH_SECRET for verify
        .mockReturnValueOnce('accessSecret') // JWT_ACCESS_SECRET for generateAccessToken
        .mockReturnValueOnce('15m') // JWT_ACCESS_EXPIRES_IN for generateAccessToken
        .mockReturnValueOnce('refreshSecret') // JWT_REFRESH_SECRET for generateRefreshToken
        .mockReturnValueOnce('7d') // JWT_REFRESH_EXPIRES_IN for generateRefreshToken
        .mockReturnValueOnce('15m'); // JWT_ACCESS_EXPIRES_IN for expiresIn calculation
      (jwtService.verify as jest.Mock).mockReturnValue(payload);

      // Mock the isTokenBlacklisted method on the service
      jest.spyOn(service as any, 'isTokenBlacklisted').mockResolvedValue(false);
      jest
        .spyOn(service as any, 'calculateRemainingLifetime')
        .mockReturnValue(3600);

      (tokenBlacklistService.isTokenBlacklisted as jest.Mock).mockResolvedValue(
        false,
      );
      (
        tokenBlacklistService.isUserTokenBlacklisted as jest.Mock
      ).mockResolvedValue(false);
      (userService.findById as jest.Mock).mockResolvedValue(mockUser);
      (tokenBlacklistService.blacklistToken as jest.Mock).mockResolvedValue(
        undefined,
      );
      (jwtService.signAsync as jest.Mock)
        .mockResolvedValueOnce(accessToken)
        .mockResolvedValueOnce('newRefreshToken');

      const result = await service.refreshAccessToken(refreshToken);

      // eslint-disable-next-line @typescript-eslint/unbound-method
      expect(jwtService.verify).toHaveBeenCalledWith(refreshToken, {
        secret: 'refreshSecret',
      });

      // eslint-disable-next-line @typescript-eslint/unbound-method
      expect(userService.findById).toHaveBeenCalledWith(payload.sub);
      expect(result).toEqual({
        accessToken,
        expiresIn: 15 * 60, // 15 minutes in seconds
        tokenType: 'Bearer',
        newRefreshToken: 'newRefreshToken',
      });
    });

    it('should throw UnauthorizedException for non-existent user', async () => {
      const refreshToken = 'validRefreshToken';
      const payload = { sub: '1', email: 'test@example.com', tokenVersion: 1 };

      (configService.get as jest.Mock).mockReturnValue('refreshSecret');
      (jwtService.verify as jest.Mock).mockReturnValue(payload);
      (userService.findById as jest.Mock).mockResolvedValue(null);

      await expect(service.refreshAccessToken(refreshToken)).rejects.toThrow(
        UnauthorizedException,
      );
    });

    it('should throw UnauthorizedException for invalid refresh token', async () => {
      const refreshToken = 'invalidRefreshToken';

      (configService.get as jest.Mock).mockReturnValue('refreshSecret');
      (jwtService.verify as jest.Mock).mockImplementation(() => {
        throw new Error('Invalid token');
      });

      await expect(service.refreshAccessToken(refreshToken)).rejects.toThrow(
        UnauthorizedException,
      );
    });
  });
});
