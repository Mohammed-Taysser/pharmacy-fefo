import {
  BadRequestException,
  ConflictException,
  HttpStatus,
  NotFoundException,
} from '@nestjs/common';

import { DomainException } from './domain.exception';
import { toProblemResponse } from './problem.filter';

describe('toProblemResponse', () => {
  it('passes a DomainException through with its code', () => {
    const { status, body } = toProblemResponse(
      new DomainException(
        HttpStatus.CONFLICT,
        'INSUFFICIENT_STOCK',
        'Not enough stock'
      )
    );
    expect(status).toBe(409);
    expect(body).toEqual({
      statusCode: 409,
      code: 'INSUFFICIENT_STOCK',
      message: 'Not enough stock',
    });
  });

  it('maps a plain Nest exception to a status-derived code', () => {
    const { status, body } = toProblemResponse(
      new NotFoundException('Product not found')
    );
    expect(status).toBe(404);
    expect(body).toEqual({
      statusCode: 404,
      code: 'NOT_FOUND',
      message: 'Product not found',
    });
  });

  it('folds class-validator array messages into VALIDATION_ERROR + details', () => {
    const { body } = toProblemResponse(
      new BadRequestException([
        'email must be an email',
        'name should not be empty',
      ])
    );
    expect(body).toEqual({
      statusCode: 400,
      code: 'VALIDATION_ERROR',
      message: 'Validation failed',
      details: ['email must be an email', 'name should not be empty'],
    });
  });

  it('maps a 409 ConflictException to CONFLICT', () => {
    expect(toProblemResponse(new ConflictException('dupe')).body.code).toBe(
      'CONFLICT'
    );
  });

  it('hides internals behind INTERNAL_ERROR for non-HTTP errors', () => {
    const { status, body } = toProblemResponse(new Error('db exploded'));
    expect(status).toBe(500);
    expect(body).toEqual({
      statusCode: 500,
      code: 'INTERNAL_ERROR',
      message: 'Internal server error',
    });
  });
});
