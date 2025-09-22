import { Injectable } from '@nestjs/common';
import { User } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { StoreUserDto } from './dto/store-user.dto';
import * as bcrypt from 'bcrypt';
import { SALT_ROUNDS_PASSWORD } from '../../utils';
import { UpdateUserDto } from './dto/update-user.dto';

export type UserWithRole = User & {
  role: {
    id: number;
    name: string;
  };
};

@Injectable()
export class UserService {
  constructor(private prisma: PrismaService) {}

  async findByEmail(email: string): Promise<User | null> {
    return this.prisma.user.findUnique({
      where: { email },
    });
  }

  async findById(id: string): Promise<User | null> {
    return this.prisma.user.findUnique({
      where: { id },
    });
  }

  async findByIdWithRole(id: string): Promise<UserWithRole | null> {
    return this.prisma.user.findUnique({
      where: { id },
      include: {
        role: {
          select: {
            id: true,
            name: true,
          },
        },
      },
    });
  }

  async store(dto: StoreUserDto): Promise<User> {
    dto.password = await bcrypt.hash(dto.password, SALT_ROUNDS_PASSWORD);
    return this.prisma.user.create({ data: dto });
  }

  async update(id: string, dto: UpdateUserDto): Promise<User> {
    dto.password = await bcrypt.hash(dto.password, SALT_ROUNDS_PASSWORD);
    return this.prisma.user.update({ where: { id }, data: dto });
  }
}
