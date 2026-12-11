import { ApiError } from "@staat-app/api-client/http";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  classifyTools,
  deleteAgentDefaults,
  deleteSkill,
  getPublishedSkills,
  getRevision,
  getSkill,
  listAgentDefaults,
  listCatalogTools,
  listDeletedSkills,
  listRevisions,
  listSkills,
  publishSkill,
  restoreRevision,
  saveAgentDefaults,
  saveSkill,
  unpublishSkill,
} from "./skillsApi";

const token = async () => "token-abc";
const spec = { name: "contacts", description: "Find people.", instructions: "# Contacts", files: { "references/api.md": "# API" }, tools: ["contacts_search"] };
const summary = {
  name: "contacts",
  description: "Find people.",
  state: "draft",
  publishedRevision: null,
  tools: ["contacts_search"],
  updatedBy: "oid-1",
  updatedByName: "Anna Admin",
  updatedAt: "2026-11-27T10:00:00Z",
  publishedBy: null,
  publishedByName: null,
  publishedAt: null,
};
const entry = { ...summary, draft: spec, published: null };
const info = { version: 2, publishedBy: "oid-1", publishedByName: "Anna Admin", publishedAt: "2026-11-27T11:00:00Z" };
const agentRow = { agentId: "workspace", skills: ["contacts"], updatedBy: "oid-1", updatedByName: "Anna Admin", updatedAt: "2026-11-27T12:00:00Z" };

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

describe("skills API client", () => {
  it("lists skills and reads one", async () => {
    const { call } = stubFetch(json({ items: [summary] }), json(entry));
    expect(await listSkills(token)).toEqual([summary]);
    expect(call(0).url).toMatch(/\/api\/skills$/);
    expect(call(0).headers.get("Authorization")).toBe("Bearer token-abc");
    expect(await getSkill("contacts", token)).toEqual(entry);
    expect(call(1).url).toMatch(/\/api\/skills\/contacts$/);
  });

  it("lists deleted skills", async () => {
    const deleted = { name: "old-kyc", description: "KYC.", lastRevision: 3, publishedByName: "Anna Admin", publishedAt: "2026-11-27T11:00:00Z" };
    const { call } = stubFetch(json({ items: [deleted] }));
    expect(await listDeletedSkills(token)).toEqual([deleted]);
    expect(call(0).url).toMatch(/\/api\/skills\/deleted$/);
  });

  it("saves the draft with PUT and the spec as body", async () => {
    const { call } = stubFetch(json(entry));
    expect(await saveSkill(spec, token)).toEqual(entry);
    expect(call(0)).toMatchObject({ method: "PUT", body: spec });
    expect(call(0).url).toMatch(/\/api\/skills\/contacts$/);
    expect(call(0).headers.get("Content-Type")).toBe("application/json");
  });

  it("publishes, unpublishes and deletes (204)", async () => {
    const published = { ...entry, state: "published", publishedRevision: 1, published: spec, publishedBy: "oid-1", publishedByName: "Anna", publishedAt: "2026-11-27T11:00:00Z" };
    const { call } = stubFetch(json(published), json(entry), new Response(null, { status: 204 }));
    expect((await publishSkill("contacts", token)).publishedRevision).toBe(1);
    expect(call(0)).toMatchObject({ method: "POST" });
    expect(call(0).url).toMatch(/\/api\/skills\/contacts\/publish$/);
    await unpublishSkill("contacts", token);
    expect(call(1).url).toMatch(/\/api\/skills\/contacts\/unpublish$/);
    expect(await deleteSkill("contacts", token)).toBeUndefined();
    expect(call(2)).toMatchObject({ method: "DELETE" });
  });

  it("reads revisions and restores one", async () => {
    const { call } = stubFetch(json({ items: [info] }), json({ ...info, name: "contacts", bundle: spec }), json(entry));
    expect(await listRevisions("contacts", token)).toEqual([info]);
    expect(call(0).url).toMatch(/\/api\/skills\/contacts\/revisions$/);
    expect((await getRevision("contacts", 2, token)).bundle).toEqual(spec);
    expect(call(1).url).toMatch(/\/api\/skills\/contacts\/revisions\/2$/);
    await restoreRevision("contacts", 2, token);
    expect(call(2)).toMatchObject({ method: "POST" });
    expect(call(2).url).toMatch(/\/api\/skills\/contacts\/revisions\/2\/restore$/);
  });

  it("reads and changes agent defaults", async () => {
    const { call } = stubFetch(json({ items: [agentRow] }), json(agentRow), new Response(null, { status: 204 }));
    expect(await listAgentDefaults(token)).toEqual([agentRow]);
    expect(call(0).url).toMatch(/\/api\/skills\/agents$/);
    expect(await saveAgentDefaults("workspace", ["contacts"], token)).toEqual(agentRow);
    expect(call(1)).toMatchObject({ method: "PUT", body: { skills: ["contacts"] } });
    expect(call(1).url).toMatch(/\/api\/skills\/agents\/workspace$/);
    await deleteAgentDefaults("workspace", token);
    expect(call(2)).toMatchObject({ method: "DELETE" });
  });

  it("reads what an agent may load", async () => {
    const published = { version: "7", items: [{ name: "contacts", description: "Find people.", revision: 3 }], defaultSkills: ["contacts"] };
    const { call } = stubFetch(json(published));
    expect(await getPublishedSkills("workspace agent", token)).toEqual(published);
    expect(call(0).url).toMatch(/\/api\/skills\/published\?agentId=workspace\+agent$/);
  });

  it("lists the catalog's tools, from what is published or else the draft", async () => {
    const tool = (name: string, state: string, draft: object, published: object | null) =>
      ({ name, state, draft: { group: "x", ...draft }, published: published && { group: "x", ...published }, updatedBy: "oid-1" });
    // The API writes what the agent reads (the description with its sections); an older API sends none.
    const asRead = "Search people.\n\nDo not use this tool for:\nClients: use insights_get.";
    const { call } = stubFetch(json({ items: [
      { ...tool("contacts_search", "changed", { description: "New text", enabled: true }, { description: "Search people.", not_for: "Clients: use insights_get.", enabled: false }), agentDescription: asRead },
      tool("orders_get", "draft", { description: "Get one order." }, null),
    ] }));
    expect(await listCatalogTools(token)).toEqual([
      { name: "contacts_search", state: "changed", description: "Search people.", not_for: "Clients: use insights_get.", agentDescription: asRead, enabled: false },
      { name: "orders_get", state: "draft", description: "Get one order.", not_for: "", agentDescription: "Get one order.", enabled: true },
    ]);
    expect(call(0).url).toMatch(/\/api\/catalog\/tools$/);
  });

  it("asks the API how a skill's tools classify it", async () => {
    const answer = { actionType: "ACT", sensitivity: "Confidential", unknown: ["send_email"] };
    const { call } = stubFetch(json(answer));
    expect(await classifyTools(["orders_get", "send_email"], token)).toEqual(answer);
    expect(call(0)).toMatchObject({ method: "POST", body: { tools: ["orders_get", "send_email"] } });
    expect(call(0).url).toMatch(/\/api\/catalog\/classification$/);
  });

  it("rejects with the API's reason and problems", async () => {
    stubFetch(
      json({ detail: "Skill not found." }, 404),
      json({ detail: [{ field: "instructions", message: "is empty" }] }, 422),
      json({ detail: "Only catalog admins may change skills." }, 403),
    );
    await expect(getSkill("nope", token)).rejects.toMatchObject({ status: 404, message: "Skill not found." });
    const error = await publishSkill("contacts", token).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ApiError);
    expect((error as ApiError).problems).toEqual([{ field: "instructions", message: "is empty" }]);
    await expect(saveSkill(spec, token)).rejects.toMatchObject({ status: 403, message: "Only catalog admins may change skills." });
  });

  it("rejects an answer of the wrong shape", async () => {
    stubFetch(json({ items: [{ name: "x" }] }));
    await expect(listSkills(token)).rejects.toThrow();
  });
});
