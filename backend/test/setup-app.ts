import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';

import { AppModule } from '../src/app.module';
import { tenantContextMiddleware } from '../src/common/tenant-context/tenant-context.middleware';
import { TenantContextService } from '../src/common/tenant-context/tenant-context.service';

/** Boots the real AppModule with the same global pipes/middleware as main.ts. */
export async function createTestApp(): Promise<INestApplication> {
  const moduleRef = await Test.createTestingModule({
    imports: [AppModule],
  }).compile();

  const app = moduleRef.createNestApplication({ bufferLogs: false });
  // Must mirror main.ts: open the tenant ALS context before the guards run,
  // otherwise prisma.scoped falls through unscoped and tenants are not isolated.
  app.use(tenantContextMiddleware(app.get(TenantContextService)));
  app.setGlobalPrefix('api/v1', { exclude: ['health'] });
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    })
  );
  await app.init();
  return app;
}

let counter = 0;

export interface TenantSession {
  token: string;
  tenantSlug: string;
  email: string;
}

/** Creates a fresh tenant + ADMIN and returns an access token (natural isolation). */
export async function signupTenant(
  app: INestApplication
): Promise<TenantSession> {
  counter += 1;
  const email = `e2e-${counter}-${Math.floor(performance.now())}@example.com`;
  const res = await request(app.getHttpServer())
    .post('/api/v1/auth/signup')
    .send({
      pharmacyName: `E2E Pharmacy ${counter}`,
      fullName: 'E2E User',
      email,
      // eslint-disable-next-line sonarjs/no-hardcoded-passwords -- deterministic credential for e2e signups
      password: 'password123',
    })
    .expect(201);
  return {
    token: res.body.accessToken,
    tenantSlug: res.body.tenantSlug,
    email,
  };
}
