import { describe, expect, it, vi } from "vitest";
import { createAgentClient } from "./client";
import { EventLog } from "./eventLog";

const ok = (body: unknown) => new Response(JSON.stringify(body), { status: 200, headers: { "Content-Type": "application/json" } });

describe("createAgentClient", () => {
  it("fetches a fresh token for every request", async () => {
    const tokens = ["t1", "t2"];
    const getAccessToken = vi.fn(async () => tokens.shift());
    const fetchMock = vi.fn(async () => ok([]));
    const client = createAgentClient({ getAccessToken, apiUrl: "http://agent.test", fetch: fetchMock as unknown as typeof fetch });

    await client.assistants.search({ limit: 5 });
    await client.threads.search({ limit: 5 });

    const auth = fetchMock.mock.calls.map((c) => new Headers((c as unknown as [string, RequestInit])[1].headers).get("Authorization"));
    expect(auth).toEqual(["Bearer t1", "Bearer t2"]);
    expect(String((fetchMock.mock.calls[0] as unknown as [URL])[0])).toBe("http://agent.test/assistants/search");
  });

  it("sends no Authorization header when sign-in is disabled", async () => {
    const fetchMock = vi.fn(async () => ok([]));
    const client = createAgentClient({ getAccessToken: async () => undefined, apiUrl: "http://agent.test", fetch: fetchMock as unknown as typeof fetch });
    await client.assistants.search();
    const init = (fetchMock.mock.calls[0] as unknown as [string, RequestInit])[1];
    expect(new Headers(init.headers).has("Authorization")).toBe(false);
  });

  it("logs requests and run stream events without changing them", async () => {
    const sse = 'event: metadata\ndata: {"run_id":"r1"}\n\nevent: values\ndata: {"messages":[]}\n\n';
    const fetchMock = vi.fn(async () => new Response(sse, { status: 200, headers: { "Content-Type": "text/event-stream" } }));
    const log = new EventLog();
    const client = createAgentClient({ getAccessToken: async () => "t", log, apiUrl: "http://agent.test", fetch: fetchMock as unknown as typeof fetch });

    const seen: string[] = [];
    for await (const part of client.runs.stream("th-1", "agent", { input: {} })) seen.push(part.event);

    expect(seen).toEqual(["metadata", "values"]);
    const logged = log.getSnapshot();
    expect(logged.map((e) => e.event.event)).toEqual(["request", "metadata", "values"]);
    expect(logged[0].event.data).toEqual({ method: "POST", path: "/threads/th-1/runs/stream" });
    expect(logged[2].runId).toBe("r1");
  });
});
