import { Injectable, Logger } from '@nestjs/common';
import Redis from 'ioredis';
import { RedisService } from '../../redis/redis.service';

@Injectable()
export class TokenBlacklistService {
  private readonly logger = new Logger(TokenBlacklistService.name);

  constructor(private redisService: RedisService) {}

  private getRedisClient(): Redis {
    return this.redisService.getClient();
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
    const redisClient = this.getRedisClient();
    // Store with TTL equal to token expiration (ioredis uses seconds for EX)
    await redisClient.setex(key, expiresInSeconds, 'blacklisted');
    this.logger.log(`🔒 Token blacklisted: ${key} (TTL: ${expiresInSeconds}s)`);
  }

  /**
   * Check if a token is blacklisted
   * @param tokenId - Unique identifier for the token (jti claim)
   * @returns true if token is blacklisted, false otherwise
   */
  async isTokenBlacklisted(tokenId: string): Promise<boolean> {
    const key = `blacklist:${tokenId}`;
    const redisClient = this.getRedisClient();
    const result = await redisClient.get(key);
    const isBlacklisted = result === 'blacklisted';
    if (isBlacklisted) {
      this.logger.log(`🚫 Token is blacklisted: ${key}`);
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
    const redisClient = this.getRedisClient();
    // Store the logout timestamp with TTL
    await redisClient.setex(key, expiresInSeconds, timestamp.toString());
    this.logger.log(
      `🚫 User tokens blacklisted: ${key} (timestamp: ${timestamp})`,
    );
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
    const redisClient = this.getRedisClient();
    const logoutTimestampStr = await redisClient.get(key);

    if (!logoutTimestampStr) {
      return false; // No logout recorded
    }

    const logoutTimestamp = parseInt(logoutTimestampStr, 10);
    // Token is blacklisted if it was issued before the logout
    const isBlacklisted = tokenIssuedAt * 1000 < logoutTimestamp;

    if (isBlacklisted) {
      this.logger.log(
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
    const redisClient = this.getRedisClient();
    await redisClient.del(key);
    console.log(`✅ Token removed from blacklist: ${key}`);
  }

  /**
   * Clear all user blacklist entries (useful for testing)
   * @param userId - User ID
   */
  async clearUserBlacklist(userId: string): Promise<void> {
    const key = `user_blacklist:${userId}`;
    const redisClient = this.getRedisClient();
    await redisClient.del(key);
    console.log(`✅ User blacklist cleared: ${key}`);
  }

  /**
   * Get Redis connection status for debugging
   */
  getConnectionStatus(): string {
    try {
      const redisClient = this.getRedisClient();
      return redisClient?.status || 'disconnected';
    } catch {
      return 'not_initialized';
    }
  }

  /**
   * Debug method to list all blacklist keys
   */
  async getAllBlacklistKeys(): Promise<string[]> {
    const redisClient = this.getRedisClient();
    const keys = await redisClient.keys('blacklist:*');
    const userKeys = await redisClient.keys('user_blacklist:*');
    return [...keys, ...userKeys];
  }
}
