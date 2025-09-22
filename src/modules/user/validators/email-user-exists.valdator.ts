import {
  registerDecorator,
  ValidationArguments,
  ValidationOptions,
  ValidatorConstraint,
  ValidatorConstraintInterface,
} from 'class-validator';
import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';

@ValidatorConstraint({ async: true })
@Injectable()
export class EmailUserExistsConstraint implements ValidatorConstraintInterface {
  constructor(private prisma: PrismaService) {}

  async validate(
    email: string,
    validationArguments: ValidationArguments,
  ): Promise<boolean> {
    const [userIdProperty] = validationArguments.constraints;
    const userId: string = validationArguments.object[userIdProperty];
    if (!userId) {
      return false;
    }

    const exists = await this.prisma.user.findUnique({
      // @ts-ignore
      where: { email: email, id: { not: userId } },
      select: { id: true },
    });
    return !!exists;
  }
  defaultMessage?(): string {
    return 'Email is already taken by another user';
  }
}

export function EmailUniqueForUpdate(
  userIdProperty: string,
  validationOptions?: ValidationOptions,
) {
  return function (object: object, propertyName: string) {
    registerDecorator({
      target: object.constructor,
      propertyName: propertyName,
      options: validationOptions,
      constraints: [userIdProperty], // This is how we pass the user ID property name
      validator: EmailUserExistsConstraint,
    });
  };
}
