/**
 * TanStack Query's `retry` option for our APIs: one more try for network and server (5xx)
 * errors; a 4xx won't change on retry.
 */
export function queryRetry(failureCount: number, error: unknown): boolean {
  const status = (error as { status?: unknown } | null)?.status;
  return failureCount < 1 && !(typeof status === "number" && status < 500);
}
