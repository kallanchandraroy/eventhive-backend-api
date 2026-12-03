import type { RequestHandler } from 'express';
import type { ZodError, ZodType } from 'zod';
import { AppError, type FieldError } from '../utils/AppError';

type Source = 'body' | 'params' | 'query';

function formatIssues(error: ZodError): FieldError[] {
  return error.issues.map((issue) => {
    const field = issue.path.map(String).join('.') || 'body';
    let message = issue.message;

    if (issue.code === 'invalid_type') {
      const expected = (issue as { expected?: string }).expected;
      if (/undefined/.test(issue.message)) {
        message = 'Is required';
      } else if (expected === 'string' || expected === 'number') {
        message = `Must be a ${expected}`;
      } else {
        message = 'Invalid value';
      }
    }
    return { field, message };
  });
}

export const validate =
  (schema: ZodType, source: Source = 'body'): RequestHandler =>
  (req, _res, next) => {
    const input = source === 'body' ? (req.body ?? {}) : req[source];
    const result = schema.safeParse(input);

    if (!result.success) {
      throw new AppError(400, 'Validation Error', formatIssues(result.error));
    }

    if (source === 'body') {
      req.body = result.data;
    }
    next();
  };
