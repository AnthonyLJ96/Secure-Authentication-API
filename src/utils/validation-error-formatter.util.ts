import { ValidationError } from '@nestjs/common';
import { ValidationException } from '../exceptions/ValidationException.exception';

export default class ValidationErrorFormatter {
  static format(validationErrors: ValidationError[]): ValidationException {
    const firstError =
      Object.values(validationErrors[0]?.constraints || {})[0] ||
      'Validation failed';

    const errors = validationErrors.map((error) => ({
      field: error.property,
      value: error.value,
      message: Object.values(error.constraints || {})[0] || 'Validation failed',
      constraints: Object.keys(error.constraints || {}),
    }));

    return new ValidationException(errors, firstError);
  }
}
