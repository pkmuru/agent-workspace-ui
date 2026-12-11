import type { FieldProblem } from "@staat-app/api-client/http";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { type CatalogRoute, parseCatalogRoute, sameEntry } from "@/features/catalog/catalogRoute";
import type { JsonError } from "@/features/catalog/spec/checks";
import { sameJson } from "@/features/catalog/spec/schemaProperties";
import { setLeaveGuard } from "@/lib/leaveGuard";

/** A problem the API returned for a field, and on which action. */
export type ServerProblem = FieldProblem & { source: "save" | "publish" };

export interface Editor {
  /** The spec as edited, including unsaved changes. */
  spec: Record<string, unknown>;
  /** The saved draft (null: a new entry, not saved yet). */
  saved: Record<string, unknown> | null;
  dirty: boolean;
  set: (key: string, value: unknown) => void;
  replace: (spec: Record<string, unknown>) => void;
  /** After a load, save or restore: this is the saved draft now. */
  reset: (saved: Record<string, unknown>) => void;
  /** JSON text fields that do not parse; their last valid value is in `spec`. */
  jsonErrors: JsonError[];
  setJsonError: (field: string, message: string | null) => void;
  /** Problems from the last save or publish, shown until the next one. */
  serverProblems: ServerProblem[];
  setServerProblems: (problems: ServerProblem[]) => void;
}

export function useEditor(initial: Record<string, unknown>, saved: Record<string, unknown> | null): Editor {
  const [spec, setSpec] = useState(initial);
  const [base, setBase] = useState(saved);
  const [jsonErrors, setJsonErrors] = useState<JsonError[]>([]);
  const [serverProblems, setServerProblems] = useState<ServerProblem[]>([]);

  // A problem the server reported for a field is gone from the list once that field is edited.
  const set = useCallback((key: string, value: unknown) => {
    setSpec((prev) => ({ ...prev, [key]: value }));
    setServerProblems((prev) => (prev.some((p) => p.field.split(".")[0] === key) ? prev.filter((p) => p.field.split(".")[0] !== key) : prev));
  }, []);
  const replace = useCallback((next: Record<string, unknown>) => {
    setSpec((prev) => {
      const changed = new Set([...Object.keys(prev), ...Object.keys(next)].filter((key) => !sameJson(prev[key], next[key])));
      setServerProblems((problems) => problems.filter((p) => !changed.has(p.field.split(".")[0])));
      return next;
    });
  }, []);
  const reset = useCallback((next: Record<string, unknown>) => {
    setBase(next);
    setSpec(next);
  }, []);
  const setJsonError = useCallback((field: string, message: string | null) => {
    setJsonErrors((prev) => {
      const others = prev.filter((e) => e.field !== field);
      if (message === null) return others.length === prev.length ? prev : others;
      return [...others, { field, message }];
    });
  }, []);

  const dirty = useMemo(() => base === null || !sameJson(spec, base), [spec, base]);
  return { spec, saved: base, dirty, set, replace, reset, jsonErrors, setJsonError, serverProblems, setServerProblems };
}

/**
 * Warns before unsaved changes are lost: closing or reloading the tab (the browser's own
 * prompt), and going elsewhere in the app (moving between this entry's tabs is fine).
 */
export function useUnsavedGuard(dirty: boolean, here: CatalogRoute, what: string) {
  const hereRef = useRef(here);
  hereRef.current = here;
  useEffect(() => {
    if (!dirty) return;
    const onBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    const release = setLeaveGuard((nextSearch) => sameEntry(hereRef.current, parseCatalogRoute(new URLSearchParams(nextSearch))) || window.confirm(`Leave without saving? Your changes to ${what} will be lost.`));
    return () => {
      window.removeEventListener("beforeunload", onBeforeUnload);
      release();
    };
  }, [dirty, what]);
}
