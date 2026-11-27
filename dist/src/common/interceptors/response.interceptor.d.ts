import { CallHandler, ExecutionContext, NestInterceptor } from '@nestjs/common';
import { Observable } from 'rxjs';
export interface ApiResponseEnvelope<T> {
    success: boolean;
    data: T;
    meta?: Record<string, unknown>;
    correlationId?: string;
    timestamp: string;
}
export declare class ResponseInterceptor<T> implements NestInterceptor<T, ApiResponseEnvelope<T>> {
    intercept(context: ExecutionContext, next: CallHandler<T>): Observable<ApiResponseEnvelope<T>>;
}
