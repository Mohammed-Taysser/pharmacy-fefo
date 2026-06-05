import { IsString, MinLength } from 'class-validator';

export class AcceptInviteDto {
  /** Single-use token from the invite link. */
  @IsString()
  @MinLength(10)
  token!: string;

  @IsString()
  @MinLength(2)
  fullName!: string;

  @IsString()
  @MinLength(8)
  password!: string;
}
