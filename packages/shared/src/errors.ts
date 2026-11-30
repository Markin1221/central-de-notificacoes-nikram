export interface ApiOk<T> { ok: true; result: T }
export interface ApiErr { ok: false; error_code: number; description: string; parameters?: { retry_after?: number } }
export type ApiResponse<T> = ApiOk<T> | ApiErr;
