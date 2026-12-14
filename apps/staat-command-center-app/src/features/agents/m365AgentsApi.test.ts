import { ApiError } from "@staat-app/api-client/http";
import { afterEach, describe, expect, it, vi } from "vitest";
import { listM365Agents } from "./m365AgentsApi";

const token = async () => "token-abc";
const json = (value: unknown, status = 200) =>
  new Response(JSON.stringify(value), { status, headers: { "Content-Type": "application/json" } });

function stubFetch(response: Response) {
  const fetch = vi.fn(async (_url: string, _init?: RequestInit) => response);
  vi.stubGlobal("fetch", fetch);
  return fetch;
}

afterEach(() => vi.unstubAllGlobals());

describe("Microsoft 365 agents API client", () => {
  it("lists the agents with the user's token", async () => {
    const agents = [
      { id: "bizchat-as-gpt-scenario", name: "Microsoft 365 Copilot", provider: "Microsoft" },
      { id: "T_123", name: "HR Assistant", provider: null, description: null },
    ];
    const fetch = stubFetch(json({ items: agents }));
    expect(await listM365Agents(token)).toEqual(agents);
    const [url, init] = fetch.mock.calls[0];
    expect(url).toMatch(/\/api\/m365-agents$/);
    expect(new Headers(init?.headers).get("Authorization")).toBe("Bearer token-abc");
  });

  it("rejects with the API's status and reason", async () => {
    stubFetch(json({ detail: "Microsoft 365 took too long to answer." }, 504));
    const error = await listM365Agents(token).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({ status: 504, message: "Microsoft 365 took too long to answer." });
  });
});
