import { Controller, Get, Req, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RoleService } from './role.service';
import { ResponseUtil } from '../../utils/response.util';

@Controller('roles')
@UseGuards(JwtAuthGuard)
export class RoleController {
  constructor(private readonly roleService: RoleService) {}
  @Get('menu')
  async getMenu(@Req() req) {
    return ResponseUtil.success(
      await this.roleService.getMenu(req.user.roleId as number),
    );
  }
}
