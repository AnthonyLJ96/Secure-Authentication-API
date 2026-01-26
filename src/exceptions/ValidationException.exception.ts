import { HttpException, HttpStatus } from '@nestjs/common';

export interface ValidationError {
  field: string;
  value: any;
  message: string;
  constraints: string[];
}

export interface ValidationErrorResponse {
  success: false;
  statusCode: HttpStatus.UNPROCESSABLE_ENTITY;
  message: string;
  errors: ValidationError[];
  timestamp: string;
  path?: string;
}

export class ValidationException extends HttpException {
  constructor(errors: ValidationError[], message: string, path?: string) {
    const response: ValidationErrorResponse = {
      success: false,
      statusCode: HttpStatus.UNPROCESSABLE_ENTITY,
      message,
      errors,
      timestamp: new Date().toISOString(),
      ...(path && { path }),
    };

    super(response, HttpStatus.UNPROCESSABLE_ENTITY);
  }
}
