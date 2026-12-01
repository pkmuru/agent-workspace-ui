import { describe, expect, it } from "vitest";
import { emptyCatalogRoute } from "@/features/catalog/catalogRoute";
import { type Place, placeSearch, readPlace } from "./useRoute";

const nowhere: Place = { agentId: null, threadId: null, projectId: null, catalog: null, skills: false };

describe("route URLs", () => {
  it("reads and writes the Skills page as a bare ?skills", () => {
    expect(placeSearch({ ...nowhere, skills: true })).toBe("skills");
    expect(readPlace("?skills")).toEqual({ ...nowhere, skills: true });
    expect(readPlace("?skills=")).toEqual({ ...nowhere, skills: true });
  });

  it("keeps chats, projects and the catalog as before", () => {
    const chat = { ...nowhere, agentId: "a1", threadId: "t1" };
    expect(placeSearch(chat)).toBe("agent=a1&thread=t1");
    expect(readPlace(`?${placeSearch(chat)}`)).toEqual(chat);
    expect(readPlace("?project=p1")).toEqual({ ...nowhere, projectId: "p1" });
    expect(readPlace("")).toEqual(nowhere);
    const catalog = readPlace(`?${placeSearch({ ...nowhere, catalog: emptyCatalogRoute("backends") })}`);
    expect(catalog.catalog?.kind).toBe("backends");
    expect(catalog.skills).toBe(false);
    const preview = { ...emptyCatalogRoute("tools"), q: "orders", preview: "orders_get", test: true };
    expect(placeSearch({ ...nowhere, catalog: preview })).toBe("catalog=tools&q=orders&preview=orders_get&panel=test");
    expect(readPlace(`?${placeSearch({ ...nowhere, catalog: preview })}`).catalog).toEqual(preview);
  });

  it("drops a thread without an agent", () => {
    expect(placeSearch({ ...nowhere, threadId: "t1" })).toBe("");
  });
});
