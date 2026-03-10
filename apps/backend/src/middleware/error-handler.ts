import type { NextFunction, Request, Response } from "express";
import { ZodError } from "zod";

import { logger } from "../lib/logger";

interface ApiErrorResponse {
  message: string;
  details?: unknown;
}

export class AppError extends Error {
  public readonly statusCode: number;

  constructor(message: string, statusCode = 400) {
    super(message);
    this.statusCode = statusCode;
  }
}

export function notFoundHandler(req: Request, _res: Response, next: NextFunction): void {
  next(new AppError(`Route not found: ${req.method} ${req.path}`, 404));
}

export function errorHandler(err: unknown, _req: Request, res: Response, _next: NextFunction): void {
  void _next;

  if (err instanceof AppError) {
    const payload: ApiErrorResponse = { message: err.message };
    res.status(err.statusCode).json(payload);
    return;
  }

  if (err instanceof ZodError) {
    const payload: ApiErrorResponse = {
      message: "Validation error",
      details: err.flatten()
    };
    res.status(400).json(payload);
    return;
  }

  logger.error({ err }, "Unhandled error");

  const payload: ApiErrorResponse = {
    message: "Internal server error"
  };

  res.status(500).json(payload);
}
