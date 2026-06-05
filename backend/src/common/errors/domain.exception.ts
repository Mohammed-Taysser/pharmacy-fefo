import { HttpException, HttpStatus } from '@nestjs/common';

/** Problem-shape error body (docs §6 / API.md). The global error model is finalised in Phase 9. */
export interface ProblemBody {
  statusCode: number;
  code: string;
  message: string;
  details?: unknown;
}

/**
 * An HttpException that carries a machine-readable `code` (e.g. `INSUFFICIENT_STOCK`)
 * in a problem-shape body, so API consumers can branch on the failure reason.
 */
export class DomainException extends HttpException {
  constructor(
    status: HttpStatus,
    code: string,
    message: string,
    details?: unknown
  ) {
    const body: ProblemBody = { statusCode: status, code, message };
    if (details !== undefined) body.details = details;
    super(body, status);
  }
}
