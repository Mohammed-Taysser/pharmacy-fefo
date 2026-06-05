import { IsEmail, IsString, MinLength } from 'class-validator';

export class LoginDto {
  /** Identifies the pharmacy (tenant) the user belongs to. */
  @IsString()
  @MinLength(1)
  tenantSlug!: string;

  @IsEmail()
  email!: string;

  @IsString()
  password!: string;
}
