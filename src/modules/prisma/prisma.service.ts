import {
  Injectable,
  Logger,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
import { PrismaClient } from '@prisma/client';
import { ConfigService } from '@nestjs/config';
import { Pool } from 'pg';
import { PrismaPg } from '@prisma/adapter-pg';

@Injectable()
export class PrismaService
  extends PrismaClient
  implements OnModuleInit, OnModuleDestroy
{
  private readonly logger = new Logger(PrismaService.name);

  constructor(private configService: ConfigService) {
    const pool = new Pool({
      connectionString: process.env.DATABASE_URL,
    });
    const adapter = new PrismaPg(pool);
    const isDevelopment =
      configService.get<string>('NODE_ENV') === 'development';
    super({
      adapter: adapter,
      log: isDevelopment
        ? [
            { emit: 'event', level: 'query' },
            { emit: 'stdout', level: 'error' },
            { emit: 'stdout', level: 'info' },
            { emit: 'stdout', level: 'warn' },
          ]
        : [{ emit: 'stdout', level: 'error' }],
    });
  }

  async onModuleInit() {
    await this.$connect();
    if (this.configService.get<string>('NODE_ENV') === 'development') {
      this.$on(
        'query' as never,
        (e: { query: string; params: string; duration: number }) => {
          this.logger.log(`Query: ${e.query}`);
          this.logger.log(`Params: ${e.params}`);
          this.logger.log(`Duration: ${e.duration}ms`);
        },
      );
    }
  }

  async onModuleDestroy() {
    await this.$disconnect();
  }
}
