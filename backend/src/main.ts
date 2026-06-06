import 'reflect-metadata';

import { Logger, ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import helmet from 'helmet';
import { Logger as PinoLogger } from 'nestjs-pino';

import { AppModule } from './app.module';
import { tenantContextMiddleware } from './common/tenant-context/tenant-context.middleware';
import { TenantContextService } from './common/tenant-context/tenant-context.service';

async function bootstrap(): Promise<void> {
  const app = await NestFactory.create(AppModule, { bufferLogs: true });
  // Route all framework + app logs through pino (structured, requestId + tenantId).
  app.useLogger(app.get(PinoLogger));
  const config = app.get(ConfigService);

  app.use(helmet());
  app.enableCors();
  // Open the per-request tenant context (before guards) for the whole pipeline.
  app.use(tenantContextMiddleware(app.get(TenantContextService)));
  // Health stays at /health for uptime probes; everything else under /api/v1.
  app.setGlobalPrefix('api/v1', { exclude: ['health'] });
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    })
  );
  app.enableShutdownHooks();

  const swaggerConfig = new DocumentBuilder()
    .setTitle('pharmacy-fefo API')
    .setDescription('Multi-tenant pharmacy stock & dispensing (FEFO)')
    .setVersion('0.1.0')
    .addBearerAuth()
    .build();
  SwaggerModule.setup(
    'docs',
    app,
    SwaggerModule.createDocument(app, swaggerConfig)
  );

  const port = config.get<number>('PORT', 3000);
  await app.listen(port);
  Logger.log(
    `API running on http://localhost:${port} (Swagger: /docs)`,
    'Bootstrap'
  );
}

void bootstrap();
