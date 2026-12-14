import { afterEach, describe, expect, it, vi } from "vitest";
import { EventLog } from "./eventLog";

afterEach(() => vi.useRealTimers());

describe("EventLog", () => {
  it("notifies listeners in batches, not once per event", () => {
    vi.useFakeTimers();
    const log = new EventLog({ notifyMs: 100 });
    const listener = vi.fn();
    log.subscribe(listener);
    for (let i = 0; i < 500; i++) log.push({ event: "messages", data: [{ content: "tok" }, {}] });
    expect(listener).not.toHaveBeenCalled();
    vi.advanceTimersByTime(100);
    expect(listener).toHaveBeenCalledTimes(1);
    expect(log.getSnapshot()).toHaveLength(500);
  });

  it("returns the same snapshot until something changes", () => {
    const log = new EventLog();
    log.push({ event: "metadata", data: { run_id: "r1" } });
    const first = log.getSnapshot();
    expect(log.getSnapshot()).toBe(first);
    log.push({ event: "end", data: null });
    expect(log.getSnapshot()).not.toBe(first);
    expect(log.getSnapshot()[1].runId).toBe("r1");
  });

  it("keeps a bounded number of entries", () => {
    const log = new EventLog({ limit: 100 });
    for (let i = 0; i < 1000; i++) log.push({ event: "messages", data: [{ content: String(i) }, {}] });
    const entries = log.getSnapshot();
    expect(entries).toHaveLength(100);
    expect(entries.at(-1)!.seq).toBe(1000);
  });

  it("drops the payload of old state and tool-result events", () => {
    const log = new EventLog({ snapshotLimit: 2 });
    const state = (n: number) => ({ messages: [{ type: "tool", content: "x".repeat(1000) }], n });
    log.push({ event: "values", data: state(1) });
    log.push({ event: "messages", data: [{ type: "tool", content: "big" }, {}] });
    log.push({ event: "messages", data: [{ type: "AIMessageChunk", content: "token" }, {}] });
    log.push({ event: "values", data: state(2) });
    const [first, tool, token, last] = log.getSnapshot();
    expect(first.event.data).toEqual({ omitted: expect.stringContaining("only the last 2") });
    expect(tool.event.data).toEqual([{ type: "tool", content: "big" }, {}]);
    expect(token.event.data).toEqual([{ type: "AIMessageChunk", content: "token" }, {}]);
    expect(last.event.data).toEqual(state(2));
  });
});
