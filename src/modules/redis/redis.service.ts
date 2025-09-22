import { Injectable, OnModuleInit, OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import Redis from 'ioredis';

@Injectable()
export class RedisService implements OnModuleInit, OnModuleDestroy {
  private redisClient: Redis;

  constructor(private configService: ConfigService) {}

  async onModuleInit() {
    this.redisClient = new Redis({
      host: this.configService.get<string>('REDIS_HOST', 'localhost'),
      port: this.configService.get<number>('REDIS_PORT', 6379),
      password: this.configService.get<string>('REDIS_PASSWORD') || undefined,
      db: this.configService.get<number>('REDIS_DB', 0),
      enableReadyCheck: true,
      maxRetriesPerRequest: 3,
      lazyConnect: true,
    });

    try {
      await this.redisClient.connect();
      console.log('Redis connected successfully');
    } catch (error) {
      console.error('Redis connection failed:', error);
      throw error;
    }
  }

  async onModuleDestroy() {
    if (this.redisClient) {
      await this.redisClient.quit();
      console.log('Redis connection closed');
    }
  }

  /**
   * Add a token to the blacklist with expiration
   * @param tokenId - Unique identifier for the token (jti claim)
   * @param expiresInSeconds - Token expiration time in seconds
   */
  async blacklistToken(
    tokenId: string,
    expiresInSeconds: number,
  ): Promise<void> {
    const key = `blacklist:${tokenId}`;
    // Store with TTL equal to token expiration (ioredis uses seconds for EX)
    await this.redisClient.setex(key, expiresInSeconds, 'blacklisted');
    console.log(`🔒 Token blacklisted: ${key} (TTL: ${expiresInSeconds}s)`);
  }

  /**
   * Check if a token is blacklisted
   * @param tokenId - Unique identifier for the token (jti claim)
   * @returns true if token is blacklisted, false otherwise
   */
  async isTokenBlacklisted(tokenId: string): Promise<boolean> {
    const key = `blacklist:${tokenId}`;
    const result = await this.redisClient.get(key);
    const isBlacklisted = result === 'blacklisted';
    if (isBlacklisted) {
      console.log(`🚫 Token is blacklisted: ${key}`);
    }
    return isBlacklisted;
  }

  /**
   * Blacklist all tokens for a specific user (logout from all devices)
   * @param userId - User ID
   * @param expiresInSeconds - Time to keep the blacklist entry (should match max token lifetime)
   */
  async blacklistAllUserTokens(
    userId: string,
    expiresInSeconds: number,
  ): Promise<void> {
    const key = `user_blacklist:${userId}`;
    const timestamp = Date.now();
    // Store the logout timestamp with TTL
    await this.redisClient.setex(key, expiresInSeconds, timestamp.toString());
    console.log(`🚫 User tokens blacklisted: ${key} (timestamp: ${timestamp})`);
  }

  /**
   * Check if user tokens should be considered blacklisted based on logout timestamp
   * @param userId - User ID
   * @param tokenIssuedAt - Token issued at timestamp (iat claim)
   * @returns true if token was issued before user logout, false otherwise
   */
  async isUserTokenBlacklisted(
    userId: string,
    tokenIssuedAt: number,
  ): Promise<boolean> {
    const key = `user_blacklist:${userId}`;
    const logoutTimestampStr = await this.redisClient.get(key);

    if (!logoutTimestampStr) {
      return false; // No logout recorded
    }

    const logoutTimestamp = parseInt(logoutTimestampStr, 10);
    // Token is blacklisted if it was issued before the logout
    const isBlacklisted = tokenIssuedAt * 1000 < logoutTimestamp;

    if (isBlacklisted) {
      console.log(
        `🚫 User token is blacklisted: ${userId} (token iat: ${tokenIssuedAt}, logout: ${logoutTimestamp})`,
      );
    }

    return isBlacklisted;
  }

  /**
   * Remove a token from blacklist (useful for testing or manual removal)
   * @param tokenId - Unique identifier for the token
   */
  async removeTokenFromBlacklist(tokenId: string): Promise<void> {
    const key = `blacklist:${tokenId}`;
    await this.redisClient.del(key);
    console.log(`✅ Token removed from blacklist: ${key}`);
  }

  /**
   * Clear all user blacklist entries (useful for testing)
   * @param userId - User ID
   */
  async clearUserBlacklist(userId: string): Promise<void> {
    const key = `user_blacklist:${userId}`;
    await this.redisClient.del(key);
    console.log(`✅ User blacklist cleared: ${key}`);
  }

  /**
   * Get Redis connection status for debugging
   */
  getConnectionStatus(): string {
    return this.redisClient?.status || 'disconnected';
  }

  /**
   * Debug method to list all blacklist keys
   */
  async getAllBlacklistKeys(): Promise<string[]> {
    const keys = await this.redisClient.keys('blacklist:*');
    const userKeys = await this.redisClient.keys('user_blacklist:*');
    return [...keys, ...userKeys];
  }
}
