import { Alert, Box, Button, Group, Skeleton, Stack, Text } from "@mantine/core";
import { useHotkeys } from "@mantine/hooks";
import { ApiError } from "@staat-app/api-client/http";
import { IconAlertCircle } from "@tabler/icons-react";
import { useEffect, useMemo, useState } from "react";
import { NewSkillDialog } from "@/features/skills/NewSkillDialog";
import { skillChecks } from "@/features/skills/spec/skillChecks";
import { bundleSummary, sameBundle } from "@/features/skills/spec/skillDiff";
import type { SkillEntry } from "@/features/skills/skillSchema";
import { emptySkillsRoute, type SkillsRoute } from "@/features/skills/skillsRoute";
import type { SkillPageProps } from "@/features/skills/skillsUi";
import { ConfirmDialog } from "@/ui/entryUi";
import { isFullEntry, useAgentDefaults, useCatalogTools, useClassification, useRevisions, useSkill, useSkillList } from "@/features/skills/useSkills";
import { SkillChanges } from "./BundleDiff";
import { DeletedSkill } from "./DeletedSkill";
import { EditorHeader } from "./EditorHeader";
import { EditTab, useOpenFile } from "./EditTab";
import { PublishDialog } from "./PublishDialog";
import { SkillHistory } from "./SkillHistory";
import { SkillOverview } from "./SkillOverview";
import { useEditorActions } from "./useEditorActions";
import { useSkillEditor, useUnsavedSkillGuard } from "./useSkillEditor";
import classes from "@/features/skills/skills.module.css";

/*
 * A skill's page. It opens to read (the Overview); Edit opens the editor. This file loads the
 * skill and puts the parts together:
 *   EditorHeader       name, state, Edit or Done / Save draft / Publish… / ⋯, and the tabs
 *   SkillOverview      the skill to read: description, tools, instructions, files, "What the agent sees"
 *   EditTab            the editor: files column, SKILL.md or a file, Checks and "What the agent sees"
 *   ReferencesDrawer   tools, skills and files to insert (Ctrl/Cmd+K), with "/" in the text
 *   SkillChanges       the Changes tab (BundleDiff.tsx)
 *   SkillHistory       the History tab
 *   useEditorActions   save, publish, unpublish, delete, restore, with their toasts
 *   useSkillEditor     the draft being edited and what is unsaved
 */

function EditorSkeleton() {
  return (
    <Stack p="lg" gap="md" aria-busy="true" aria-label="Loading">
      <Skeleton h={28} w={280} />
      <Skeleton h={14} w={360} />
      <Group align="flex-start" gap="lg" wrap="nowrap">
        <Stack gap="xs" w={200}>{[0, 1, 2].map((i) => <Skeleton key={i} h={24} />)}</Stack>
        <Stack gap="md" style={{ flex: 1 }}>{[0, 1, 2].map((i) => <Skeleton key={i} h={80} />)}</Stack>
      </Group>
    </Stack>
  );
}

/** Loads the skill and shows its page; a deleted skill shows only its History, to restore it. */
export function SkillEditor(props: SkillPageProps) {
  const { route, go } = props;
  const skill = useSkill(route.name);
  if (skill.error) {
    if (skill.error instanceof ApiError && skill.error.status === 404) return <DeletedSkill {...props} />;
    return (
      <Box p="lg">
        <Alert color="red" variant="light" icon={<IconAlertCircle size={18} />} title={`Couldn't load ${route.name}`} maw={560}>
          <Stack gap="xs" align="flex-start">
            <Text size="sm">{skill.error.message}</Text>
            <Group gap="xs">
              <Button size="xs" variant="light" onClick={() => void skill.refetch()}>Try again</Button>
              <Button size="xs" variant="subtle" onClick={() => go(emptySkillsRoute())}>Back to the list</Button>
            </Group>
          </Stack>
        </Alert>
      </Box>
    );
  }
  if (!isFullEntry(skill.data)) return <EditorSkeleton />;
  return <EditorBody key={skill.data.name} {...props} entry={skill.data} />;
}

/** The loaded skill: header, the tab the URL names, and the dialogs. */
function EditorBody({ route, go, canEdit, readOnlyReason, entry }: SkillPageProps & { entry: SkillEntry }) {
  const editor = useSkillEditor(entry.draft);
  const { spec, dirty, saved, reset } = editor;
  const revisions = useRevisions(entry.name);
  const agents = useAgentDefaults();
  const catalogTools = useCatalogTools();
  const classification = useClassification(spec.tools);
  const skills = useSkillList();
  const [duplicating, setDuplicating] = useState(false);
  const { name, published } = entry;
  // The editor is for those who may edit; anyone else reads.
  const tab = route.tab === "edit" && !canEdit ? "view" : route.tab;
  const editing = tab === "edit";

  useUnsavedSkillGuard(dirty && canEdit, route, name);

  // Someone else saved meanwhile and we have no edits: show theirs.
  useEffect(() => {
    if (!dirty && !sameBundle(entry.draft, saved)) reset(entry.draft);
  }, [entry, dirty, saved, reset]);

  const known = useMemo(() => ({ tools: catalogTools.data, skills: skills.data }), [catalogTools.data, skills.data]);

  // What the server refused on the last save or publish, then the local checks.
  const items = useMemo(() => [
    ...editor.serverProblems.map((p, i) => ({ id: `server:${i}`, level: "error" as const, field: p.field, message: p.message })),
    ...skillChecks(spec, known),
  ], [editor.serverProblems, spec, known]);

  const nav = useOpenFile(route, go, spec);
  const act = useEditorActions({ entry, editor, route, go, canEdit, items, jump: nav.jump });
  const openRefs = (refs: SkillsRoute["refs"]) => go({ ...route, tab: "edit", refs }, "replace");
  // Also while typing in the editor: CodeMirror binds neither key. Reading, nothing opens the
  // editor by accident, and there is something to save only after leaving it with Done.
  useHotkeys([
    ["mod+S", () => { if (editing || dirty) void act.save(); }],
    ["mod+K", () => { if (editing) openRefs(route.refs ?? "tools"); }],
  ], [], true);

  const changes = useMemo(() => (published ? bundleSummary(published, spec) : null), [published, spec]);
  const agentIds = (agents.data ?? []).filter((r) => r.skills.includes(name)).map((r) => r.agentId);
  const nextRevision = (revisions.data?.[0]?.version ?? entry.publishedRevision ?? 0) + 1;

  return (
    <Box className={classes.page}>
      <EditorHeader entry={entry} state={dirty && published ? "changed" : entry.state} dirty={dirty} canEdit={canEdit} readOnlyReason={readOnlyReason}
        tab={tab} changes={changes} revisionCount={revisions.data?.length ?? 0} saving={act.busy && dirty}
        onBack={() => go(emptySkillsRoute())} onTab={(next) => go({ ...route, tab: next })}
        onEdit={() => go({ ...route, tab: "edit", revision: null })} onDone={() => go({ ...route, tab: "view", refs: null })}
        onSave={() => void act.save()} onPublish={() => void act.startPublish()} onDuplicate={() => setDuplicating(true)}
        onUnpublish={() => act.setConfirm("unpublish")} onDelete={() => act.setConfirm("delete")} />

      {tab === "view" && (
        <SkillOverview entry={entry} spec={spec} dirtyFiles={editor.dirtyFiles} nav={nav} catalogTools={catalogTools.data} classification={classification.data} agentIds={agentIds}
          onChanges={() => go({ ...route, tab: "changes" })} />
      )}
      {editing && (
        <EditTab editor={editor} items={items} nav={nav} canEdit={canEdit} readOnlyReason={readOnlyReason}
          refs={route.refs} onRefs={openRefs} known={known} classification={classification.data} toolsError={catalogTools.error?.message} />
      )}
      {tab === "changes" && (
        <Box className={classes.scroll} p="lg">
          <SkillChanges draft={spec} published={published} dirty={dirty} />
        </Box>
      )}
      {tab === "history" && (
        <SkillHistory name={name} draft={spec} publishedRevision={entry.publishedRevision} revision={route.revision} canEdit={canEdit} readOnlyReason={readOnlyReason}
          onSelect={(version) => go({ ...route, revision: version }, "replace")} onRestore={act.setRestoring} />
      )}

      <PublishDialog opened={act.confirm === "publish"} name={name} draft={spec} published={published} agentIds={agentIds} nextRevision={nextRevision}
        busy={act.busy} onClose={() => act.setConfirm(null)} onConfirm={() => void act.publish()} />
      <ConfirmDialog opened={act.confirm === "unpublish"} title={`Unpublish ${name}?`} confirmLabel="Unpublish" danger
        onCancel={() => act.setConfirm(null)} onConfirm={() => void act.unpublish()}>
        New conversations no longer get <b>{name}</b>. Conversations already running keep the revision they started with. The draft stays, so you can publish it again.
      </ConfirmDialog>
      <ConfirmDialog opened={act.confirm === "delete"} title={`Delete ${name}?`} confirmLabel={`Delete ${name}`} danger
        onCancel={() => act.setConfirm(null)} onConfirm={() => void act.remove()}>
        The draft is deleted and new conversations no longer get <b>{name}</b>. Its published revisions stay, so running conversations keep working.
      </ConfirmDialog>
      <ConfirmDialog opened={act.restoring !== null} title={`Restore revision ${act.restoring}?`} confirmLabel="Restore into the draft"
        onCancel={() => act.setRestoring(null)} onConfirm={() => act.restoring !== null && void act.restore(act.restoring)}>
        It replaces the saved draft{dirty ? ", and your unsaved edits are lost" : ""}. Publishing it is a separate step.
      </ConfirmDialog>
      <NewSkillDialog opened={duplicating} copyFrom={name} onClose={() => setDuplicating(false)}
        onCreated={(created) => go({ ...emptySkillsRoute(), name: created, tab: "edit" })} />
    </Box>
  );
}
