import { QueryClient } from "@tanstack/react-query";

/** One more try for network and server (5xx) errors; a 4xx won't change on retry. */
function retry(failureCount: number, error: unknown): boolean {
  const status = (error as { status?: unknown } | null)?.status;
  return failureCount < 1 && !(typeof status === "number" && status < 500);
}

/** Server data shared by the whole app: projects, conversations, assistants, people search. */
export const queryClient = new QueryClient({
  defaultOptions: {
    queries: { retry, staleTime: 30_000 },
  },
});
