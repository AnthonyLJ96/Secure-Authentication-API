import { Test, TestingModule } from '@nestjs/testing';
import { ConfigService } from '@nestjs/config';
import { RedisService } from './redis.service';

describe('RedisService', () => {
  let service: RedisService;
  let mockRedisClient: any;

  beforeEach(async () => {
    mockRedisClient = {
      connect: jest.fn().mockResolvedValue(undefined),
      quit: jest.fn().mockResolvedValue(undefined),
      setex: jest.fn().mockResolvedValue('OK'),
      get: jest.fn(),
      del: jest.fn().mockResolvedValue(1),
      keys: jest.fn().mockResolvedValue([]),
      status: 'ready',
    };

    const mockConfigService = {
      get: jest.fn((key: string, defaultValue?: any) => {
        const config = {
          REDIS_HOST: 'localhost',
          REDIS_PORT: 6379,
          REDIS_PASSWORD: undefined,
          REDIS_DB: 0,
        };
        return config[key] || defaultValue;
      }),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        RedisService,
        {
          provide: ConfigService,
          useValue: mockConfigService,
        },
      ],
    }).compile();

    service = module.get<RedisService>(RedisService);

    // Mock the Redis client
    (service as any).redisClient = mockRedisClient;
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  describe('blacklistToken', () => {
    it('should blacklist a token with correct key and TTL', async () => {
      const tokenId = 'test-token-id';
      const expiresInSeconds = 3600;

      await service.blacklistToken(tokenId, expiresInSeconds);

      expect(mockRedisClient.setex).toHaveBeenCalledWith(
        'blacklist:test-token-id',
        3600, // seconds (not milliseconds)
        'blacklisted',
      );
    });
  });

  describe('isTokenBlacklisted', () => {
    it('should return true if token is blacklisted', async () => {
      const tokenId = 'blacklisted-token';
      mockRedisClient.get.mockResolvedValue('blacklisted');

      const result = await service.isTokenBlacklisted(tokenId);

      expect(mockRedisClient.get).toHaveBeenCalledWith(
        'blacklist:blacklisted-token',
      );
      expect(result).toBe(true);
    });

    it('should return false if token is not blacklisted', async () => {
      const tokenId = 'valid-token';
      mockRedisClient.get.mockResolvedValue(null);

      const result = await service.isTokenBlacklisted(tokenId);

      expect(mockRedisClient.get).toHaveBeenCalledWith('blacklist:valid-token');
      expect(result).toBe(false);
    });

    it('should return false if token has different value', async () => {
      const tokenId = 'token-with-different-value';
      mockRedisClient.get.mockResolvedValue('some-other-value');

      const result = await service.isTokenBlacklisted(tokenId);

      expect(result).toBe(false);
    });
  });

  describe('blacklistAllUserTokens', () => {
    it('should blacklist all user tokens with timestamp', async () => {
      const userId = 'user-123';
      const expiresInSeconds = 7200;
      const mockTimestamp = 1234567890000;

      jest.spyOn(Date, 'now').mockReturnValue(mockTimestamp);

      await service.blacklistAllUserTokens(userId, expiresInSeconds);

      expect(mockRedisClient.setex).toHaveBeenCalledWith(
        'user_blacklist:user-123',
        7200, // expiry in seconds
        mockTimestamp.toString(),
      );

      Date.now = jest.fn().mockRestore();
    });
  });

  describe('isUserTokenBlacklisted', () => {
    it('should return true if token was issued before user logout', async () => {
      const userId = 'user-123';
      const tokenIssuedAt = 1000; // seconds
      const logoutTimestamp = 2000000; // milliseconds (equivalent to 2000 seconds)

      mockRedisClient.get.mockResolvedValue(logoutTimestamp);

      const result = await service.isUserTokenBlacklisted(
        userId,
        tokenIssuedAt,
      );

      expect(mockRedisClient.get).toHaveBeenCalledWith(
        'user_blacklist:user-123',
      );
      expect(result).toBe(true); // 1000 * 1000 < 2000000
    });

    it('should return false if token was issued after user logout', async () => {
      const userId = 'user-123';
      const tokenIssuedAt = 3000; // seconds
      const logoutTimestamp = 2000000; // milliseconds (equivalent to 2000 seconds)

      mockRedisClient.get.mockResolvedValue(logoutTimestamp);

      const result = await service.isUserTokenBlacklisted(
        userId,
        tokenIssuedAt,
      );

      expect(result).toBe(false); // 3000 * 1000 > 2000000
    });

    it('should return false if no logout timestamp exists', async () => {
      const userId = 'user-123';
      const tokenIssuedAt = 1000;

      mockRedisClient.get.mockResolvedValue(null);

      const result = await service.isUserTokenBlacklisted(
        userId,
        tokenIssuedAt,
      );

      expect(result).toBe(false);
    });
  });

  describe('removeTokenFromBlacklist', () => {
    it('should remove token from blacklist', async () => {
      const tokenId = 'token-to-remove';

      await service.removeTokenFromBlacklist(tokenId);

      expect(mockRedisClient.del).toHaveBeenCalledWith(
        'blacklist:token-to-remove',
      );
    });
  });

  describe('clearUserBlacklist', () => {
    it('should clear user blacklist entry', async () => {
      const userId = 'user-123';

      await service.clearUserBlacklist(userId);

      expect(mockRedisClient.del).toHaveBeenCalledWith(
        'user_blacklist:user-123',
      );
    });
  });
});
