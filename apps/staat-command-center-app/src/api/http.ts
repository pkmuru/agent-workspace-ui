import { apiFetch as fetchJson } from "@staat-app/api-client/http";
import { config } from "@/config";

/**
 * Calls our own API (agent-workspace-api) with its bearer token. 204 resolves to undefined.
 * ApiError, FieldProblem and errorFromResponse come from `@staat-app/api-client/http`.
 */
export function apiFetch<T>(
  path: string,
  getAccessToken: () => Promise<string | undefined>,
  init: RequestInit = {},
): Promise<T> {
  return fetchJson<T>(`${config.apiBaseUrl}${path}`, getAccessToken, init);
}
