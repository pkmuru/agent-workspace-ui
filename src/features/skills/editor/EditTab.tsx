import { Splitter } from "@mantine/core";
import { useCallback, useEffect, useRef } from "react";
import { fileOfField, type KnownNames, type SkillCheck } from "@/features/skills/spec/skillChecks";
import { linkProblem, type ReferenceData, type ReferenceKind, referenceInsert } from "@/features/skills/spec/skillReferences";
import type { Classification, SkillSpec } from "@/features/skills/skillSchema";
import type { SkillsRoute } from "@/features/skills/skillsRoute";
import type { Go } from "@/features/skills/skillsUi";
import type { CodeEditorHandle } from "@/ui/CodeEditor";
import { SplitColumns } from "@/ui/SplitColumns";
import { referenceCompletions } from "./referenceCompletions";
import { ReferencesDrawer } from "./ReferencesDrawer";
import { SkillFiles } from "./SkillFiles";
import { SkillInspector } from "./SkillInspector";
import { FilePane, fieldDomId, SkillMdPane } from "./SkillPane";
import { SKILL_MD, type SkillEditor } from "./useSkillEditor";
import classes from "@/features/skills/skills.module.css";

/** Which file the Overview or the editor shows, how to open another, and how to go to what a check is about. */
export interface FileNav {
  /** SKILL_MD or a supporting file's path (from the URL). */
  openFile: string;
  /** Opens a file where the user is: in the editor while editing, else in the Overview. */
  openPath: (path: string) => void;
  /** Opens the file or field a check is about in the editor and puts the cursor in it; nothing for "" (the whole skill). */
  jump: (field: string) => void;
}

/** The Overview's and the editor's FileNav, kept in the URL. */
export function useOpenFile(route: SkillsRoute, go: Go, spec: SkillSpec): FileNav {
  const openFile = route.file && route.file in spec.files ? route.file : SKILL_MD;
  const openIn = useCallback((tab: "view" | "edit", path: string) => go({ ...route, tab, file: path === SKILL_MD ? null : path }, "replace"), [go, route]);
  const openPath = useCallback((path: string) => openIn(route.tab === "edit" ? "edit" : "view", path), [openIn, route.tab]);

  const pendingFocus = useRef<string | null>(null);
  const jump = useCallback((field: string) => {
    if (!field) return; // the API's problem with the whole skill: its message names the place
    const file = fileOfField(field);
    pendingFocus.current = file ? null : field;
    openIn("edit", file ?? SKILL_MD);
  }, [openIn]);

  // After the jump has rendered SKILL.md, focus the field.
  useEffect(() => {
    const field = pendingFocus.current;
    if (!field || route.tab !== "edit") return;
    pendingFocus.current = null;
    if (field !== "description" && field !== "instructions" && field !== "tools") return;
    const element = document.getElementById(fieldDomId(field));
    element?.scrollIntoView({ block: "center" });
    (element?.matches("textarea") ? element : element?.querySelector<HTMLElement>(".cm-content, textarea, button"))?.focus();
  });

  return { openFile, openPath, jump };
}

/**
 * The Edit tab: the files column, the open file (SKILL.md or a supporting file), and the inspector;
 * the References drawer over the inspector when it is open.
 */
export function EditTab({ editor, items, nav, canEdit, readOnlyReason, refs, onRefs, known, classification, toolsError }: {
  editor: SkillEditor;
  /** How the linked tools classify the skill; undefined until the API answered. */
  classification?: Classification;
  /** The checks and the server's problems, errors first. */
  items: SkillCheck[];
  nav: FileNav;
  canEdit: boolean;
  readOnlyReason: string;
  /** The References drawer's tab; null when it is closed. */
  refs: ReferenceKind | null;
  onRefs: (tab: ReferenceKind | null) => void;
  /** The tool catalog's tools and every skill, as the checks get them; undefined until loaded. */
  known: KnownNames;
  /** Why the tool catalog didn't load, if it failed. */
  toolsError?: string;
}) {
  const { spec } = editor;
  const { openFile, openPath, jump } = nav;
  const errorOf = (field: string) => items.find((i) => i.level === "error" && i.field === field)?.message;

  // The open text (instructions or a file): the drawer's Insert and "/" both go through it.
  const textRef = useRef<CodeEditorHandle>(null);
  const data: ReferenceData = { spec, tools: known.tools, skills: known.skills };
  /** Links a tool if need be, and returns the text to insert. */
  const choose = (kind: ReferenceKind, name: string) => {
    const { text, tools } = referenceInsert(kind, name, spec.tools);
    if (tools !== spec.tools) editor.setTools(tools);
    return text;
  };
  const insert = (kind: ReferenceKind, name: string) => textRef.current?.insertText(choose(kind, name));
  const completions = canEdit ? referenceCompletions({ data: () => data, choose, browse: onRefs }) : undefined;
  const link = (tool: string) => {
    if (!linkProblem(tool, spec.tools)) editor.setTools([...spec.tools, tool]);
  };

  return (
    <>
      <SplitColumns storageKey="skills.edit" stackBelow="wide">
        <Splitter.Pane defaultSize="220px" min="160px" max="360px" className={classes.files}>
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
        </Splitter.Pane>
        {/* The CSS minimum holds where a kept width is too much for a narrower window. */}
        <Splitter.Pane defaultSize={100} min={30} miw="30%" className={classes.main}>
          {openFile === SKILL_MD
            ? <SkillMdPane spec={spec} canEdit={canEdit} errorOf={errorOf} onDescription={(v) => editor.set("description", v)} onInstructions={(v) => editor.set("instructions", v)}
                onTools={editor.setTools} onReferences={() => onRefs(refs ?? "tools")} textRef={textRef} completions={completions} />
            : <FilePane key={openFile} path={openFile} text={spec.files[openFile]} canEdit={canEdit} error={errorOf(`files.${openFile}`)} onChange={(text) => editor.setFile(openFile, text)}
                textRef={textRef} completions={completions} />}
        </Splitter.Pane>
        <Splitter.Pane defaultSize="340px" min="280px" max="720px" className={classes.inspector}>
          <SkillInspector spec={spec} items={items} catalogTools={known.tools} classification={classification} canEdit={canEdit} onJump={jump} onLink={link} />
        </Splitter.Pane>
      </SplitColumns>
      <ReferencesDrawer tab={refs} onTab={onRefs} onClose={() => onRefs(null)} data={data} toolsError={toolsError}
        canEdit={canEdit} readOnlyReason={readOnlyReason} onInsert={insert} onTools={editor.setTools} />
    </>
  );
}
