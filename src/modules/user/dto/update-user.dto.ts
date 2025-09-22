import { IsEmail, IsNotEmpty, IsString, MinLength } from 'class-validator';
import { EmailUniqueForUpdate } from '../validators/email-user-exists.valdator';

export class UpdateUserDto {
  @IsString()
  @IsNotEmpty()
  name: string;

  @IsEmail()
  @IsNotEmpty()
  @EmailUniqueForUpdate('id')
  email: string;

  @IsString()
  @IsNotEmpty()
  @MinLength(6)
  password: string;
}
