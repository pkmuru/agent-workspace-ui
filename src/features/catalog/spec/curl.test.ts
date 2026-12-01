import { describe, expect, it } from "vitest";
import { curlCommand, shellQuote } from "./curl";

describe("curlCommand", () => {
  it("rebuilds the backend request, leaving redacted values redacted", () => {
    const command = curlCommand({
      method: "POST",
      url: "https://svc.example/api/ask",
      request_headers: { host: "svc.example", authorization: "[redacted]", "content-type": "application/json" },
      request_body: '{"q": "it\'s"}',
      status: 200,
      sse_events: [],
    });
    expect(command).toBe([
      "curl -sS -X POST 'https://svc.example/api/ask'",
      "-H 'authorization: [redacted]'",
      "-H 'content-type: application/json'",
      `--data-raw '{"q": "it'\\''s"}'`,
      "-N",
    ].join(" \\\n  "));
    expect(shellQuote("a'b")).toBe(`'a'\\''b'`);
  });

  it("needs a request", () => {
    expect(curlCommand({ method: null, url: null, request_headers: null, request_body: null, status: null })).toBeNull();
  });
});
