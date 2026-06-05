import { randomBytes } from 'node:crypto';

import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { hash as argonHash } from '@node-rs/argon2';
import { Prisma, Role, UserStatus } from '@prisma/client';

import { TenantContextService } from '../../common/tenant-context/tenant-context.service';
import { TokenService } from '../../common/token/token.service';
import { PrismaService } from '../../infra/prisma/prisma.service';
import { AuthService, TokenBundle } from '../auth/auth.service';

import { AcceptInviteDto } from './dto/accept-invite.dto';
import { CreateInviteDto } from './dto/create-invite.dto';

/** Pending invites live 7 days (DOMAIN_MODEL.md → Invite.expiresAt). */
const INVITE_TTL_MS = 7 * 24 * 60 * 60 * 1000;

export interface InviteResult {
  id: string;
  email: string;
  role: Role;
  expiresAt: Date;
  /**
   * Raw single-use token. Until MailModule lands it is returned here so the admin
   * can deliver the accept link manually; only its hash is persisted server-side.
   */
  token: string;
}

export interface AcceptResult extends TokenBundle {
  /** Tenant slug — needed to log in again after this session. */
  tenantSlug: string;
}

@Injectable()
export class InvitesService {
  private readonly logger = new Logger(InvitesService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly tokens: TokenService,
    private readonly auth: AuthService,
    private readonly tenantContext: TenantContextService
  ) {}

  /** ADMIN-only. Issues a single-use invite scoped to the current tenant (from context). */
  async create(dto: CreateInviteDto): Promise<InviteResult> {
    // Multi-admin is reached by promoting an existing user, never by invite.
    if (dto.role === Role.ADMIN) {
      throw new BadRequestException(
        'Admins cannot be invited — promote an existing user instead'
      );
    }

    const existing = await this.prisma.scoped.user.findFirst({
      where: { email: dto.email },
    });
    if (existing) {
      throw new ConflictException('A user with this email already exists');
    }

    // Re-issuing supersedes any earlier unaccepted invite for the same email.
    await this.prisma.scoped.invite.deleteMany({
      where: { email: dto.email, acceptedAt: null },
    });

    // The extension injects tenantId at runtime, but create()'s static type still
    // requires it, so pass it explicitly from context (same value, idempotent).
    const tenantId = this.tenantContext.getTenantId()!;
    const token = randomBytes(32).toString('base64url');
    const invite = await this.prisma.scoped.invite.create({
      data: {
        tenantId,
        email: dto.email,
        role: dto.role,
        tokenHash: this.tokens.hash(token),
        expiresAt: new Date(Date.now() + INVITE_TTL_MS),
      },
    });

    // Once MailModule lands, deliver the accept link by email instead of returning the token.
    this.logger.log(`Invite issued for ${dto.email} (${dto.role})`);
    return {
      id: invite.id,
      email: invite.email,
      role: invite.role,
      expiresAt: invite.expiresAt,
      token,
    };
  }

  /** Public. Consumes the token, creates the user, and logs them straight in. */
  async accept(dto: AcceptInviteDto): Promise<AcceptResult> {
    // No tenant context on this public route — use the raw client and the
    // tenantId the invite itself carries.
    const invite = await this.prisma.invite.findUnique({
      where: { tokenHash: this.tokens.hash(dto.token) },
    });
    if (invite?.acceptedAt !== null || invite.expiresAt < new Date()) {
      throw new NotFoundException(
        'Invite is invalid, already used, or expired'
      );
    }

    const tenant = await this.prisma.tenant.findUnique({
      where: { id: invite.tenantId },
    });
    if (!tenant || tenant.status === 'SUSPENDED') {
      throw new NotFoundException(
        'Invite is invalid, already used, or expired'
      );
    }

    const passwordHash = await argonHash(dto.password);

    // Create the user and burn the invite atomically.
    let user: { id: string; tenantId: string; role: Role; email: string };
    try {
      user = await this.prisma.$transaction(async (tx) => {
        const created = await tx.user.create({
          data: {
            tenantId: invite.tenantId,
            email: invite.email,
            passwordHash,
            fullName: dto.fullName,
            role: invite.role,
            status: UserStatus.ACTIVE,
          },
        });
        await tx.invite.update({
          where: { id: invite.id },
          data: { acceptedAt: new Date() },
        });
        return created;
      });
    } catch (err) {
      if (
        err instanceof Prisma.PrismaClientKnownRequestError &&
        err.code === 'P2002'
      ) {
        throw new ConflictException('A user with this email already exists');
      }
      throw err;
    }

    const bundle = await this.auth.issueTokens({
      sub: user.id,
      tenantId: user.tenantId,
      role: user.role,
      email: user.email,
    });
    return { ...bundle, tenantSlug: tenant.slug };
  }
}
