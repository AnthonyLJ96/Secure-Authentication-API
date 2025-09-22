import { IsEmail, IsNotEmpty, IsString, MinLength } from 'class-validator';
import { EmailUniqueForCurrentUser } from '../validators/email-unique-for-current-user.validator';

export class UpdateCurrentProfileDto {
  @IsString()
  @IsNotEmpty()
  name: string;

  @IsEmail()
  @IsNotEmpty()
  @EmailUniqueForCurrentUser()
  email: string;

  @IsString()
  @IsNotEmpty()
  @MinLength(6)
  password: string;
}
