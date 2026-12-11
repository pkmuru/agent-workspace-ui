import { afterEach, describe, expect, it, vi } from "vitest";
import { addLogSink, createLogger, type LogRecord } from "./logger";

afterEach(() => vi.restoreAllMocks());

describe("createLogger", () => {
  it("writes to the console with the app's name, and the data when there is any", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    const log = createLogger("my-app");
    log.warn("token renewal is slow");
    const cause = new Error("boom");
    log.error("sign-in failed", cause);
    expect(warn).toHaveBeenCalledWith("[my-app] token renewal is slow");
    expect(error).toHaveBeenCalledWith("[my-app] sign-in failed", cause);
  });

  it("sends every record to the sinks added", () => {
    vi.spyOn(console, "info").mockImplementation(() => {});
    const records: LogRecord[] = [];
    addLogSink((r) => records.push(r));
    createLogger("my-app").info("started", { version: 1 });
    expect(records).toEqual([{ app: "my-app", level: "info", message: "started", data: { version: 1 } }]);
  });
});
