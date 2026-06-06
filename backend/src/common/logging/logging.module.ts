import { randomUUID } from 'node:crypto';

import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { LoggerModule } from 'nestjs-pino';

interface RequestWithUser {
  headers: Record<string, string | string[] | undefined>;
  user?: { tenantId?: string };
}

/**
 * Structured logging (pino) with a per-request id + tenantId (CLAUDE §6). The
 * Authorization header is redacted; bodies are not logged, so no PII/secrets leak.
 */
@Module({
  imports: [
    LoggerModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => {
        const env = config.get<string>('NODE_ENV');
        const usePretty = env === 'development';
        let level = 'info';
        if (env === 'test') level = 'silent';
        else if (usePretty) level = 'debug';
        return {
          pinoHttp: {
            level,
            genReqId: (req, res) => {
              const existing = req.headers['x-request-id'];
              const id =
                (Array.isArray(existing) ? existing[0] : existing) ??
                randomUUID();
              res.setHeader('x-request-id', id);
              return id;
            },
            customProps: (req) => ({
              tenantId: (req as unknown as RequestWithUser).user?.tenantId,
            }),
            redact: ['req.headers.authorization', 'req.headers.cookie'],
            transport: usePretty
              ? { target: 'pino-pretty', options: { singleLine: true } }
              : undefined,
          },
        };
      },
    }),
  ],
})
export class LoggingModule {}
