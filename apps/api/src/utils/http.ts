import type { NextFunction, Request, Response } from 'express';
import type { ApiMeta } from '@netcore/shared';

export class AppError extends Error {
  public readonly statusCode: number;
  public readonly code: string;
  public readonly details?: unknown;

  constructor(statusCode: number, code: string, message: string, details?: unknown) {
    super(message);
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
  }
}

export function sendSuccess<T>(res: Response, data: T, statusCode = 200, meta?: ApiMeta): void {
  res.status(statusCode).json({
    ok: true,
    data,
    ...(meta ? { meta } : {}),
  });
}

export function sendError(
  res: Response,
  statusCode: number,
  code: string,
  message: string,
  details?: unknown,
): void {
  res.status(statusCode).json({
    ok: false,
    error: {
      code,
      message,
      ...(details !== undefined ? { details } : {}),
    },
  });
}

export function asyncHandler(
  fn: (req: Request, res: Response, next: NextFunction) => Promise<void> | void,
) {
  return (req: Request, res: Response, next: NextFunction) => {
    Promise.resolve(fn(req, res, next)).catch(next);
  };
}

export function getParam(value: string | string[] | undefined, name = 'id'): string {
  const resolved = Array.isArray(value) ? value[0] : value;
  if (!resolved) {
    throw new AppError(400, 'INVALID_PARAM', `Parámetro requerido faltante: ${name}`);
  }
  return resolved;
}
