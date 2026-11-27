import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import { Request, Response } from 'express';
import { Prisma } from '@prisma/client';

@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly logger = new Logger(AllExceptionsFilter.name);

  catch(exception: unknown, host: ArgumentsHost): void {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();
    const request = ctx.getRequest<Request>();
    const correlationId =
      (request.headers['x-correlation-id'] as string | undefined) ?? 'unknown';

    let status = HttpStatus.INTERNAL_SERVER_ERROR;
    let message: string | string[] = 'An unexpected error occurred. Please try again.';
    let errorCode = 'INTERNAL_SERVER_ERROR';

    if (exception instanceof HttpException) {
      status = exception.getStatus();
      const resBody = exception.getResponse();
      if (typeof resBody === 'string') {
        message = resBody;
      } else if (typeof resBody === 'object' && resBody !== null) {
        const obj = resBody as Record<string, unknown>;
        message = (obj.message as string | string[]) ?? exception.message;
        errorCode = (obj.error as string) ?? HttpStatus[status] ?? 'HTTP_ERROR';
      }
    } else if (exception instanceof Prisma.PrismaClientKnownRequestError) {
      if (exception.code === 'P2002') {
        status = HttpStatus.CONFLICT;
        message = 'A record with this unique value already exists.';
        errorCode = 'CONFLICT';
      } else if (exception.code === 'P2025') {
        status = HttpStatus.NOT_FOUND;
        message = 'Requested resource was not found.';
        errorCode = 'NOT_FOUND';
      } else if (exception.code === 'P2003') {
        status = HttpStatus.BAD_REQUEST;
        message = 'Referenced entity does not exist or cannot be removed.';
        errorCode = 'BAD_REQUEST';
      }
    }

    if (status >= 500) {
      this.logger.error(
        {
          correlationId,
          method: request.method,
          path: request.url,
          err: exception instanceof Error ? exception.message : String(exception),
          stack:
            process.env.NODE_ENV !== 'production' && exception instanceof Error
              ? exception.stack
              : undefined,
        },
        'Unhandled server error',
      );
      if (process.env.NODE_ENV === 'production') {
        message = 'An internal error occurred. Please try again later.';
      }
    } else {
      this.logger.warn({
        correlationId,
        method: request.method,
        path: request.url,
        status,
        errorCode,
      });
    }

    response.status(status).json({
      success: false,
      statusCode: status,
      error: errorCode,
      message,
      correlationId,
      timestamp: new Date().toISOString(),
    });
  }
}
