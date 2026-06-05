import { createHash, randomUUID } from 'node:crypto';

import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { Role } from '@prisma/client';

/** Claims carried by both access and refresh tokens. */
export interface AccessPayload {
  sub: string;
  tenantId: string;
  role: Role;
  email: string;
}

export interface SignedRefresh {
  token: string;
  tokenHash: string;
  expiresAt: Date;
}

/**
 * The single place that talks to `@nestjs/jwt`. AuthService and JwtAuthGuard depend
 * on this, not on JwtService directly. Expiries are passed as **seconds** (numbers)
 * so we never hit jsonwebtoken's `StringValue` typing.
 */
@Injectable()
export class TokenService {
  constructor(
    private readonly jwt: JwtService,
    private readonly config: ConfigService
  ) {}

  signAccess(payload: AccessPayload): Promise<string> {
    return this.jwt.signAsync(payload, {
      secret: this.config.getOrThrow<string>('JWT_ACCESS_SECRET'),
      expiresIn: this.accessTtlSeconds(),
    });
  }

  async signRefresh(payload: AccessPayload): Promise<SignedRefresh> {
    const expiresIn = this.refreshTtlSeconds();
    const token = await this.jwt.signAsync(
      { ...payload, jti: randomUUID() },
      {
        secret: this.config.getOrThrow<string>('JWT_REFRESH_SECRET'),
        expiresIn,
      }
    );
    return {
      token,
      tokenHash: this.hash(token),
      expiresAt: new Date(Date.now() + expiresIn * 1000),
    };
  }

  verifyAccess(token: string): Promise<AccessPayload> {
    return this.jwt.verifyAsync<AccessPayload>(token, {
      secret: this.config.getOrThrow<string>('JWT_ACCESS_SECRET'),
    });
  }

  verifyRefresh(token: string): Promise<AccessPayload> {
    return this.jwt.verifyAsync<AccessPayload>(token, {
      secret: this.config.getOrThrow<string>('JWT_REFRESH_SECRET'),
    });
  }

  /** Deterministic hash stored server-side so refresh tokens can be revoked/rotated. */
  hash(token: string): string {
    return createHash('sha256').update(token).digest('hex');
  }

  accessTtlSeconds(): number {
    return this.ttlToSeconds(this.config.get<string>('JWT_ACCESS_TTL', '15m'));
  }

  private refreshTtlSeconds(): number {
    return this.ttlToSeconds(this.config.get<string>('JWT_REFRESH_TTL', '7d'));
  }

  private ttlToSeconds(ttl: string): number {
    const match = /^(\d+)([smhd])$/.exec(ttl);
    if (!match) return 900;
    const unitSeconds: Record<string, number> = {
      s: 1,
      m: 60,
      h: 3600,
      d: 86400,
    };
    return Number(match[1]) * (unitSeconds[match[2]] ?? 1);
  }
}
