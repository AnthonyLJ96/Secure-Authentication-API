import * as bcrypt from 'bcrypt';
import { PrismaClient } from '@prisma/client';
import { UserSeedData } from '../data/users';
import { RoleData } from '../data/roles';
import { SALT_ROUNDS_PASSWORD } from '../../../src/utils';

export class SeedUtils {
  constructor(private readonly prisma: PrismaClient) {}

  async hashPassword(password: string): Promise<string> {
    return bcrypt.hash(password, SALT_ROUNDS_PASSWORD);
  }

  async seedRoles(roles: RoleData[]): Promise<void> {
    console.log(`🌱 Starting to seed ${roles.length} roles...`);
    for (const roleData of roles) {
      try {
        await this.upsertRole(roleData);
      } catch (error: unknown) {
        console.error(`❌ Failed to seed role ${roleData.name}:`, error);
        throw error;
      }
    }
    console.log(`✅ Successfully seeded ${roles.length} roles`);
  }

  private async upsertRole(roleData: RoleData): Promise<void> {
    await this.prisma.role.upsert({
      where: { name: roleData.name },
      update: {},
      create: {
        name: roleData.name,
        nickName: roleData.nickName,
        menuConfig: roleData.menuConfig,
      },
    });
  }

  private async upsertUser(userData: UserSeedData): Promise<void> {
    const hashedPassword = await this.hashPassword(userData.password);
    await this.prisma.user.upsert({
      where: { email: userData.email },
      update: {
        password: hashedPassword,
        name: userData.name,
        roleId: userData.roleId,
        isVerified: userData.isVerified,
      },
      create: {
        email: userData.email,
        password: hashedPassword,
        name: userData.name,
        roleId: userData.roleId,
        isVerified: userData.isVerified,
      },
    });

    console.log(
      `✅ User created/updated: ${userData.email} (${userData.roleId})`,
    );
  }

  async seedUsers(users: UserSeedData[]): Promise<void> {
    console.log(`🌱 Starting to seed ${users.length} users...`);
    for (const userData of users) {
      try {
        await this.upsertUser(userData);
      } catch (error: unknown) {
        console.error(`❌ Failed to seed user ${userData.email}:`, error);
        throw error;
      }
    }
    console.log(`✅ Successfully seeded ${users.length} users`);
  }

  /**
   * Check if database connection is working
   */
  async checkDatabaseConnection(): Promise<void> {
    try {
      await this.prisma.$queryRaw`SELECT 1`;
      console.log('✅ Database connection successful');
    } catch (error: unknown) {
      console.error('❌ Database connection failed:', error);
      throw new Error('Cannot connect to database');
    }
  }
}
