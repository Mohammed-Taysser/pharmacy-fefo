import { Module } from '@nestjs/common';

import { AuditController } from './audit.controller';

/** Read API over the audit log; AuditService comes from the global AuditModule. */
@Module({
  controllers: [AuditController],
})
export class AuditReadModule {}
