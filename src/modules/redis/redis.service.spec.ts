import { Test, TestingModule } from '@nestjs/testing';
import { ConfigService } from '@nestjs/config';
import { RedisService } from './redis.service';

describe('RedisService', () => {
  let service: RedisService;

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

  beforeEach(async () => {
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
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('getClient', () => {
    it('should throw error if redis client is not initialized', () => {
      expect(() => service.getClient()).toThrow(
        'Redis client is not initialized.',
      );
    });

    it('should return redis client after initialization', () => {
      // Mock the Redis client
      const mockRedisClient = {
        connect: jest.fn().mockResolvedValue(undefined),
        quit: jest.fn().mockResolvedValue(undefined),
        status: 'ready',
      };

      // Mock the internal client directly without calling onModuleInit
      (service as any).redisClient = mockRedisClient;

      const client = service.getClient();
      expect(client).toBeDefined();
      expect(client).toBe(mockRedisClient);
    });
  });
});
