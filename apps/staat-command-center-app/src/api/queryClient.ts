import { queryRetry } from "@staat-app/api-client/queryRetry";
import { QueryClient } from "@tanstack/react-query";

/** Server data shared by the whole app: projects, conversations, assistants, people search. */
export const queryClient = new QueryClient({
  defaultOptions: {
    queries: { retry: queryRetry, staleTime: 30_000 },
  },
});
