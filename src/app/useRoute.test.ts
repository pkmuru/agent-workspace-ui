import { describe, expect, it } from "vitest";
import { emptyCatalogRoute } from "@/features/catalog/catalogRoute";
import { emptySkillsRoute } from "@/features/skills/skillsRoute";
import { type Place, placeSearch, readPlace } from "./useRoute";

const nowhere: Place = { agentId: null, threadId: null, projectId: null, catalog: null, skills: null, prompts: null };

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
  });
});
