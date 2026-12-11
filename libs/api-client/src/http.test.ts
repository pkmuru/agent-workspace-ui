import { afterEach, describe, expect, it, vi } from "vitest";
import { ApiError, apiFetch, errorFromResponse } from "./http";

describe("apiFetch", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("sends the bearer token and reads the JSON answer", async () => {
    const fetchMock = vi.fn(async () => Response.json({ ok: true }));
    vi.stubGlobal("fetch", fetchMock);
    await expect(apiFetch("https://api.test/api/people", async () => "tok")).resolves.toEqual({ ok: true });
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    const headers = new Headers(init.headers);
    expect(url).toBe("https://api.test/api/people");
    expect([headers.get("Authorization"), headers.get("Accept")]).toEqual(["Bearer tok", "application/json"]);
  });

  it("sends no Authorization header without a token, and resolves 204 to undefined", async () => {
    const fetchMock = vi.fn(async () => new Response(null, { status: 204 }));
    vi.stubGlobal("fetch", fetchMock);
    await expect(apiFetch("https://api.test/x", async () => undefined, { method: "DELETE" })).resolves.toBeUndefined();
    const [, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(new Headers(init.headers).has("Authorization")).toBe(false);
    expect(init.method).toBe("DELETE");
  });

  it("throws the server's error as an ApiError", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => Response.json({ detail: "Not allowed." }, { status: 403 })));
    const error = await apiFetch("https://api.test/x", async () => "tok").catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ApiError);
    expect([(error as ApiError).status, (error as ApiError).message]).toEqual([403, "Not allowed."]);
  });
});

const response422 = (detail: unknown) => new Response(JSON.stringify({ detail }), { status: 422, statusText: "Unprocessable Entity" });

describe("errorFromResponse", () => {
  it("reads FastAPI's body problems by field, without Pydantic's 'Value error, '", async () => {
    const error = await errorFromResponse(response422([
      { type: "value_error", loc: ["body", "path"], msg: "Value error, must start with /" },
      { type: "less_than_equal", loc: ["body", "errors", 0, "status"], msg: "Input should be less than or equal to 599" },
    ]));
    expect(error.status).toBe(422);
    expect(error.problems).toEqual([
      { field: "path", message: "must start with /" },
      { field: "errors.0.status", message: "Input should be less than or equal to 599" },
    ]);
    expect(error.message).toBe("path: must start with / (and 1 more)");
  });

  it("keeps a problem with the whole body as it is, with no field", async () => {
    const msg = "Value error, the tool is too large: 61,234 characters as JSON, at most 50,000";
    const error = await errorFromResponse(response422([{ type: "value_error", loc: ["body"], msg }]));
    expect(error.problems).toEqual([{ field: "", message: "the tool is too large: 61,234 characters as JSON, at most 50,000" }]);
    expect(error.message).toBe("the tool is too large: 61,234 characters as JSON, at most 50,000");
  });

  it("reads the catalog's own {field, message} problems and a plain detail", async () => {
    expect((await errorFromResponse(response422([{ field: "backend", message: "is not published" }]))).problems).toEqual([{ field: "backend", message: "is not published" }]);
    const plain = await errorFromResponse(new Response(JSON.stringify({ detail: "Not allowed." }), { status: 403 }));
    expect([plain.message, plain.problems]).toEqual(["Not allowed.", []]);
  });
});
