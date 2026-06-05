import { Injectable, UnauthorizedException } from '@nestjs/common';
import { hash as argonHash, verify as argonVerify } from '@node-rs/argon2';
import { Role } from '@prisma/client';

import { AccessPayload, TokenService } from '../../common/token/token.service';
import { PrismaService } from '../../infra/prisma/prisma.service';

import { LoginDto } from './dto/login.dto';
import { SignupDto } from './dto/signup.dto';

export interface TokenBundle {
  accessToken: string;
  refreshToken: string;
  /** Access-token lifetime in seconds. */
  expiresIn: number;
}

export interface SignupResult extends TokenBundle {
  /** The generated tenant slug — the user needs it to log in afterwards. */
  tenantSlug: string;
}

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly tokens: TokenService
  ) {}

  /** Self-service: creates a tenant + its first ADMIN user. Same email may admin several pharmacies. */
  async signup(dto: SignupDto): Promise<SignupResult> {
    const passwordHash = await argonHash(dto.password);
    const slug = await this.uniqueSlug(dto.pharmacyName);

    const user = await this.prisma.$transaction(async (tx) => {
      const tenant = await tx.tenant.create({
        data: { name: dto.pharmacyName, slug },
      });
      return tx.user.create({
        data: {
          tenantId: tenant.id,
          email: dto.email,
          passwordHash,
          fullName: dto.fullName,
          role: Role.ADMIN,
          status: 'ACTIVE',
        },
      });
    });

    const bundle = await this.issueTokens({
      sub: user.id,
      tenantId: user.tenantId,
      role: user.role,
      email: user.email,
    });
    return { ...bundle, tenantSlug: slug };
  }

  async login(dto: LoginDto): Promise<TokenBundle> {
    const tenant = await this.prisma.tenant.findUnique({
      where: { slug: dto.tenantSlug },
    });
    // Generic failures — never leak whether the tenant or the user exists.
    if (!tenant || tenant.status === 'SUSPENDED') {
      throw new UnauthorizedException('Invalid credentials');
    }

    const user = await this.prisma.user.findUnique({
      where: { tenantId_email: { tenantId: tenant.id, email: dto.email } },
    });
    if (!user || user.status === 'DISABLED') {
      throw new UnauthorizedException('Invalid credentials');
    }

    const valid = await argonVerify(user.passwordHash, dto.password);
    if (!valid) throw new UnauthorizedException('Invalid credentials');

    return this.issueTokens({
      sub: user.id,
      tenantId: user.tenantId,
      role: user.role,
      email: user.email,
    });
  }

  /** Verifies + rotates the refresh token (revokes the old, issues a new pair). */
  async refresh(refreshToken: string): Promise<TokenBundle> {
    let payload: AccessPayload;
    try {
      payload = await this.tokens.verifyRefresh(refreshToken);
    } catch {
      throw new UnauthorizedException('Invalid refresh token');
    }

    const stored = await this.prisma.refreshToken.findUnique({
      where: { tokenHash: this.tokens.hash(refreshToken) },
    });
    if (!stored || stored.revokedAt !== null || stored.expiresAt < new Date()) {
      throw new UnauthorizedException('Refresh token expired or revoked');
    }

    await this.prisma.refreshToken.update({
      where: { id: stored.id },
      data: { revokedAt: new Date() },
    });

    return this.issueTokens({
      sub: payload.sub,
      tenantId: payload.tenantId,
      role: payload.role,
      email: payload.email,
    });
  }

  async logout(refreshToken: string): Promise<void> {
    await this.prisma.refreshToken.updateMany({
      where: { tokenHash: this.tokens.hash(refreshToken), revokedAt: null },
      data: { revokedAt: new Date() },
    });
  }

  /** Full profile of the current user — looked up by id from the token context. */
  async me(userId: string) {
    const user = await this.prisma.scoped.user.findUnique({
      where: { id: userId },
      omit: { passwordHash: true },
    });
    if (!user) throw new UnauthorizedException('User no longer exists');
    return user;
  }

  /** Signs a token pair and records the refresh token. Reused by invite acceptance. */
  async issueTokens(payload: AccessPayload): Promise<TokenBundle> {
    const accessToken = await this.tokens.signAccess(payload);
    const refresh = await this.tokens.signRefresh(payload);

    await this.prisma.refreshToken.create({
      data: {
        tenantId: payload.tenantId,
        userId: payload.sub,
        tokenHash: refresh.tokenHash,
        expiresAt: refresh.expiresAt,
      },
    });

    return {
      accessToken,
      refreshToken: refresh.token,
      expiresIn: this.tokens.accessTtlSeconds(),
    };
  }

  private async uniqueSlug(name: string): Promise<string> {
    const base =
      name
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '')
        .slice(0, 40) || 'pharmacy';
    let slug = base;
    let suffix = 1;
    while (await this.prisma.tenant.findUnique({ where: { slug } })) {
      slug = `${base}-${suffix++}`;
    }
    return slug;
  }
}
