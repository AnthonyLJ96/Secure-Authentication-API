// import { PrismaClient } from '../generated/prisma';
import { PrismaClient } from '@prisma/client';
import { SeedUtils } from './seeds/utils/seed-utils';
import { DEFAULT_USERS } from './seeds/data/users';
import { DEFAULT_ROLES } from './seeds/data/roles';

const prisma = new PrismaClient();

async function main() {
  console.log('🚀 Starting database seeding...');
  const seedUtils = new SeedUtils(prisma);

  try {
    // Check database connection
    await seedUtils.checkDatabaseConnection();

    // Determine which users to seed based on environment
    const environment = process.env.NODE_ENV || 'development';
    console.log(`📍 Environment: ${environment}`);

    // Seed users
    await seedUtils.seedRoles(DEFAULT_ROLES);
    await seedUtils.seedUsers(DEFAULT_USERS);
    console.log('🎉 Database seeding completed successfully!');
  } catch (error) {
    console.error('💥 Error during seeding:', error);
    throw error;
  }
}

main()
  .catch((e) => {
    console.error('💥 Seeding failed:', e);
    process.exit(1);
  })
  // eslint-disable-next-line @typescript-eslint/no-misused-promises
  .finally(async (): Promise<void> => {
    console.log('🔌 Closing database connection...');
    await prisma.$disconnect();
  });
