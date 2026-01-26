import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { MenuConfig } from './interfaces/menu.interface';

@Injectable()
export class RoleService {
  constructor(private prisma: PrismaService) {}

  async getMenu(id: number): Promise<MenuConfig> {
    const role = await this.prisma.role.findUnique({
      where: { id: id },
      select: { menuConfig: true },
    });
    if (!role) {
      throw new NotFoundException('Not Found');
    }
    return role.menuConfig as unknown as MenuConfig;
  }
}
