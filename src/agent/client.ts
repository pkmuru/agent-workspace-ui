import { Client } from "@langchain/langgraph-sdk";
import { config } from "@/config";
import type { EventLog, WireEvent } from "./eventLog";

export type GetAccessToken = () => Promise<string | undefined>;

export interface AgentClientOptions {
  getAccessToken: GetAccessToken;
  /** Receives every run stream event and a line per HTTP request (the inspector). */
  log?: EventLog;
  apiUrl?: string;
  /** Test seam: the fetch implementation the SDK uses. */
  fetch?: typeof fetch;
}

/**
 * LangGraph SDK client for the Agent Server.
 *
 * - Fetches a token before every request (MSAL renews it silently), so long
 *   sessions survive token expiry.
 * - Copies run stream events into the event log without changing them.
 */
export function createAgentClient({ getAccessToken, log, apiUrl = config.agentServerUrl, fetch: fetchImpl }: AgentClientOptions): Client {
  const client = new Client({
    apiUrl,
    // The SDK retries failed requests; keep it short so errors surface quickly.
    callerOptions: { maxRetries: 1, ...(fetchImpl ? { fetch: fetchImpl } : {}) },
    onRequest: async (url, init) => {
      const token = await getAccessToken();
      const headers = new Headers(init.headers);
      if (token) headers.set("Authorization", `Bearer ${token}`);
      log?.push({ event: "request", data: { method: init.method ?? "GET", path: `${url.pathname}${url.search}` } });
      return { ...init, headers };
    },
  });
  if (log) tapRunStreams(client, log);
  return client;
}

type EventStream = AsyncGenerator<WireEvent>;
type StreamMethod = (...args: unknown[]) => EventStream;

async function* tap(source: EventStream, log: EventLog): EventStream {
  for await (const part of source) {
    log.push({ event: part.event, data: part.data });
    yield part;
  }
}

/** Wraps runs.stream / runs.joinStream so each event is logged as it is consumed. */
function tapRunStreams(client: Client, log: EventLog) {
  const runs = client.runs as unknown as Record<"stream" | "joinStream", StreamMethod>;
  for (const name of ["stream", "joinStream"] as const) {
    const original = runs[name].bind(client.runs);
    runs[name] = (...args) => tap(original(...args), log);
  }
}
