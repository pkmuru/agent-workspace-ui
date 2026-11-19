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

/**
 * Raw Agent Server traffic for the inspector. Kept outside React state so streamed
 * tokens only re-render the inspector, not the whole chat.
 */
export class EventLog {
  private entries: LoggedEvent[] = [];
  private listeners = new Set<() => void>();
  private seq = 0;
  private runId?: string;

  constructor(private readonly limit = 2000) {}

  push(event: WireEvent) {
    if (event.event === "metadata") {
      const runId = (event.data as { run_id?: unknown } | null)?.run_id;
      if (typeof runId === "string") this.runId = runId;
    }
    const next = [...this.entries, { seq: ++this.seq, at: Date.now(), runId: this.runId, event }];
    this.entries = next.length > this.limit ? next.slice(next.length - this.limit) : next;
    this.listeners.forEach((l) => l());
  }

  clear() {
    this.entries = [];
    this.listeners.forEach((l) => l());
  }

  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  getSnapshot = () => this.entries;
}

export function useEventLog(log: EventLog): LoggedEvent[] {
  return useSyncExternalStore(log.subscribe, log.getSnapshot);
}
