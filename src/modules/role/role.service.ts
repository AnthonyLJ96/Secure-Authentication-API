import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class RoleService {
  constructor(private prisma: PrismaService) {}

  async getMenu(id: number): Promise<any> {
    const role = await this.prisma.role.findUnique({
      where: { id: id },
      select: { menuConfig: true },
    });
    if (!role) {
      throw new NotFoundException('Not Found');
    }
    return role.menuConfig;
  }
}
