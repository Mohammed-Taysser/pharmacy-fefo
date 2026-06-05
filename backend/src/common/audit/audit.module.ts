import { Global, Module } from '@nestjs/common';

import { AuditService } from './audit.service';

/** Global so any module can write audit entries (BR-29) without re-importing. */
@Global()
@Module({
  providers: [AuditService],
  exports: [AuditService],
})
export class AuditModule {}
