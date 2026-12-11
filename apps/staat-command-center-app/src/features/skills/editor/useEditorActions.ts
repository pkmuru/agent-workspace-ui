import { ApiError } from "@staat-app/api-client/http";
import { useCallback, useState } from "react";
import type { SkillCheck } from "@/features/skills/spec/skillChecks";
import type { SkillEntry } from "@/features/skills/skillSchema";
import { emptySkillsRoute, type SkillsRoute } from "@/features/skills/skillsRoute";
import type { Go } from "@/features/skills/skillsUi";
import { errorText } from "@/ui/entryUi";
import { useSkillActions } from "@/features/skills/useSkills";
import { toast } from "@/ui/toast";
import type { SkillEditor } from "./useSkillEditor";

/** The confirm dialog that is open, if any. */
export type EditorConfirm = "publish" | "unpublish" | "delete" | null;

/**
 * The editor's actions: each calls the API, updates the draft, says what happened in a toast and
 * moves on (a 422 puts its problems in Checks). Also which confirm dialog is open.
 */
export function useEditorActions({ entry, editor, route, go, canEdit, items, jump }: {
  entry: SkillEntry;
  editor: SkillEditor;
  route: SkillsRoute;
  go: Go;
  canEdit: boolean;
  items: SkillCheck[];
  jump: (field: string) => void;
}) {
  const actions = useSkillActions();
  const { spec, dirty, reset, setServerProblems } = editor;
  const name = entry.name;
  const [confirm, setConfirm] = useState<EditorConfirm>(null);
  /** The revision waiting for "Restore into the draft". */
  const [restoring, setRestoring] = useState<number | null>(null);

  /** A 422: its problems go to Checks. False for any other error. */
  const showServerProblems = useCallback((error: unknown, title: string): boolean => {
    if (!(error instanceof ApiError) || error.problems.length === 0) return false;
    setServerProblems(error.problems);
    toast.error(title, `${error.problems.length === 1 ? "1 problem" : `${error.problems.length} problems`}: see Checks.`);
    return true;
  }, [setServerProblems]);

  const save = useCallback(async (): Promise<boolean> => {
    if (!canEdit) return false;
    try {
      const result = await actions.save(spec);
      reset(result.draft);
      setServerProblems([]);
      toast.success("Draft saved", result.state === "changed" ? "Not published yet: new conversations still get the published revision." : undefined);
      return true;
    } catch (error) {
      if (!showServerProblems(error, "Not saved")) toast.error("Not saved", errorText(error));
      return false;
    }
  }, [canEdit, actions, spec, reset, setServerProblems, showServerProblems]);

  /** Publish…: refuses while a check blocks, saves unsaved edits, then opens the publish dialog. */
  const startPublish = async () => {
    const blocking = items.find((i) => i.level === "error");
    if (blocking) {
      toast.error("Not published", `${blocking.message} See Checks.`);
      jump(blocking.field);
      return;
    }
    if (dirty && !(await save())) return;
    setConfirm("publish");
  };

  // The dialog stays open, its button spinning, until the API answers.
  const publish = async () => {
    try {
      const result = await actions.publish(name);
      reset(result.draft);
      setServerProblems([]);
      setConfirm(null);
      toast.success("Published", `New conversations get revision ${result.publishedRevision ?? ""} of ${name}.`);
    } catch (error) {
      setConfirm(null);
      if (showServerProblems(error, "Not published")) jump((error as ApiError).problems[0].field);
      else toast.error("Not published", errorText(error));
    }
  };

  const unpublish = async () => {
    setConfirm(null);
    try {
      await actions.unpublish(name);
      toast.success("Unpublished", `New conversations no longer get ${name}. The draft stays.`);
    } catch (error) {
      toast.error("Not unpublished", errorText(error));
    }
  };

  const remove = async () => {
    setConfirm(null);
    try {
      await actions.remove(name);
      reset(spec); // nothing unsaved any more: leave without asking
      toast.success("Deleted", `${name} is deleted; its published revisions stay.`);
      go(emptySkillsRoute(), "replace");
    } catch (error) {
      toast.error("Not deleted", errorText(error));
    }
  };

  const restore = async (version: number) => {
    setRestoring(null);
    try {
      const result = await actions.restore({ name, version });
      reset(result.draft);
      setServerProblems([]);
      toast.success("Restored into the draft", `Revision ${version} is the draft now. Publishing it is a separate step.`);
      go({ ...route, tab: "changes", revision: null });
    } catch (error) {
      toast.error("Not restored", errorText(error));
    }
  };

  return { confirm, setConfirm, restoring, setRestoring, busy: actions.busy, save, startPublish, publish, unpublish, remove, restore };
}
