import 'dotenv/config';
import { PrismaClient } from '@prisma/client';
import { SeedUtils } from './seeds/utils/seed-utils';
import { DEFAULT_USERS } from './seeds/data/users';
import { DEFAULT_ROLES } from './seeds/data/roles';
import { Pool } from 'pg';
import { PrismaPg } from '@prisma/adapter-pg';

const pool = new Pool({ connectionString: process.env.DATABASE_URL });
const adapter = new PrismaPg(pool);
const prisma = new PrismaClient({ adapter });

async function main() {
  console.log('🚀 Starting database seeding...');
  const seedUtils = new SeedUtils(prisma);

  try {
    // Check database connection
    await seedUtils.checkDatabaseConnection();

    // Determine which users to seed based on environment
    const environment = process.env.NODE_ENV || 'development';
    console.log(`Environment: ${environment}`);

    // Seed users
    await seedUtils.seedRoles(DEFAULT_ROLES);
    await seedUtils.seedUsers(DEFAULT_USERS);
    console.log('Database seeding completed successfully!');
  } catch (error) {
    console.error('Error during seeding:', error);
    throw error;
  }
}

main()
  .then(async () => {
    await prisma.$disconnect();
    process.exit(0);
  })
  .catch(async (e) => {
    console.error(e);
    await prisma.$disconnect();
    process.exit(1);
  });
