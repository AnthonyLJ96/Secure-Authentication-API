import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import request from 'supertest';
import * as bcrypt from 'bcrypt';
import cookieParser from 'cookie-parser';

import { AuthModule } from './auth.module';
import { PrismaService } from '../prisma/prisma.service';
import { PrismaModule } from '../prisma/prisma.module';
import { ConfigModule } from '@nestjs/config';
import { RedisService } from '../redis/redis.service';

describe('Auth Integration Tests', () => {
  let app: INestApplication;
  let prismaService: PrismaService;

  const testUser = {
    email: 'test@example.com',
    password: 'testPassword123',
    name: 'Test User',
    role: 'CUSTOMER',
  };

  const mockConfigValues = {
    JWT_ACCESS_SECRET: 'test-access-secret',
    JWT_ACCESS_EXPIRES_IN: '15m',
    JWT_REFRESH_SECRET: 'test-refresh-secret',
    JWT_REFRESH_EXPIRES_IN: '7d',
  };

  const mockRedisClient = {
    connect: jest.fn().mockResolvedValue(undefined),
    quit: jest.fn().mockResolvedValue(undefined),
    setex: jest.fn().mockResolvedValue('OK'),
    get: jest.fn().mockResolvedValue(null),
    del: jest.fn().mockResolvedValue(1),
    keys: jest.fn().mockResolvedValue([]),
    status: 'ready',
  };

  const mockRedisService = {
    getClient: jest.fn(() => mockRedisClient),
    onModuleInit: jest.fn().mockResolvedValue(undefined),
    onModuleDestroy: jest.fn().mockResolvedValue(undefined),
  };

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [
        PrismaModule,
        AuthModule,
        ConfigModule.forRoot({
          isGlobal: true,
          load: [() => mockConfigValues],
        }),
      ],
    })
      .overrideProvider(PrismaService)
      .useValue({
        user: {
          findUnique: jest.fn(),
          create: jest.fn(),
        },
      })
      .overrideProvider(RedisService)
      .useValue(mockRedisService)
      .compile();

    app = moduleFixture.createNestApplication();
    app.use(cookieParser());
    app.useGlobalPipes(new ValidationPipe());

    prismaService = moduleFixture.get<PrismaService>(PrismaService);

    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  describe('POST /api/auth/login', () => {
    it('should login successfully with valid credentials', async () => {
      const hashedPassword = await bcrypt.hash(testUser.password, 12);
      const mockDbUser = {
        id: '1',
        email: testUser.email,
        password: hashedPassword,
        name: testUser.name,
        role: testUser.role,
        isVerified: true,
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      (prismaService.user.findUnique as jest.Mock).mockResolvedValue(
        mockDbUser,
      );

      const response = await request(app.getHttpServer())
        .post('/auth/login')
        .send({
          email: testUser.email,
          password: testUser.password,
        })
        .expect(200);

      expect(response.body).toHaveProperty('accessToken');
      expect(response.body).toHaveProperty('expiresIn');
      expect(response.body).toHaveProperty('tokenType');
      expect(response.body.tokenType).toBe('Bearer');

      // Check if refresh token cookie is set
      const cookies = response.get('Set-Cookie');
      if (cookies) {
        expect(
          cookies.some((cookie: string) => cookie.includes('refreshToken=')),
        ).toBeTruthy();
        expect(
          cookies.some((cookie: string) => cookie.includes('HttpOnly')),
        ).toBeTruthy();
        expect(
          cookies.some((cookie: string) =>
            cookie.includes('Path=/auth/refresh'),
          ),
        ).toBeTruthy();
      }
    });

    it('should return 401 for invalid credentials', async () => {
      (prismaService.user.findUnique as jest.Mock).mockResolvedValue(null);

      await request(app.getHttpServer())
        .post('/auth/login')
        .send({
          email: 'wrong@example.com',
          password: 'wrongPassword',
        })
        .expect(401);
    });

    it('should return 401 for wrong password', async () => {
      const hashedPassword = await bcrypt.hash('correctPassword', 12);
      const mockDbUser = {
        id: '1',
        email: testUser.email,
        password: hashedPassword,
        name: testUser.name,
        role: testUser.role,
        isVerified: true,
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      (prismaService.user.findUnique as jest.Mock).mockResolvedValue(
        mockDbUser,
      );

      await request(app.getHttpServer())
        .post('/auth/login')
        .send({
          email: testUser.email,
          password: 'wrongPassword',
        })
        .expect(401);
    });

    it('should return 401 for invalid email format', async () => {
      await request(app.getHttpServer())
        .post('/auth/login')
        .send({
          email: 'invalid-email',
          password: testUser.password,
        })
        .expect(401);
    });

    it('should return 401 for missing password', async () => {
      await request(app.getHttpServer())
        .post('/auth/login')
        .send({
          email: testUser.email,
        })
        .expect(401);
    });

    it('should return 401 for short password', async () => {
      await request(app.getHttpServer())
        .post('/auth/login')
        .send({
          email: testUser.email,
          password: '123', // Less than 6 characters
        })
        .expect(401);
    });
  });

  describe('POST /api/auth/refresh', () => {
    it('should refresh token successfully with valid refresh token', async () => {
      const hashedPassword = await bcrypt.hash(testUser.password, 12);
      const mockDbUser = {
        id: '1',
        email: testUser.email,
        password: hashedPassword,
        name: testUser.name,
        role: testUser.role,
        isVerified: true,
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      (prismaService.user.findUnique as jest.Mock).mockResolvedValue(
        mockDbUser,
      );

      // First, login to get refresh token
      const loginResponse = await request(app.getHttpServer())
        .post('/auth/login')
        .send({
          email: testUser.email,
          password: testUser.password,
        });

      // Extract refresh token from cookie
      const cookies = loginResponse.get('Set-Cookie');
      if (cookies) {
        const refreshTokenCookie = cookies.find((cookie: string) =>
          cookie.startsWith('refreshToken='),
        );

        // Ensure refreshTokenCookie is defined before making the request
        if (refreshTokenCookie) {
          // Use refresh token to get new access token
          const refreshResponse = await request(app.getHttpServer())
            .post('/auth/refresh')
            .set('Cookie', refreshTokenCookie)
            .expect(200);

          expect(refreshResponse.body).toHaveProperty('accessToken');
          expect(refreshResponse.body).toHaveProperty('expiresIn');
          expect(refreshResponse.body).toHaveProperty('tokenType');
          expect(typeof refreshResponse.body.accessToken).toBe('string');
        }
      }
    });

    it('should return 401 when refresh token is missing', async () => {
      await request(app.getHttpServer()).post('/auth/refresh').expect(401);
    });

    it('should return 401 for invalid refresh token', async () => {
      await request(app.getHttpServer())
        .post('/auth/refresh')
        .set('Cookie', 'refreshToken=invalid-token')
        .expect(401);
    });

    it('should return 401 when user no longer exists', async () => {
      const hashedPassword = await bcrypt.hash(testUser.password, 12);
      const mockDbUser = {
        id: '1',
        email: testUser.email,
        password: hashedPassword,
        name: testUser.name,
        role: testUser.role,
        isVerified: true,
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      // First call returns user for login
      (prismaService.user.findUnique as jest.Mock).mockResolvedValueOnce(
        mockDbUser,
      );

      // Login to get refresh token
      const loginResponse = await request(app.getHttpServer())
        .post('/auth/login')
        .send({
          email: testUser.email,
          password: testUser.password,
        });

      const cookies = loginResponse.get('Set-Cookie');
      if (cookies) {
        const refreshTokenCookie = cookies.find((cookie: string) =>
          cookie.startsWith('refreshToken='),
        );
        if (refreshTokenCookie) {
          // Second call returns null (user deleted)
          (prismaService.user.findUnique as jest.Mock).mockResolvedValueOnce(
            null,
          );

          // Try to refresh token
          await request(app.getHttpServer())
            .post('/auth/refresh')
            .set('Cookie', refreshTokenCookie)
            .expect(401);
        }
      }
    });
  });

  describe('POST /api/auth/logout', () => {
    it('should logout successfully and clear refresh token cookie', async () => {
      const response = await request(app.getHttpServer())
        .post('/auth/logout')
        .expect(200);

      expect(response.body).toEqual({ message: 'Logged out successfully' });

      // Check if refresh token cookie is cleared
      const cookies = response.get('Set-Cookie');
      if (cookies) {
        expect(
          cookies.some((cookie: string) => cookie.includes('refreshToken=')),
        ).toBeTruthy();
      }
    });
  });
});
