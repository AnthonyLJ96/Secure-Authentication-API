import { Controller, Get, Req, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RoleService } from './role.service';
import { ResponseUtil } from '../../utils/response.util';
import type { Request } from 'express';
import { MenuConfig } from './interfaces/menu.interface';

export interface MenuResponse {
  message: string;
  data: MenuConfig;
  success: boolean;
}

@Controller('roles')
@UseGuards(JwtAuthGuard)
export class RoleController {
  constructor(private readonly roleService: RoleService) {}

  @Get('menu')
  async getMenu(@Req() req: Request): Promise<MenuResponse> {
    return ResponseUtil.success(
      await this.roleService.getMenu(req.user.roleId),
    );
  }
}
