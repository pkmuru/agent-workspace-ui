import { describe, expect, it } from "vitest";
import { emptyCatalogRoute } from "@/features/catalog/catalogRoute";
import { emptySkillsRoute } from "@/features/skills/skillsRoute";
import { nextRoute, type Place, placeSearch, readPlace, withChat, withPage } from "./useRoute";

const nowhere: Place = { agentId: null, threadId: null, m365AgentId: null, chatView: "full", projectId: null, agents: null, catalog: null, skills: null, prompts: null };

describe("route URLs", () => {
  it("reads and writes the Skills page as a bare ?skills", () => {
    expect(placeSearch({ ...nowhere, skills: emptySkillsRoute() })).toBe("skills");
    expect(readPlace("?skills")).toEqual({ ...nowhere, skills: emptySkillsRoute() });
    expect(readPlace("?skills=")).toEqual({ ...nowhere, skills: emptySkillsRoute() });
  });

  it("reads and writes a skill's editor and the Agent defaults tab", () => {
    const editor = { ...emptySkillsRoute(), name: "contacts", file: "references/api.md" };
    expect(placeSearch({ ...nowhere, skills: editor })).toBe("skills&name=contacts&file=references%2Fapi.md");
    expect(readPlace(`?${placeSearch({ ...nowhere, skills: editor })}`)).toEqual({ ...nowhere, skills: editor });
    expect(readPlace("?skills=agents").skills?.view).toBe("agents");
  });

  it("keeps chats, projects and the catalog as before", () => {
    const chat = { ...nowhere, agentId: "a1", threadId: "t1" };
    expect(placeSearch(chat)).toBe("agent=a1&thread=t1");
    expect(readPlace(`?${placeSearch(chat)}`)).toEqual(chat);
    expect(readPlace("?project=p1")).toEqual({ ...nowhere, projectId: "p1" });
    expect(readPlace("")).toEqual(nowhere);
    const catalog = readPlace(`?${placeSearch({ ...nowhere, catalog: emptyCatalogRoute("backends") })}`);
    expect(catalog.catalog?.kind).toBe("backends");
    expect(catalog.skills).toBeNull();
    const preview = { ...emptyCatalogRoute("tools"), q: "orders", preview: "orders_get", test: true };
    expect(placeSearch({ ...nowhere, catalog: preview })).toBe("catalog=tools&q=orders&preview=orders_get&panel=test");
    expect(readPlace(`?${placeSearch({ ...nowhere, catalog: preview })}`).catalog).toEqual(preview);
  });

  it("drops a thread without an agent", () => {
    expect(placeSearch({ ...nowhere, threadId: "t1" })).toBe("");
    expect(readPlace("?thread=t1")).toEqual(nowhere);
  });

  it("reads and writes My Agents, with a chat over it", () => {
    expect(placeSearch({ ...nowhere, agents: { source: "m365" } })).toBe("agents=m365");
    expect(readPlace("?agents")).toEqual({ ...nowhere, agents: { source: "all" } });
    const chat = { ...nowhere, agents: { source: "all" as const }, agentId: "a1", threadId: "t1", chatView: "side" as const };
    expect(readPlace(`?${placeSearch(chat)}`)).toEqual(chat);
  });

  it("reads and writes a Microsoft 365 agent's chat, only with an agent", () => {
    const chat = { ...nowhere, agentId: "relay", threadId: "t1", m365AgentId: "T_1" };
    expect(placeSearch(chat)).toBe("agent=relay&thread=t1&m365=T_1");
    expect(readPlace(`?${placeSearch(chat)}`)).toEqual(chat);
    expect(readPlace("?m365=T_1")).toEqual(nowhere);
  });
});

describe("a chat beside a page", () => {
  const chat = { ...nowhere, agentId: "a1", threadId: "t1" };

  it("keeps the chat in the URL of every page, docked or over it", () => {
    const places: Place[] = [
      { ...chat, chatView: "side" },
      { ...chat, chatView: "side", projectId: "p1" },
      { ...chat, chatView: "side", catalog: emptyCatalogRoute("tools") },
      { ...chat, catalog: emptyCatalogRoute("tools") },
      { ...chat, chatView: "side", skills: { ...emptySkillsRoute(), name: "contacts" } },
      { ...chat, chatView: "side", prompts: readPlace("?prompts").prompts },
    ];
    for (const place of places) expect(readPlace(`?${placeSearch(place)}`)).toEqual(place);
    expect(placeSearch(places[2])).toBe("catalog=tools&agent=a1&thread=t1&chat=side");
    expect(placeSearch(places[4])).toBe("skills&name=contacts&agent=a1&thread=t1&chat=side");
  });

  it("reads the links of before as a chat over the page", () => {
    expect(readPlace("?agent=a1&thread=t1&project=p1")).toEqual({ ...chat, projectId: "p1" });
    expect(readPlace("?agent=a1&project=p1")).toEqual({ ...nowhere, agentId: "a1", projectId: "p1" });
  });

  it("docks a chat only when there is one", () => {
    expect(readPlace("?catalog=tools&chat=side").chatView).toBe("full");
    expect(placeSearch({ ...nowhere, chatView: "side" })).toBe("");
  });

  it("docks the open chat when the user goes to a page, not when a page tidies its URL", () => {
    const catalog = emptyCatalogRoute("tools");
    expect(withPage(chat, { catalog })).toEqual({ ...chat, chatView: "side", catalog });
    expect(withPage(chat, { catalog }, "replace")).toEqual({ ...chat, catalog });
    expect(withPage(nowhere, { catalog })).toEqual({ ...nowhere, catalog });
    // One page at a time: the project page gives way to the catalog.
    expect(withPage({ ...chat, projectId: "p1" }, { catalog }).projectId).toBeNull();
  });

  it("opens a chat over the page, or at the side when one is docked there", () => {
    const page = { ...nowhere, skills: emptySkillsRoute() };
    expect(withChat(page, "a1", "t1")).toEqual({ ...page, agentId: "a1", threadId: "t1" });
    expect(withChat({ ...page, agentId: "a1", threadId: "t1", chatView: "side" }, "a2", "t2").chatView).toBe("side");
  });

  it("starts a session for another chat only", () => {
    const route = { ...chat, session: 3 };
    expect(nextRoute(route, withPage(chat, { catalog: emptyCatalogRoute("tools") })).session).toBe(3);
    expect(nextRoute(route, { ...chat, chatView: "side" }).session).toBe(3);
    expect(nextRoute(route, withChat(chat, "a1", "t2")).session).toBe(4);
    // Another Microsoft 365 agent through the same assistant is another chat.
    expect(nextRoute({ ...route, m365AgentId: "T_1" }, { ...chat, m365AgentId: "T_2" }).session).toBe(4);
    expect(nextRoute(route, nowhere).session).toBe(4);
    // A new chat with the same agent is another chat.
    const fresh = { ...nowhere, agentId: "a1" };
    expect(nextRoute({ ...fresh, session: 3 }, fresh).session).toBe(3);
    expect(nextRoute({ ...fresh, session: 3 }, fresh, true).session).toBe(4);
  });
});
