import { Box } from "@mantine/core";
import { useCallback, useEffect, useRef } from "react";
import { fileOfField, type SkillCheck } from "@/features/skills/spec/skillChecks";
import type { SkillSpec } from "@/features/skills/skillSchema";
import type { SkillsRoute } from "@/features/skills/skillsRoute";
import type { Go } from "@/features/skills/skillsUi";
import { SkillFiles } from "./SkillFiles";
import { SkillInspector } from "./SkillInspector";
import { FilePane, fieldDomId, SkillMdPane } from "./SkillPane";
import { SKILL_MD, type SkillEditor } from "./useSkillEditor";
import classes from "@/features/skills/skills.module.css";

/**
 * Which file the Edit tab shows (from the URL), how to open another, and `jump`: open the file or
 * field a check is about and put the cursor in it.
 */
export function useOpenFile(route: SkillsRoute, go: Go, spec: SkillSpec) {
  const openFile = route.file && route.file in spec.files ? route.file : SKILL_MD;
  const openPath = useCallback((path: string) => go({ ...route, tab: "edit", file: path === SKILL_MD ? null : path }, "replace"), [go, route]);

  const pendingFocus = useRef<string | null>(null);
  const jump = useCallback((field: string) => {
    const file = fileOfField(field);
    pendingFocus.current = file ? null : field;
    openPath(file ?? SKILL_MD);
  }, [openPath]);

  // After the jump has rendered SKILL.md, focus the field.
  useEffect(() => {
    const field = pendingFocus.current;
    if (!field || route.tab !== "edit") return;
    pendingFocus.current = null;
    if (field !== "description" && field !== "instructions") return;
    const element = document.getElementById(fieldDomId(field));
    element?.scrollIntoView({ block: "center" });
    (element?.matches("textarea") ? element : element?.querySelector<HTMLElement>(".cm-content, textarea"))?.focus();
  });

  return { openFile, openPath, jump };
}

/** The Edit tab: the files column, the open file (SKILL.md or a supporting file), and the inspector. */
export function EditTab({ editor, items, openFile, openPath, jump, canEdit }: {
  editor: SkillEditor;
  /** The checks and the server's problems, errors first. */
  items: SkillCheck[];
  openFile: string;
  openPath: (path: string) => void;
  jump: (field: string) => void;
  canEdit: boolean;
}) {
  const { spec } = editor;
  const errorOf = (field: string) => items.find((i) => i.level === "error" && i.field === field)?.message;
  return (
    <Box className={classes.editor}>
      <Box className={classes.files}>
        <SkillFiles files={spec.files} active={openFile} dirtyFiles={editor.dirtyFiles} canEdit={canEdit} onOpen={openPath}
          onAdd={(path, text) => {
            editor.setFile(path, text);
            openPath(path);
          }}
          onRename={(from, to) => {
            editor.renameFile(from, to);
            if (openFile === from) openPath(to);
          }}
          onDelete={(path) => {
            editor.deleteFile(path);
            if (openFile === path) openPath(SKILL_MD);
          }} />
      </Box>
      <Box className={classes.main}>
        {openFile === SKILL_MD
          ? <SkillMdPane spec={spec} canEdit={canEdit} errorOf={errorOf} onDescription={(v) => editor.set("description", v)} onInstructions={(v) => editor.set("instructions", v)} />
          : <FilePane key={openFile} path={openFile} text={spec.files[openFile]} canEdit={canEdit} error={errorOf(`files.${openFile}`)} onChange={(text) => editor.setFile(openFile, text)} />}
      </Box>
      <Box className={classes.inspector}>
        <SkillInspector spec={spec} items={items} onJump={jump} />
      </Box>
    </Box>
  );
}
