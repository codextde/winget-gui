import { AppError, ErrorCode } from './api';

const POINTLESS_TO_RETRY: ReadonlySet<ErrorCode> = new Set<ErrorCode>([
  'no_installer',
  'already_installed',
  'newer_installed',
  'blocked_by_policy',
  'not_found',
  'not_supported',
]);

export function canRetry(error: AppError | null): boolean {
  return !error || !POINTLESS_TO_RETRY.has(error.code);
}

export function toAppError(reason: unknown): AppError {
  if (isAppError(reason)) return reason;
  return { code: 'unknown', detail: reason instanceof Error ? reason.message : String(reason) };
}

function isAppError(reason: unknown): reason is AppError {
  return (
    typeof reason === 'object' &&
    reason !== null &&
    'code' in reason &&
    typeof reason.code === 'string' &&
    'detail' in reason
  );
}
