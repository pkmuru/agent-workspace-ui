import { ApiError } from "@staat-app/api-client/http";
import { afterEach, describe, expect, it, vi } from "vitest";
import { deletePrompt, listPrompts, listRevisions, previewPrompt, publishPrompt, restoreRevision, savePrompt, unpublishPrompt } from "./promptsApi";

const token = async () => "token-abc";
const spec = { name: "workspace", template: "## Your tools\n{% for tool in tools %}- {{ tool.name }}\n{% endfor %}" };
const entry = {
  name: "workspace",
  draft: spec,
  published: null,
  state: "draft",
  updatedBy: "oid-1",
  updatedByName: "Anna Admin",
  updatedAt: "2026-12-01T10:00:00Z",
  publishedBy: null,
  publishedByName: null,
  publishedAt: null,
};
const revision = { version: 2, spec, publishedBy: "oid-1", publishedByName: "Anna Admin", publishedAt: "2026-12-01T11:00:00Z" };

const json = (value: unknown, status = 200) =>
  new Response(JSON.stringify(value), { status, headers: { "Content-Type": "application/json" } });

function stubFetch(...responses: Response[]) {
  const fetch = vi.fn(async (_url: string, _init?: RequestInit) => responses.shift()!);
  vi.stubGlobal("fetch", fetch);
  const call = (i: number) => {
    const [url, init] = fetch.mock.calls[i];
    return { url, method: init?.method ?? "GET", headers: new Headers(init?.headers), body: init?.body ? JSON.parse(String(init.body)) : undefined };
  };
  return { fetch, call };
}

afterEach(() => vi.unstubAllGlobals());

describe("prompts API client", () => {
  it("lists the templates with the built-in one and the fields", async () => {
    const list = { items: [entry], builtinTemplate: "## Your tools", fields: { tools: "Every tool the agents get." } };
    const { call } = stubFetch(json(list));
    expect(await listPrompts(token)).toEqual(list);
    expect(call(0).url).toMatch(/\/api\/prompts$/);
    expect(call(0).headers.get("Authorization")).toBe("Bearer token-abc");
  });

  it("reads a template the API stored without text as an empty one", async () => {
    stubFetch(json({ items: [{ ...entry, draft: { name: "workspace" } }], builtinTemplate: "", fields: {} }));
    expect((await listPrompts(token)).items[0].draft.template).toBe("");
  });

  it("saves the draft under the agent's id", async () => {
    const { call } = stubFetch(json(entry));
    expect(await savePrompt({ ...spec, name: "agent:one" }, token)).toEqual(entry);
    expect(call(0)).toMatchObject({ method: "PUT", body: { ...spec, name: "agent:one" } });
    expect(call(0).url).toMatch(/\/api\/prompts\/agent%3Aone$/);
  });

  it("publishes, unpublishes and deletes", async () => {
    const published = { ...entry, state: "published", published: spec, publishedBy: "oid-1", publishedByName: "Anna Admin", publishedAt: "2026-12-01T11:00:00Z" };
    const { call } = stubFetch(json(published), json(entry), new Response(null, { status: 204 }));
    expect(await publishPrompt("workspace", token)).toEqual(published);
    expect(call(0)).toMatchObject({ method: "POST" });
    expect(call(0).url).toMatch(/\/api\/prompts\/workspace\/publish$/);
    expect(await unpublishPrompt("workspace", token)).toEqual(entry);
    expect(call(1).url).toMatch(/\/api\/prompts\/workspace\/unpublish$/);
    await deletePrompt("workspace", token);
    expect(call(2)).toMatchObject({ method: "DELETE" });
    expect(call(2).url).toMatch(/\/api\/prompts\/workspace$/);
  });

  it("rejects a refused publish with the API's problems", async () => {
    stubFetch(json({ detail: [{ field: "template", message: "Line 2: 'tool.nam' is not a name a template may use." }] }, 422));
    const error = await publishPrompt("workspace", token).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ApiError);
    expect((error as ApiError).problems).toEqual([{ field: "template", message: "Line 2: 'tool.nam' is not a name a template may use." }]);
  });

  it("lists the revisions and restores one", async () => {
    const { call } = stubFetch(json({ items: [revision] }), json(entry));
    expect(await listRevisions("workspace", token)).toEqual([revision]);
    expect(call(0).url).toMatch(/\/api\/prompts\/workspace\/revisions$/);
    expect(await restoreRevision("workspace", 2, token)).toEqual(entry);
    expect(call(1)).toMatchObject({ method: "POST" });
    expect(call(1).url).toMatch(/\/api\/prompts\/workspace\/revisions\/2\/restore$/);
  });

  it("asks for the text of a template, for the agent's default skills", async () => {
    const answer = { text: "## Your tools\n- contacts_search\n", length: 31, limit: 30000, problems: [] };
    const { call } = stubFetch(json(answer));
    expect(await previewPrompt(spec.template, "workspace", token)).toEqual(answer);
    expect(call(0)).toMatchObject({ method: "POST", body: { template: spec.template, agentId: "workspace", skills: null } });
    expect(call(0).url).toMatch(/\/api\/prompts\/preview$/);
  });
});
