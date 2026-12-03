import { config } from "@/config";
import { type McpHealth, McpHealthSchema, type TestResponse, TestResponseSchema } from "@/features/catalog/spec/catalogSchema";

type GetToken = () => Promise<string | undefined>;

/** The MCP server could not be reached at all: down, wrong URL, or CORS refused this origin. */
export class McpUnreachableError extends Error {
  constructor(readonly url: string, cause: unknown) {
    super(`The MCP server at ${url} did not answer.`, { cause });
    this.name = "McpUnreachableError";
  }
}

/** The MCP server answered with something other than its JSON (e.g. 404: catalog.enabled is off). */
export class McpHttpError extends Error {
  constructor(readonly status: number, message: string) {
    super(message);
    this.name = "McpHttpError";
  }
}

export class McpNotConfiguredError extends Error {
  constructor() {
    super("mcpServerUrl is empty in src/config/api.config.ts.");
    this.name = "McpNotConfiguredError";
  }
}

async function mcpFetch(path: string, init: RequestInit, getToken?: GetToken): Promise<Response> {
  if (!config.mcpServerUrl) throw new McpNotConfiguredError();
  const headers = new Headers(init.headers);
  headers.set("Accept", "application/json");
  const token = getToken ? await getToken() : undefined;
  if (token) headers.set("Authorization", `Bearer ${token}`);
  try {
    return await fetch(`${config.mcpServerUrl}${path}`, { ...init, headers });
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError") throw error;
    throw new McpUnreachableError(config.mcpServerUrl, error);
  }
}

/** GET /health (anonymous): the server is up, and which catalog version it serves. */
export async function getMcpHealth(signal?: AbortSignal): Promise<McpHealth> {
  const response = await mcpFetch("/health", { signal });
  if (!response.ok) throw new McpHttpError(response.status, `${response.status} ${response.statusText}`.trim());
  return McpHealthSchema.parse(await response.json());
}

export interface TestOutcome {
  /** HTTP status of the test route: 200 for every run (see body.ok), 401, 403, 422. */
  status: number;
  body: TestResponse;
}

/**
 * POST /catalog/test: runs the tool once against the backend, really, as the signed-in user.
 * `tool` is the tool as the MCP server gets it (`served` of POST /api/catalog/tools/check), not
 * the draft: the MCP server refuses the fields only an author writes.
 * Resolves for 200, 401 and 422 (all JSON); rejects with McpUnreachableError, McpHttpError or
 * McpNotConfiguredError.
 */
export async function runCatalogTest(
  tool: Record<string, unknown>,
  args: Record<string, unknown>,
  getToken: GetToken,
  signal?: AbortSignal,
): Promise<TestOutcome> {
  const response = await mcpFetch(
    "/catalog/test",
    { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ tool, arguments: args }), signal },
    getToken,
  );
  let json: unknown;
  try {
    json = await response.json();
  } catch {
    throw new McpHttpError(
      response.status,
      response.status === 404
        ? "The MCP server has no /catalog/test route: set catalog.enabled: true in its config."
        : `${response.status} ${response.statusText}`.trim(),
    );
  }
  const parsed = TestResponseSchema.safeParse(json);
  if (!parsed.success) {
    const detail = (json as { detail?: unknown } | null)?.detail;
    throw new McpHttpError(response.status, typeof detail === "string" ? detail : `${response.status} ${response.statusText}`.trim());
  }
  return { status: response.status, body: parsed.data };
}
