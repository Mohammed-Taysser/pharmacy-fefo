import {
  CallHandler,
  ConflictException,
  ExecutionContext,
  Inject,
  Injectable,
  NestInterceptor,
} from '@nestjs/common';
import Redis from 'ioredis';
import { from, Observable, of, throwError } from 'rxjs';
import { catchError, map, mergeMap } from 'rxjs/operators';

import { REDIS_CLIENT } from '../../infra/redis/redis.constants';
import { TenantContextService } from '../tenant-context/tenant-context.service';

const PENDING = '__PENDING__';
const TTL_SECONDS = 24 * 60 * 60;

/**
 * Makes a mutating route safe to retry: the first request with a given
 * `Idempotency-Key` runs and its response is cached; identical retries replay
 * that response instead of re-applying the mutation (API.md). No header → no-op.
 */
@Injectable()
export class IdempotencyInterceptor implements NestInterceptor {
  constructor(
    @Inject(REDIS_CLIENT) private readonly redis: Redis,
    private readonly tenant: TenantContextService
  ) {}

  async intercept(
    context: ExecutionContext,
    next: CallHandler
  ): Promise<Observable<unknown>> {
    const req = context.switchToHttp().getRequest<{
      headers: Record<string, string | string[] | undefined>;
    }>();
    const header = req.headers['idempotency-key'];
    const key = Array.isArray(header) ? header[0] : header;
    if (!key) return next.handle();

    const tenantId = this.tenant.getTenantId() ?? 'public';
    const redisKey = `idem:${tenantId}:${key}`;

    // Atomically claim the key; null means it already exists.
    const claimed = await this.redis.set(
      redisKey,
      PENDING,
      'EX',
      TTL_SECONDS,
      'NX'
    );
    if (claimed === null) {
      const stored = await this.redis.get(redisKey);
      if (stored === null || stored === PENDING) {
        throw new ConflictException(
          'A request with this Idempotency-Key is still in progress'
        );
      }
      context
        .switchToHttp()
        .getResponse<{ setHeader(k: string, v: string): void }>()
        .setHeader('Idempotent-Replay', 'true');
      return of(JSON.parse(stored));
    }

    // First run: cache the result, or release the claim so a retry can proceed.
    return next.handle().pipe(
      mergeMap((result) =>
        from(
          this.redis.set(redisKey, JSON.stringify(result), 'EX', TTL_SECONDS)
        ).pipe(map(() => result))
      ),
      catchError((err: unknown) =>
        from(this.redis.del(redisKey)).pipe(
          mergeMap(() => throwError(() => err))
        )
      )
    );
  }
}
