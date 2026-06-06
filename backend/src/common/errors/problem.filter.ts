import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import { HttpAdapterHost } from '@nestjs/core';

import { ProblemBody } from './domain.exception';

const STATUS_CODE: Record<number, string> = {
  [HttpStatus.BAD_REQUEST]: 'BAD_REQUEST',
  [HttpStatus.UNAUTHORIZED]: 'UNAUTHORIZED',
  [HttpStatus.FORBIDDEN]: 'FORBIDDEN',
  [HttpStatus.NOT_FOUND]: 'NOT_FOUND',
  [HttpStatus.CONFLICT]: 'CONFLICT',
  [HttpStatus.UNPROCESSABLE_ENTITY]: 'UNPROCESSABLE_ENTITY',
  [HttpStatus.TOO_MANY_REQUESTS]: 'RATE_LIMITED',
};

function statusToCode(status: number): string {
  return STATUS_CODE[status] ?? (status >= 500 ? 'INTERNAL_ERROR' : 'ERROR');
}

/** A DomainException response is already `{ statusCode, code, message }`. */
function isProblemBody(value: unknown): value is ProblemBody {
  return (
    typeof value === 'object' &&
    value !== null &&
    'code' in value &&
    'message' in value
  );
}

/** Normalises any thrown value into a problem-shape body (docs §6 / API.md). */
export function toProblemResponse(exception: unknown): {
  status: number;
  body: ProblemBody;
} {
  if (!(exception instanceof HttpException)) {
    return {
      status: HttpStatus.INTERNAL_SERVER_ERROR,
      body: {
        statusCode: HttpStatus.INTERNAL_SERVER_ERROR,
        code: 'INTERNAL_ERROR',
        message: 'Internal server error',
      },
    };
  }

  const status = exception.getStatus();
  const response = exception.getResponse();

  if (isProblemBody(response)) {
    return { status, body: { ...response, statusCode: status } };
  }

  if (typeof response === 'string') {
    return {
      status,
      body: {
        statusCode: status,
        code: statusToCode(status),
        message: response,
      },
    };
  }

  // Nest's default object shape: `{ statusCode, message, error }` (message may be string[]).
  const message = (response as { message?: unknown }).message;
  if (Array.isArray(message)) {
    return {
      status,
      body: {
        statusCode: status,
        code: 'VALIDATION_ERROR',
        message: 'Validation failed',
        details: message,
      },
    };
  }
  return {
    status,
    body: {
      statusCode: status,
      code: statusToCode(status),
      message: typeof message === 'string' ? message : exception.message,
    },
  };
}

/** Global filter: every error leaves the API as `{ statusCode, code, message, details? }`. */
@Catch()
export class ProblemExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(ProblemExceptionFilter.name);

  constructor(private readonly httpAdapterHost: HttpAdapterHost) {}

  catch(exception: unknown, host: ArgumentsHost): void {
    const { httpAdapter } = this.httpAdapterHost;
    const { status, body } = toProblemResponse(exception);

    if (status >= HttpStatus.INTERNAL_SERVER_ERROR) {
      // Log the real error server-side; never leak internals to the client.
      this.logger.error(exception);
    }

    httpAdapter.reply(host.switchToHttp().getResponse(), body, status);
  }
}
