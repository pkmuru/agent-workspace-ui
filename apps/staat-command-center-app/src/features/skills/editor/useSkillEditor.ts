import type { FieldProblem } from "@staat-app/api-client/http";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { sameBundle } from "@/features/skills/spec/skillDiff";
import type { SkillSpec } from "@/features/skills/skillSchema";
import { parseSkillsRoute, sameSkill, type SkillsRoute } from "@/features/skills/skillsRoute";
import { setLeaveGuard } from "@/lib/leaveGuard";

/** The SKILL.md entry of the files column (supporting files are keyed by their path). */
export const SKILL_MD = "SKILL.md";

/** A skill draft as it is edited: the spec with unsaved changes, and the saved copy. */
export interface SkillEditor {
  spec: SkillSpec;
  saved: SkillSpec;
  dirty: boolean;
  /** SKILL.md and the file paths whose text differs from the saved draft. */
  dirtyFiles: ReadonlySet<string>;
  set: (key: "description" | "instructions", value: string) => void;
  /** Replaces the linked tools. */
  setTools: (tools: string[]) => void;
  setFile: (path: string, text: string) => void;
  renameFile: (from: string, to: string) => void;
  deleteFile: (path: string) => void;
  /** After a load, save or restore: this is the saved draft now. */
  reset: (saved: SkillSpec) => void;
  /** Problems from the last save or publish, shown until the next one. */
  serverProblems: FieldProblem[];
  setServerProblems: (problems: FieldProblem[]) => void;
}

/** Holds a skill draft while it is edited; like the catalog's useEditor, for a SkillSpec. */
export function useSkillEditor(initial: SkillSpec): SkillEditor {
  const [spec, setSpec] = useState(initial);
  const [saved, setSaved] = useState(initial);
  const [serverProblems, setServerProblems] = useState<FieldProblem[]>([]);

  // A problem the server reported is gone from the list once its field is edited.
  const clearProblems = (field: string) => setServerProblems((prev) => prev.filter((p) => p.field !== field && !p.field.startsWith(`${field}.`)));

  const set = useCallback((key: "description" | "instructions", value: string) => {
    setSpec((prev) => ({ ...prev, [key]: value }));
    clearProblems(key);
  }, []);
  const setTools = useCallback((tools: string[]) => {
    setSpec((prev) => ({ ...prev, tools }));
    clearProblems("tools");
  }, []);
  const setFile = useCallback((path: string, text: string) => {
    setSpec((prev) => ({ ...prev, files: { ...prev.files, [path]: text } }));
    clearProblems(`files.${path}`);
  }, []);
  const renameFile = useCallback((from: string, to: string) => {
    setSpec((prev) => {
      const files = { ...prev.files, [to]: prev.files[from] ?? "" };
      delete files[from];
      return { ...prev, files };
    });
    clearProblems(`files.${from}`);
  }, []);
  const deleteFile = useCallback((path: string) => {
    setSpec((prev) => {
      const files = { ...prev.files };
      delete files[path];
      return { ...prev, files };
    });
    clearProblems(`files.${path}`);
  }, []);
  const reset = useCallback((next: SkillSpec) => {
    setSaved(next);
    setSpec(next);
  }, []);

  const dirty = useMemo(() => !sameBundle(spec, saved), [spec, saved]);
  const dirtyFiles = useMemo(() => {
    const out = new Set<string>();
    if (spec.description !== saved.description || spec.instructions !== saved.instructions || spec.tools.join() !== saved.tools.join()) out.add(SKILL_MD);
    for (const [path, text] of Object.entries(spec.files)) if (saved.files[path] !== text) out.add(path);
    return out;
  }, [spec, saved]);

  return { spec, saved, dirty, dirtyFiles, set, setTools, setFile, renameFile, deleteFile, reset, serverProblems, setServerProblems };
}

/**
 * Warns before unsaved changes are lost: closing or reloading the tab (the browser's own prompt),
 * and going elsewhere in the app. Moving between this skill's files and tabs is not leaving it.
 */
export function useUnsavedSkillGuard(dirty: boolean, here: SkillsRoute, name: string) {
  const hereRef = useRef(here);
  hereRef.current = here;
  useEffect(() => {
    if (!dirty) return;
    const onBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    const release = setLeaveGuard((nextSearch) => sameSkill(hereRef.current, parseSkillsRoute(new URLSearchParams(nextSearch)))
      || window.confirm(`Leave without saving? Your changes to ${name} will be lost.`));
    return () => {
      window.removeEventListener("beforeunload", onBeforeUnload);
      release();
    };
  }, [dirty, name]);
}
