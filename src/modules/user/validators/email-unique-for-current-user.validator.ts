import {
  registerDecorator,
  ValidationOptions,
  ValidatorConstraint,
  ValidatorConstraintInterface,
} from 'class-validator';
import { Inject, Injectable, Scope } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { REQUEST } from '@nestjs/core';
import type { Request } from 'express';

@ValidatorConstraint({ async: true })
@Injectable({ scope: Scope.REQUEST })
export class EmailUniqueForCurrentUserConstraint
  implements ValidatorConstraintInterface
{
  constructor(
    private prisma: PrismaService,
    @Inject(REQUEST) private request: Request,
  ) {}

  async validate(email: string): Promise<boolean> {
    const currentUser = this.request.user as any;
    if (!currentUser || !currentUser.id) {
      return false;
    }
    const exists = await this.prisma.user.findFirst({
      where: {
        email: email,
        id: { not: currentUser.id },
      },
      select: { id: true },
    });
    return !exists;
  }
  defaultMessage?(): string {
    return 'Email not available.';
  }
}

export function EmailUniqueForCurrentUser(
  validationOptions?: ValidationOptions,
) {
  return function (object: object, propertyName: string) {
    registerDecorator({
      target: object.constructor,
      propertyName: propertyName,
      options: validationOptions,
      constraints: [],
      validator: EmailUniqueForCurrentUserConstraint,
    });
  };
}
