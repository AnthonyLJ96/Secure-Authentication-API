import {
  registerDecorator,
  ValidationOptions,
  ValidatorConstraint,
  ValidatorConstraintInterface,
} from 'class-validator';
import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';

@ValidatorConstraint({ async: true })
@Injectable()
export class RoleExistsConstraint implements ValidatorConstraintInterface {
  constructor(private readonly prisma: PrismaService) {}
  async validate(roleId: number): Promise<boolean> {
    if (!roleId) {
      return false;
    }
    const role = await this.prisma.role.findUnique({
      where: { id: roleId },
      select: { id: true },
    });
    return !!role;
  }
  defaultMessage?(): string {
    return 'Role does not exist';
  }
}

export function RoleExists(validationOptions?: ValidationOptions) {
  return function (object: object, propertyName: string) {
    registerDecorator({
      target: object.constructor,
      propertyName: propertyName,
      options: validationOptions,
      constraints: [],
      validator: RoleExistsConstraint,
    });
  };
}
