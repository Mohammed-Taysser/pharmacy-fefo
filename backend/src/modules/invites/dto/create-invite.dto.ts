import { Role } from '@prisma/client';
import { IsEmail, IsEnum } from 'class-validator';

export class CreateInviteDto {
  @IsEmail()
  email!: string;

  /** Role granted on acceptance. ADMIN is rejected — promote via PATCH /users/:id. */
  @IsEnum(Role)
  role!: Role;
}
