import { plainToInstance } from 'class-transformer';
import {
  IsEnum,
  IsInt,
  IsString,
  Max,
  Min,
  MinLength,
  validateSync,
} from 'class-validator';

export enum NodeEnv {
  Development = 'development',
  Test = 'test',
  Production = 'production',
}

/**
 * Phase 5 boots on these four. JWT/mail/cron vars are validated when their
 * phases (6/8) introduce them — see backend/.env.example.
 */
class EnvironmentVariables {
  @IsEnum(NodeEnv)
  NODE_ENV: NodeEnv = NodeEnv.Development;

  @IsInt()
  @Min(0)
  @Max(65535)
  PORT!: number;

  @IsString()
  @MinLength(1)
  DATABASE_URL!: string;

  @IsString()
  @MinLength(1)
  REDIS_URL!: string;

  @IsString()
  @MinLength(1)
  JWT_ACCESS_SECRET!: string;

  @IsString()
  @MinLength(1)
  JWT_REFRESH_SECRET!: string;

  @IsString()
  JWT_ACCESS_TTL = '15m';

  @IsString()
  JWT_REFRESH_TTL = '7d';

  // --- Phase 8 (alerts/digest) — defaults target the Mailpit dev container. ---
  @IsString()
  MAIL_HOST = 'localhost';

  @IsInt()
  @Min(0)
  @Max(65535)
  MAIL_PORT = 1025;

  @IsString()
  MAIL_FROM = 'no-reply@pharmacy-fefo.test';
}

export function validateEnv(
  config: Record<string, unknown>
): EnvironmentVariables {
  const validated = plainToInstance(EnvironmentVariables, config, {
    enableImplicitConversion: true,
  });

  const errors = validateSync(validated, { skipMissingProperties: false });
  if (errors.length > 0) {
    const details = errors
      .map((e) => Object.values(e.constraints ?? {}).join(', '))
      .join('; ');
    throw new Error(`Invalid environment variables: ${details}`);
  }

  return validated;
}
