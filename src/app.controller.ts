import { Controller, Get } from '@nestjs/common';
import { AppService } from './app.service';
import { version } from '../package.json';

@Controller()
export class AppController {
  constructor(private readonly appService: AppService) {}

  @Get()
  getHello(): string {
    return this.appService.getHello();
  }

  @Get('/health')
  healthCheck(): {
    status: string;
    timestamp: string;
    version: string;
    uptime: number;
  } {
    return {
      status: 'healthy',
      timestamp: new Date().toISOString(),
      version: version,
      uptime: process.uptime(),
    };
  }
}
