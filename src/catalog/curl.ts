import type { TestTrace } from "@/schemas/catalog";

/** Quoted for a POSIX shell: 'it'\''s'. */
export function shellQuote(value: string): string {
  return `'${value.replace(/'/g, `'\\''`)}'`;
}

/** Headers the HTTP client adds by itself; curl adds its own. */
const SKIP = new Set(["host", "content-length", "accept-encoding", "connection", "user-agent"]);

/**
 * The backend request of a test run as a curl command. Secrets stay as the MCP server redacted
 * them ("[redacted]"): paste your own token in their place.
 */
export function curlCommand(trace: TestTrace): string | null {
  if (!trace.method || !trace.url) return null;
  const parts = [`curl -sS${trace.method !== "GET" ? ` -X ${trace.method}` : ""} ${shellQuote(trace.url)}`];
  for (const [name, value] of Object.entries(trace.request_headers ?? {})) {
    if (!SKIP.has(name.toLowerCase())) parts.push(`-H ${shellQuote(`${name}: ${value}`)}`);
  }
  if (trace.request_body) parts.push(`--data-raw ${shellQuote(trace.request_body)}`);
  if (trace.sse_events !== undefined) parts.push("-N"); // stream SSE as it arrives
  return parts.join(" \\\n  ");
}
