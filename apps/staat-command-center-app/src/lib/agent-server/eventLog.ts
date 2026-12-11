import { useSyncExternalStore } from "react";

/** One raw item for the inspector: a run stream event, or an HTTP request we made. */
export interface WireEvent {
  /** Stream mode event ("metadata", "values", "messages", "updates", "custom", "error", ...) or "request". */
  event: string;
  data: unknown;
}

export interface LoggedEvent {
  seq: number;
  at: number;
  runId?: string;
  event: WireEvent;
}

const STATE_EVENT = /^(values|updates|checkpoints|tasks|debug)(\||$)/;

/**
 * Events that can carry megabytes: graph state (every message so far) and tool
 * results. Token deltas are small and are not counted.
 */
function isHeavy({ event, data }: WireEvent): boolean {
  if (STATE_EVENT.test(event)) return true;
  if (!event.startsWith("messages") || !Array.isArray(data)) return false;
  const type = (data[0] as { type?: unknown } | undefined)?.type;
  return type === "tool" || type === "ToolMessageChunk" || type === "ToolMessage";
}

export interface EventLogOptions {
  /** Entries kept; older ones are dropped. */
  limit?: number;
  /** Large payloads (state, tool results) kept; older ones keep their place but lose their payload. */
  snapshotLimit?: number;
  /** Listeners are told about new events at most this often. */
  notifyMs?: number;
}

/**
 * Raw Agent Server traffic for the inspector. Kept outside React state, and
 * listeners are notified in batches: a streamed reply is thousands of events and
 * the inspector does not need to re-render for each one.
 */
export class EventLog {
  private entries: LoggedEvent[] = [];
  private snapshot: LoggedEvent[] = [];
  private dirty = false;
  private listeners = new Set<() => void>();
  private seq = 0;
  private runId?: string;
  private snapshotSeqs: number[] = [];
  private timer: ReturnType<typeof setTimeout> | undefined;
  private readonly limit: number;
  private readonly snapshotLimit: number;
  private readonly notifyMs: number;

  constructor({ limit = 2000, snapshotLimit = 20, notifyMs = 250 }: EventLogOptions = {}) {
    this.limit = limit;
    this.snapshotLimit = snapshotLimit;
    this.notifyMs = notifyMs;
  }

  push(event: WireEvent) {
    if (event.event === "metadata") {
      const runId = (event.data as { run_id?: unknown } | null)?.run_id;
      if (typeof runId === "string") this.runId = runId;
    }
    const entry: LoggedEvent = { seq: ++this.seq, at: Date.now(), runId: this.runId, event };
    this.entries.push(entry);
    if (isHeavy(event)) this.trimSnapshots(entry.seq);
    // Trim in batches so a push stays O(1) on average.
    if (this.entries.length > this.limit * 1.25) this.entries = this.entries.slice(-this.limit);
    this.changed();
  }

  clear() {
    this.entries = [];
    this.snapshotSeqs = [];
    this.changed(true);
  }

  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  /** The newest `limit` entries. Same array until something changes. */
  getSnapshot = () => {
    if (this.dirty) {
      this.snapshot = this.entries.length > this.limit ? this.entries.slice(-this.limit) : this.entries.slice();
      this.dirty = false;
    }
    return this.snapshot;
  };

  private trimSnapshots(seq: number) {
    this.snapshotSeqs.push(seq);
    while (this.snapshotSeqs.length > this.snapshotLimit) {
      const old = this.snapshotSeqs.shift()!;
      const index = this.entries.findIndex((e) => e.seq === old);
      if (index < 0) continue;
      const e = this.entries[index];
      this.entries[index] = {
        ...e,
        event: { event: e.event.event, data: { omitted: `Payload dropped: only the last ${this.snapshotLimit} state and tool-result events are kept.` } },
      };
    }
  }

  private changed(now = false) {
    this.dirty = true;
    if (now) {
      clearTimeout(this.timer);
      this.timer = undefined;
      this.listeners.forEach((l) => l());
      return;
    }
    this.timer ??= setTimeout(() => {
      this.timer = undefined;
      this.listeners.forEach((l) => l());
    }, this.notifyMs);
  }
}

export function useEventLog(log: EventLog): LoggedEvent[] {
  return useSyncExternalStore(log.subscribe, log.getSnapshot);
}
