import type { NextFunction, Request, Response } from 'express';
import { Prisma } from '@prisma/client';
import { ZodError } from 'zod';
import { env } from '../config/env.js';
import { logger } from '../config/logger.js';
import { AppError, sendError } from '../utils/http.js';

export function errorHandler(
  err: unknown,
  _req: Request,
  res: Response,
  _next: NextFunction,
): void {
  if (err instanceof AppError) {
    sendError(res, err.statusCode, err.code, err.message, err.details);
    return;
  }

  if (err instanceof ZodError) {
    sendError(res, 400, 'VALIDATION_ERROR', 'Datos de entrada inválidos', err.flatten().fieldErrors);
    return;
  }

  if (err instanceof Prisma.PrismaClientKnownRequestError) {
    if (err.code === 'P2002') {
      sendError(res, 409, 'CONFLICT', 'Ya existe un registro con esos datos únicos', err.meta);
      return;
    }
    if (err.code === 'P2025') {
      sendError(res, 404, 'NOT_FOUND', 'El registro solicitado no existe');
      return;
    }
  }

  logger.error({ err }, 'Unhandled API error');
  const message =
    env.NODE_ENV === 'production'
      ? 'Error interno del servidor'
      : err instanceof Error
        ? err.message
        : 'Error desconocido';

  sendError(res, 500, 'INTERNAL_SERVER_ERROR', message);
}
