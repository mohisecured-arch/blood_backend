import {
  CallHandler,
  ExecutionContext,
  Injectable,
  NestInterceptor,
  StreamableFile,
} from '@nestjs/common';
import { Request } from 'express';
import { Observable } from 'rxjs';
import { map } from 'rxjs/operators';

export interface ApiResponseEnvelope<T> {
  success: boolean;
  data: T;
  meta?: Record<string, unknown>;
  correlationId?: string;
  timestamp: string;
}

@Injectable()
export class ResponseInterceptor<T>
  implements NestInterceptor<T, ApiResponseEnvelope<T>>
{
  intercept(
    context: ExecutionContext,
    next: CallHandler<T>,
  ): Observable<ApiResponseEnvelope<T>> {
    const req = context.switchToHttp().getRequest<Request>();
    const correlationId = req.headers['x-correlation-id'] as string | undefined;

    return next.handle().pipe(
      map((payload: unknown) => {
        if (payload instanceof StreamableFile) {
          return payload as unknown as ApiResponseEnvelope<T>;
        }
        if (
          payload &&
          typeof payload === 'object' &&
          'items' in payload &&
          'meta' in payload
        ) {
          const paged = payload as { items: T; meta: Record<string, unknown> };
          return {
            success: true,
            data: paged.items,
            meta: paged.meta,
            correlationId,
            timestamp: new Date().toISOString(),
          };
        }
        return {
          success: true,
          data: payload as T,
          correlationId,
          timestamp: new Date().toISOString(),
        };
      }),
    );
  }
}
