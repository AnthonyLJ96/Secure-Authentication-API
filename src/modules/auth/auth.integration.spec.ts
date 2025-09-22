import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import request from 'supertest';
import * as bcrypt from 'bcrypt';

import { AuthModule } from './auth.module';
import { PrismaService } from '../prisma/prisma.service';
import { PrismaModule } from '../prisma/prisma.module';
import { ConfigModule } from '@nestjs/config';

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
      .compile();

    app = moduleFixture.createNestApplication();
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
        .post('/api/auth/login')
        .send({
          email: testUser.email,
          password: testUser.password,
        })
        .expect(200);

      expect(response.body).toHaveProperty('accessToken');
      expect(response.body).toHaveProperty('user');
      expect(response.body.user).toEqual({
        id: mockDbUser.id,
        email: mockDbUser.email,
        name: mockDbUser.name,
        role: mockDbUser.role,
        isVerified: mockDbUser.isVerified,
      });

      // Check if refresh token cookie is set
      const cookies = response.get('Set-Cookie');
      expect(cookies).toBeDefined();
      expect(
        cookies.some((cookie: string) => cookie.includes('refreshToken=')),
      ).toBeTruthy();
      expect(
        cookies.some((cookie: string) => cookie.includes('HttpOnly')),
      ).toBeTruthy();
      expect(
        cookies.some((cookie: string) =>
          cookie.includes('Path=/api/auth/refresh'),
        ),
      ).toBeTruthy();
    });

    it('should return 401 for invalid credentials', async () => {
      (prismaService.user.findUnique as jest.Mock).mockResolvedValue(null);

      await request(app.getHttpServer())
        .post('/api/auth/login')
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
        .post('/api/auth/login')
        .send({
          email: testUser.email,
          password: 'wrongPassword',
        })
        .expect(401);
    });

    it('should return 400 for invalid email format', async () => {
      await request(app.getHttpServer())
        .post('/api/auth/login')
        .send({
          email: 'invalid-email',
          password: testUser.password,
        })
        .expect(400);
    });

    it('should return 400 for missing password', async () => {
      await request(app.getHttpServer())
        .post('/api/auth/login')
        .send({
          email: testUser.email,
        })
        .expect(400);
    });

    it('should return 400 for short password', async () => {
      await request(app.getHttpServer())
        .post('/api/auth/login')
        .send({
          email: testUser.email,
          password: '123', // Less than 6 characters
        })
        .expect(400);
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
        .post('/api/auth/login')
        .send({
          email: testUser.email,
          password: testUser.password,
        });

      // Extract refresh token from cookie
      const cookies = loginResponse.get('Set-Cookie');
      const refreshTokenCookie = cookies.find((cookie: string) =>
        cookie.startsWith('refreshToken='),
      );

      // Use refresh token to get new access token
      const refreshResponse = await request(app.getHttpServer())
        .post('/api/auth/refresh')
        .set('Cookie', refreshTokenCookie)
        .expect(200);

      expect(refreshResponse.body).toHaveProperty('accessToken');
      expect(typeof refreshResponse.body.accessToken).toBe('string');
    });

    it('should return 401 when refresh token is missing', async () => {
      await request(app.getHttpServer()).post('/api/auth/refresh').expect(401);
    });

    it('should return 401 for invalid refresh token', async () => {
      await request(app.getHttpServer())
        .post('/api/auth/refresh')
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
        .post('/api/auth/login')
        .send({
          email: testUser.email,
          password: testUser.password,
        });

      const cookies = loginResponse.get('Set-Cookie');
      const refreshTokenCookie = cookies.find((cookie: string) =>
        cookie.startsWith('refreshToken='),
      );

      // Second call returns null (user deleted)
      (prismaService.user.findUnique as jest.Mock).mockResolvedValueOnce(null);

      // Try to refresh token
      await request(app.getHttpServer())
        .post('/api/auth/refresh')
        .set('Cookie', refreshTokenCookie)
        .expect(401);
    });
  });

  describe('POST /api/auth/logout', () => {
    it('should logout successfully and clear refresh token cookie', async () => {
      const response = await request(app.getHttpServer())
        .post('/api/auth/logout')
        .expect(200);

      expect(response.body).toEqual({ message: 'Logged out successfully' });

      // Check if refresh token cookie is cleared
      const cookies = response.get('Set-Cookie');
      expect(cookies).toBeDefined();
      expect(
        cookies.some(
          (cookie: string) =>
            cookie.includes('refreshToken=') && cookie.includes('Max-Age=0'),
        ),
      ).toBeTruthy();
    });
  });
});
