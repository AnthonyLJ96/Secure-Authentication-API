import {
  Body,
  Controller,
  Get,
  Param,
  Post,
  Put,
  Req,
  UseGuards,
} from '@nestjs/common';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { ResponseUtil } from '../../utils/response.util';
import { UserService } from './user.service';
import { StoreUserDto } from './dto/store-user.dto';
import { UpdateUserDto } from './dto/update-user.dto';
import type { Request } from 'express';

@Controller('users')
@UseGuards(JwtAuthGuard)
export class UserController {
  constructor(private readonly userService: UserService) {}
  @Get('me')
  getMe(@Req() req: Request) {
    return ResponseUtil.success(req.user);
  }

  @Post('')
  async store(@Body() storeUserDto: StoreUserDto) {
    await this.userService.store(storeUserDto);
    return ResponseUtil.success(null);
  }

  @Put('profile/:id')
  async updateCurrentProfile(
    @Param('id') id: string,
    @Body() updateUserDto: UpdateUserDto,
  ) {
    await this.userService.update(id, updateUserDto);
    return ResponseUtil.success(null);
  }

  @Put(':id')
  async update(@Param('id') id: string, @Body() updateUserDto: UpdateUserDto) {
    await this.userService.update(id, updateUserDto);
    return ResponseUtil.success(null);
  }
}
