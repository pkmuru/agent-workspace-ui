import { describe, expect, it } from "vitest";
import { emptyCatalogRoute, parseCatalogRoute, writeCatalogRoute } from "./catalogRoute";

const parse = (search: string) => parseCatalogRoute(new URLSearchParams(search));

describe("catalog route: the App catalog", () => {
  it("reads an app's editor, with the sections an app has", () => {
    expect(parse("catalog=apps&name=hello&section=json")).toMatchObject({ kind: "apps", name: "hello", section: "json" });
    // A section of a tool or backend opens the app's first section.
    expect(parse("catalog=apps&name=hello&section=auth")?.section).toBeNull();
    expect(parse("catalog=apps&name=hello&section=response")?.section).toBeNull();
  });

  it("writes what it reads", () => {
    const route = { ...emptyCatalogRoute("apps"), q: "hello", preview: "hello" };
    const params = new URLSearchParams();
    writeCatalogRoute(route, params);
    expect(params.toString()).toBe("catalog=apps&q=hello&preview=hello");
    expect(parse(params.toString())).toEqual(route);
  });

  it("is no catalog place for an unknown kind", () => {
    expect(parse("catalog=pages")).toBeNull();
  });
});
