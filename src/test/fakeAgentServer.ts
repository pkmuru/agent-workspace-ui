import sendEmailFlow from "./fixtures/send-email-flow.json";

/**
 * A fetch implementation that replays responses recorded from the reference Agent
 * Server (server/, `langgraph dev`). Each POST .../runs/stream returns the next
 * recorded SSE body; GET .../state returns the state recorded after it.
 *
 * Re-record with the script described in web/src/test/fixtures/README.md when the
 * server's behaviour changes.
 */
export interface RecordedFlow {
  thread: { thread_id: string } & Record<string, unknown>;
  assistant: { assistant_id: string } & Record<string, unknown>;
  steps: { stream: { contentLocation: string | null; body: string }; state: unknown }[];
}

export interface SeenRequest {
  method: string;
  path: string;
  headers: Headers;
  body: unknown;
}

export const flows = { sendEmail: sendEmailFlow as RecordedFlow };

const json = (value: unknown, status = 200) =>
  new Response(JSON.stringify(value), { status, headers: { "Content-Type": "application/json" } });

export function fakeAgentServer(flow: RecordedFlow) {
  const requests: SeenRequest[] = [];
  let step = -1;

  const fetchImpl = async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    const url = new URL(typeof input === "string" ? input : input instanceof URL ? input.href : input.url);
    const method = (init?.method ?? "GET").toUpperCase();
    const body = typeof init?.body === "string" ? JSON.parse(init.body) : undefined;
    requests.push({ method, path: url.pathname, headers: new Headers(init?.headers), body });
    const path = url.pathname;

    if (method === "POST" && path === "/threads") return json(flow.thread);
    if (method === "POST" && path.endsWith("/runs/stream")) {
      const recorded = flow.steps[++step]?.stream;
      if (!recorded) return json({ detail: "no more recorded runs" }, 500);
      const headers = new Headers({ "Content-Type": "text/event-stream" });
      if (recorded.contentLocation) headers.set("Content-Location", recorded.contentLocation);
      return new Response(recorded.body, { status: 200, headers });
    }
    if (method === "GET" && path.endsWith("/state")) {
      return json(step >= 0 ? flow.steps[step].state : { values: {}, next: [], tasks: [], checkpoint: null, metadata: {} });
    }
    if (method === "POST" && path.endsWith("/history")) return json(step >= 0 ? [flow.steps[step].state] : []);
    if (method === "GET" && /\/runs\/[^/]+$/.test(path)) {
      return json({ run_id: path.split("/").pop(), thread_id: flow.thread.thread_id, status: "success" });
    }
    return json({ detail: `not recorded: ${method} ${path}` }, 404);
  };

  return {
    fetch: fetchImpl as typeof fetch,
    requests,
    /** Requests that started a run, in order. */
    runRequests: () => requests.filter((r) => r.path.endsWith("/runs/stream")),
  };
}
