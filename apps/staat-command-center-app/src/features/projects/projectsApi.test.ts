import { ApiError } from "@staat-app/api-client/http";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createProject, deleteProject, listProjects, renameProject, setThreadProject } from "./projectsApi";

const token = async () => "token-abc";
const project = { id: "p1", name: "Retail", createdAt: "2026-11-25T10:00:00Z", updatedAt: "2026-11-25T10:00:00Z", threadIds: ["t1"] };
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

describe("projects API client", () => {
  it("lists the caller's projects with the bearer token", async () => {
    const { call } = stubFetch(json({ items: [project] }));
    expect(await listProjects(token)).toEqual([project]);
    expect(call(0).url).toMatch(/\/api\/projects$/);
    expect(call(0).headers.get("Authorization")).toBe("Bearer token-abc");
  });

  it("creates and renames with a JSON body", async () => {
    const { call } = stubFetch(json(project, 201), json({ ...project, name: "Retail EMEA" }));
    expect(await createProject("Retail", token)).toEqual(project);
    expect(call(0)).toMatchObject({ method: "POST", body: { name: "Retail" } });
    expect(call(0).headers.get("Content-Type")).toBe("application/json");
    expect((await renameProject("p1", "Retail EMEA", token)).name).toBe("Retail EMEA");
    expect(call(1)).toMatchObject({ method: "PATCH", body: { name: "Retail EMEA" } });
    expect(call(1).url).toMatch(/\/api\/projects\/p1$/);
  });

  it("moves a chat, takes it out, and deletes a project (204, no body)", async () => {
    const { call } = stubFetch(new Response(null, { status: 204 }), new Response(null, { status: 204 }), new Response(null, { status: 204 }));
    await expect(setThreadProject("thread/1", "p1", token)).resolves.toBeUndefined();
    expect(call(0)).toMatchObject({ method: "PUT", body: { projectId: "p1" } });
    expect(call(0).url).toMatch(/\/api\/threads\/thread%2F1\/project$/);
    await setThreadProject("thread/1", null, token);
    expect(call(1).body).toEqual({ projectId: null });
    await expect(deleteProject("p1", token)).resolves.toBeUndefined();
    expect(call(2)).toMatchObject({ method: "DELETE" });
  });

  it("rejects with the server's message", async () => {
    stubFetch(json({ detail: "You already have a project with this name." }, 409));
    const error = await createProject("Retail", token).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({ status: 409, message: "You already have a project with this name." });
  });

  it("falls back to the status line when the error has no detail", async () => {
    stubFetch(new Response("upstream down", { status: 502, statusText: "Bad Gateway" }));
    await expect(listProjects(token)).rejects.toThrow("502 Bad Gateway");
  });
});
