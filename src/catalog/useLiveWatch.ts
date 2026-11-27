import { useCallback, useEffect, useRef, useState } from "react";
import { config } from "@/config";
import type { CatalogKind, McpHealth } from "@/schemas/catalog";
import { type NotServed, notServedReason } from "./served";
import { useCachedLists, usePublishedNow, useRefreshHealth } from "./useCatalog";

/**
 * After a publish: is the MCP server serving it yet? It fetches GET /api/catalog/published
 * every catalog.refresh_seconds (10 s by default); /health reports the version it has, which is
 * compared with the API's version.
 */
export type LiveState =
  | { phase: "waiting"; target: string; since: number }
  /** skipped: tools the MCP server got but does not serve (it cannot read them, or a code tool has the name). */
  | { phase: "live"; target: string; seconds: number; skipped: number }
  | { phase: "late"; target: string; served: string | null }
  | { phase: "unknown"; reason: string }
  /** Published, but GET /published leaves it out, so the MCP server will not serve it. */
  | { phase: "excluded"; reason: NotServed };

const POLL_MS = 2000;

/** What one /health answer means for the version we wait for. */
export function compareHealth(target: string, health: McpHealth): "live" | "behind" | "no-catalog" {
  if (!health.catalog) return "no-catalog";
  return health.catalog.version === target ? "live" : "behind";
}

export function useLiveWatch() {
  const [state, setState] = useState<LiveState | null>(null);
  const publishedNow = usePublishedNow();
  const lists = useCachedLists();
  const refreshHealth = useRefreshHealth();
  const run = useRef(0);

  useEffect(() => () => void run.current++, []);

  const watch = useCallback(async (kind: CatalogKind, name: string) => {
    const id = ++run.current;
    if (!config.mcpServerUrl) {
      setState({ phase: "unknown", reason: "mcpServerUrl is not set, so the app cannot ask the MCP server." });
      return;
    }
    const published = await publishedNow();
    if (id !== run.current) return;
    if (!published) {
      setState({ phase: "unknown", reason: "The API did not answer GET /api/catalog/published." });
      return;
    }
    // Not every published entry is in what the MCP server gets; then there is nothing to wait for.
    const excluded = notServedReason(kind, name, { ...lists(), published });
    if (excluded) {
      setState({ phase: "excluded", reason: excluded });
      return;
    }
    const target = published.version;
    const since = Date.now();
    setState({ phase: "waiting", target, since });
    let served: string | null = null;
    while (id === run.current && Date.now() - since < config.catalog.liveWaitSeconds * 1000) {
      try {
        const health = await refreshHealth();
        if (id !== run.current) return;
        const verdict = compareHealth(target, health);
        if (verdict === "live") {
          const skipped = Math.max(0, published.tools.length - (health.catalog?.tools ?? 0));
          setState({ phase: "live", target, seconds: Math.round((Date.now() - since) / 1000), skipped });
          return;
        }
        if (verdict === "no-catalog") {
          setState({ phase: "unknown", reason: "The MCP server does not load the catalog (catalog.enabled is false in its config)." });
          return;
        }
        served = health.catalog?.version ?? null;
      } catch {
        // Not reachable right now; keep trying until the time is up.
      }
      await new Promise((resolve) => window.setTimeout(resolve, POLL_MS));
    }
    if (id === run.current) setState({ phase: "late", target, served });
  }, [publishedNow, lists, refreshHealth]);

  const clear = useCallback(() => {
    run.current++;
    setState(null);
  }, []);

  return { state, watch, clear };
}
