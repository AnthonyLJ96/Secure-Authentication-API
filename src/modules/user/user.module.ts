import { Module } from '@nestjs/common';
import { UserController } from './user.controller';
import { UserService } from './user.service';
import { PrismaModule } from '../prisma/prisma.module';
import { RoleExistsConstraint } from './validators/role-exists.validator';
import { EmailUniqueForCurrentUserConstraint } from './validators/email-unique-for-current-user.validator';
import { EmailUserExistsConstraint } from './validators/email-user-exists.valdator';

@Module({
  imports: [PrismaModule],
  controllers: [UserController],
  providers: [
    UserService,
    RoleExistsConstraint,
    EmailUniqueForCurrentUserConstraint,
    EmailUserExistsConstraint,
  ],
  exports: [UserService],
})
export class UserModule {}
