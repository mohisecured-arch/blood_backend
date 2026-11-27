export declare class PaginationQueryDto {
    page?: number;
    limit?: number;
}
export interface PaginationMeta {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
    hasNext: boolean;
    hasPrev: boolean;
}
export declare function buildPaginationMeta(page: number, limit: number, total: number): PaginationMeta;
