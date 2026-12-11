import { Alert, Badge, Box, Button, Group, Menu, Select, Skeleton, Splitter, Stack, Tabs, Text, Tooltip, UnstyledButton } from "@mantine/core";
import { useHotkeys } from "@mantine/hooks";
import { ApiError, type FieldProblem } from "@staat-app/api-client/http";
import { IconAlertCircle, IconArrowLeft, IconCircleX, IconDeviceFloppy, IconDots, IconEyeOff, IconFileText, IconRocket, IconTrash } from "@tabler/icons-react";
import { useEffect, useRef, useState } from "react";
import { setLeaveGuard } from "@/lib/leaveGuard";
import { CodeEditor, type CodeEditorHandle } from "@/ui/CodeEditor";
import { ConfirmDialog, CopyIcon, errorText, Panel, ReadOnlyNote, StateBadge, WhoWhen } from "@/ui/entryUi";
import { SplitColumns } from "@/ui/SplitColumns";
import { toast } from "@/ui/toast";
import { PromptChanges, PromptHistory } from "./PromptHistory";
import { fieldInsert, promptNameProblem, sourceOf, startingTemplate, templateProblem } from "./promptRows";
import { DEFAULT_PROMPT, type PromptEntry, type PromptList } from "./promptSchema";
import { emptyPromptsRoute, parsePromptsRoute, type PromptsRoute, samePrompt } from "./promptsRoute";
import { PROMPT_STATE_HINTS, type PromptPageProps, sourceText } from "./promptsUi";
import { usePromptActions, usePromptList, usePromptPreview, usePromptRevisions } from "./usePrompts";
import classes from "./prompts.module.css";

/*
 * One template's page: the template beside the text the API writes from it, the Changes against
 * what is published, and the History. A template that is not stored yet opens with the text that
 * writes the agent's prompt now, and is created by the first Save draft.
 */

const isMac = typeof navigator !== "undefined" && /Mac|iPhone|iPad/.test(navigator.platform);
const MOD_KEY = isMac ? "⌘" : "Ctrl";

/** Asks before leaving the template with unsaved edits; moving between its tabs is not leaving. */
function useUnsavedPromptGuard(dirty: boolean, here: PromptsRoute, name: string) {
  const hereRef = useRef(here);
  hereRef.current = here;
  useEffect(() => {
    if (!dirty) return;
    const onBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    const release = setLeaveGuard((nextSearch) => samePrompt(hereRef.current, parsePromptsRoute(new URLSearchParams(nextSearch)))
      || window.confirm(`Leave without saving? Your changes to the template of ${name} will be lost.`));
    return () => {
      window.removeEventListener("beforeunload", onBeforeUnload);
      release();
    };
  }, [dirty, name]);
}

/** Loads the templates and shows the one the URL names. */
export function PromptEditor(props: PromptPageProps) {
  const { route, go } = props;
  const list = usePromptList();
  const name = route.name ?? "";
  const back = <Button size="xs" variant="subtle" onClick={() => go(emptyPromptsRoute())}>Back to the list</Button>;

  const nameProblem = promptNameProblem(name);
  if (nameProblem) {
    return (
      <Box p="lg">
        <Alert color="orange" variant="light" icon={<IconAlertCircle size={18} />} title={`"${name}" cannot be a template's name`} maw={560}>
          <Stack gap="xs" align="flex-start"><Text size="sm">{nameProblem}</Text>{back}</Stack>
        </Alert>
      </Box>
    );
  }
  if (list.error) {
    return (
      <Box p="lg">
        <Alert color="red" variant="light" icon={<IconAlertCircle size={18} />} title="Couldn't load the templates" maw={560}>
          <Stack gap="xs" align="flex-start">
            <Text size="sm">{list.error.message}</Text>
            <Group gap="xs"><Button size="xs" variant="light" onClick={() => void list.refetch()}>Try again</Button>{back}</Group>
          </Stack>
        </Alert>
      </Box>
    );
  }
  if (!list.data) {
    return (
      <Stack p="lg" gap="md" aria-busy="true" aria-label="Loading">
        <Skeleton h={28} w={280} />
        <Skeleton h={14} w={360} />
        <Group align="flex-start" gap="lg" wrap="nowrap">
          <Skeleton h={320} style={{ flex: 1 }} />
          <Skeleton h={320} w={360} />
        </Group>
      </Stack>
    );
  }
  return <EditorBody key={name} {...props} name={name} list={list.data} entry={list.data.items.find((item) => item.name === name) ?? null} />;
}

/** What is wrong with the template, one line each: ours, the API's on the last save or publish, or the preview's. */
function Problems({ items }: { items: string[] }) {
  return (
    <Stack gap={4} role="alert">
      {items.map((message) => (
        <Group key={message} gap={6} wrap="nowrap" align="flex-start">
          <Box mt={2} c="red.7" style={{ flexShrink: 0 }}><IconCircleX size={15} /></Box>
          <Text size="sm" style={{ overflowWrap: "anywhere" }}>{message}</Text>
        </Group>
      ))}
    </Stack>
  );
}

/** The text the API wrote from the template, or why there is none (yet). `from` says what it was written from. */
function PromptText({ preview, from }: { preview: ReturnType<typeof usePromptPreview>; from: string }) {
  if (preview.error) {
    return (
      <Stack gap={6} align="flex-start">
        <Text size="sm" c="red.7">{preview.error.message}</Text>
        <Button size="compact-xs" variant="light" onClick={() => void preview.refetch()}>Try again</Button>
      </Stack>
    );
  }
  if (!preview.data) return <Text size="sm" c="dimmed">Asking the API…</Text>;
  if (!preview.data.text.trim()) return <Text size="sm" c="dimmed">The template writes nothing now: no tool or skill it names is published.</Text>;
  return (
    <>
      <pre className={classes.promptText} data-stale={preview.stale || undefined} aria-label="The prompt text">{preview.data.text}</pre>
      <Group justify="space-between" wrap="nowrap">
        <Text size="xs" c="dimmed">{from}</Text>
        <CopyIcon value={preview.data.text} label="Copy the text" />
      </Group>
    </>
  );
}

function EditorBody({ route, go, canEdit, readOnlyReason, agents, name, list, entry }: PromptPageProps & { name: string; list: PromptList; entry: PromptEntry | null }) {
  const actions = usePromptActions();
  const revisions = usePromptRevisions(name);
  const isDefault = name === DEFAULT_PROMPT;
  const agentName = agents?.find((agent) => agent.id === name)?.name ?? "";

  // `base` is what the text is compared with: the saved draft, or for a template that is not
  // stored yet the text that writes the agent's prompt now.
  const savedText = entry ? entry.draft.template : null;
  const [base, setBase] = useState(() => savedText ?? startingTemplate(name, list));
  const [text, setText] = useState(base);
  const dirty = text !== base;
  const reset = (next: string) => {
    setBase(next);
    setText(next);
  };
  // Someone else saved meanwhile and we have no edits: show theirs.
  useEffect(() => {
    if (!dirty && savedText !== null && savedText !== base) reset(savedText);
  }, [dirty, savedText, base]);

  const [serverProblems, setServerProblems] = useState<FieldProblem[]>([]);
  const [confirm, setConfirm] = useState<"publish" | "unpublish" | "delete" | null>(null);
  const [restoring, setRestoring] = useState<number | null>(null);
  // "default" is written for whichever agent is chosen here: its skills differ per agent.
  const [previewFor, setPreviewFor] = useState<string | null>(null);
  const previewAgent = isDefault ? (previewFor ?? DEFAULT_PROMPT) : name;
  const editorRef = useRef<CodeEditorHandle>(null);

  const tab = route.tab;
  const local = templateProblem(text);
  const preview = usePromptPreview(text, previewAgent, canEdit && tab === "edit" && !local);
  const published = entry?.published?.template ?? null;
  const source = sourceOf(name, list.items);
  const state = entry ? (dirty && entry.published ? "changed" : entry.state) : null;
  /** Nothing to publish: the draft is what is published. */
  const upToDate = !dirty && entry?.state === "published";

  useUnsavedPromptGuard(dirty && canEdit, route, name);

  const problems = local ? [local]
    : serverProblems.length > 0 ? serverProblems.map((p) => p.message)
    : (preview.data?.problems ?? []).map((p) => p.message);

  /** A 422: its problems show beside the template. False for any other error. */
  const showServerProblems = (error: unknown, title: string): boolean => {
    if (!(error instanceof ApiError) || error.problems.length === 0) return false;
    setServerProblems(error.problems);
    toast.error(title, error.problems[0].message);
    go({ ...route, tab: "edit", revision: null }, "replace");
    return true;
  };

  const save = async (): Promise<boolean> => {
    if (!canEdit) return false;
    try {
      const result = await actions.save({ name, template: text });
      reset(result.draft.template);
      setServerProblems([]);
      toast.success("Draft saved", result.state === "published" ? undefined : "Not published yet: the agents' prompts have not changed.");
      return true;
    } catch (error) {
      if (!showServerProblems(error, "Not saved")) toast.error("Not saved", errorText(error));
      return false;
    }
  };

  /** Publish…: refuses while the template has a problem, saves unsaved edits, then asks. */
  const startPublish = async () => {
    const blocking = local ?? (!preview.stale ? preview.data?.problems[0]?.message : undefined);
    if (blocking) {
      toast.error("Not published", blocking);
      return;
    }
    if ((dirty || !entry) && !(await save())) return;
    setConfirm("publish");
  };

  // The dialog stays open, its button spinning, until the API answers.
  const publish = async () => {
    try {
      const result = await actions.publish(name);
      reset(result.draft.template);
      setServerProblems([]);
      setConfirm(null);
      toast.success("Published", isDefault ? "Agents without a published template of their own get its text from their next request." : `${name} gets its text from its next request.`);
    } catch (error) {
      setConfirm(null);
      if (!showServerProblems(error, "Not published")) toast.error("Not published", errorText(error));
    }
  };

  const unpublish = async () => {
    setConfirm(null);
    try {
      await actions.unpublish(name);
      toast.success("Unpublished", "The draft stays.");
    } catch (error) {
      toast.error("Not unpublished", errorText(error));
    }
  };

  const remove = async () => {
    setConfirm(null);
    try {
      await actions.remove(name);
      setText(base); // nothing unsaved any more: leave without asking
      toast.success("Deleted", "Its published revisions stay in the History.");
      go(emptyPromptsRoute(), "replace");
    } catch (error) {
      toast.error("Not deleted", errorText(error));
    }
  };

  const restore = async (version: number) => {
    setRestoring(null);
    try {
      const result = await actions.restore({ name, version });
      reset(result.draft.template);
      setServerProblems([]);
      toast.success("Restored into the draft", `Version ${version} is the draft now. Publishing it is a separate step.`);
      go({ ...route, tab: "changes", revision: null });
    } catch (error) {
      toast.error("Not restored", errorText(error));
    }
  };

  // Also while typing in the editor: CodeMirror does not bind the key.
  useHotkeys([["mod+S", () => { if (dirty || !entry) void save(); }]], [], true);

  const publishHint = upToDate ? "Already published as it is" : dirty || !entry ? "Saves the draft first" : "The agents get its text from their next request";
  const previewAgents = [DEFAULT_PROMPT, ...(agents ?? []).map((agent) => agent.id).filter((id) => id !== DEFAULT_PROMPT)];
  const fallback = sourceOf(DEFAULT_PROMPT, list.items) === "default" ? "the default template" : "the built-in template";

  return (
    <Box className={classes.page}>
      <Box className={classes.pageHeader} pb={0}>
        <Group justify="space-between" wrap="wrap" gap="sm" align="flex-start">
          <Group gap="sm" wrap="nowrap" style={{ minWidth: 0 }} align="flex-start">
            <Tooltip label="All agents">
              <Button variant="subtle" color="gray" size="compact-sm" px={4} onClick={() => go(emptyPromptsRoute())} aria-label="Back to all agents"><IconArrowLeft size={18} /></Button>
            </Tooltip>
            <Stack gap={2} style={{ minWidth: 0 }}>
              <Group gap="xs" wrap="nowrap">
                <Text fw={700} fz="lg" ff="monospace" style={{ overflowWrap: "anywhere" }}>{name}</Text>
                {agentName && agentName !== name && <Text size="sm" c="dimmed" truncate>{agentName}</Text>}
                {state ? <StateBadge state={state} hints={PROMPT_STATE_HINTS} /> : <Badge size="sm" color="gray" variant="outline" radius="sm">No template of its own</Badge>}
                {dirty && canEdit && (
                  <Tooltip label={`Not saved. ${MOD_KEY}+S saves the draft.`}>
                    <Badge size="sm" color="yellow" variant="light" radius="sm">Unsaved changes</Badge>
                  </Tooltip>
                )}
              </Group>
              <Group gap="sm">
                <Text size="xs" c="dimmed">{isDefault ? sourceText(name, source) : `Its prompt is written by: ${sourceText(name, source).toLowerCase()}`}</Text>
                {entry && <WhoWhen by={entry.updatedBy} name={entry.updatedByName} at={entry.updatedAt} verb="Draft saved" />}
                {entry?.publishedAt && <WhoWhen by={entry.publishedBy} name={entry.publishedByName} at={entry.publishedAt} verb="published" />}
              </Group>
            </Stack>
          </Group>
          {canEdit && (
            <Group gap="xs" wrap="nowrap">
              <Tooltip label={`${MOD_KEY}+S`}>
                <Button variant="default" leftSection={<IconDeviceFloppy size={16} />} onClick={() => void save()} disabled={!dirty && !!entry} loading={actions.busy && confirm === null}>
                  Save draft
                </Button>
              </Tooltip>
              <Tooltip label={publishHint}>
                <Button leftSection={<IconRocket size={16} />} onClick={() => void startPublish()} disabled={upToDate}>Publish…</Button>
              </Tooltip>
              <Menu position="bottom-end">
                <Menu.Target>
                  <Button variant="default" px={8} aria-label="More actions"><IconDots size={16} /></Button>
                </Menu.Target>
                <Menu.Dropdown>
                  <Menu.Item leftSection={<IconFileText size={14} />} disabled={text === list.builtinTemplate}
                    onClick={() => { setText(list.builtinTemplate); go({ ...route, tab: "edit", revision: null }, "replace"); }}>
                    Start again from the built-in template
                  </Menu.Item>
                  <Menu.Item leftSection={<IconEyeOff size={14} />} disabled={!entry?.published} onClick={() => setConfirm("unpublish")}>Unpublish…</Menu.Item>
                  <Menu.Divider />
                  <Menu.Item color="red" leftSection={<IconTrash size={14} />} disabled={!entry} onClick={() => setConfirm("delete")}>Delete…</Menu.Item>
                </Menu.Dropdown>
              </Menu>
            </Group>
          )}
        </Group>
        {!canEdit && <Box mt={6}><ReadOnlyNote reason={readOnlyReason} /></Box>}
        <Tabs value={tab} onChange={(value) => value && go({ ...route, tab: value as PromptsRoute["tab"], revision: null })} mt={6}>
          <Tabs.List style={{ borderBottom: 0 }}>
            <Tabs.Tab value="edit">Template</Tabs.Tab>
            <Tabs.Tab value="changes" rightSection={published !== null && published !== text ? <Badge size="xs" variant="light" color="orange">changed</Badge> : undefined}>Changes</Tabs.Tab>
            <Tabs.Tab value="history" rightSection={revisions.data?.length ? <Badge size="xs" variant="light" color="gray">{revisions.data.length}</Badge> : undefined}>History</Tabs.Tab>
          </Tabs.List>
        </Tabs>
      </Box>

      {tab === "edit" && (
        <SplitColumns storageKey="prompts.edit" stackBelow="wide">
          {/* The CSS minimum holds where a kept width is too much for a narrower window. */}
          <Splitter.Pane defaultSize={100} min={30} miw="30%" className={classes.main}>
            <Stack gap="sm">
              {!entry && (
                <Alert color="gray" variant="light" py="xs">
                  {isDefault
                    ? "No default template is stored: agents without their own get the built-in template's text. This is that template; save it as a draft to change it."
                    : `${name} has no template of its own: its prompt is written by ${source === "default" ? "the default template" : "the built-in template"}. This is that template; save it as a draft to give ${name} its own.`}
                </Alert>
              )}
              <CodeEditor ref={editorRef} value={text} readOnly={!canEdit} minHeight={420} ariaLabel={`Prompt template of ${name}`}
                onChange={(next) => { setText(next); if (serverProblems.length > 0) setServerProblems([]); }} />
              <Text size="xs" c="dimmed">
                A Jinja template: {"{{ … }}"} puts a value in, {"{% for … %}"} and {"{% if … %}"} repeat and leave out. A name it misspells is an error, not an empty place.
              </Text>
            </Stack>
          </Splitter.Pane>
          <Splitter.Pane defaultSize="480px" min="320px" max="900px" className={classes.side}>
            <Stack gap="sm">
              <Panel title="What the agent gets"
                right={preview.data && problems.length === 0 ? <Text size="xs" c="dimmed">{preview.data.length.toLocaleString()} / {preview.data.limit.toLocaleString()} characters</Text> : undefined}>
                <Stack gap="xs">
                  {isDefault && canEdit && (
                    <Select size="xs" label="Written for the agent" data={previewAgents} value={previewAgent} allowDeselect={false}
                      onChange={(value) => setPreviewFor(value)} description="The skills in the text are that agent's default skills." />
                  )}
                  {problems.length > 0 ? <Problems items={problems} />
                    : !canEdit ? <Text size="sm" c="dimmed">Only a catalog admin can have the API write the text from a template.</Text>
                    : <PromptText preview={preview} from={`From the tools and skills as they are published now${isDefault ? "" : `, with the default skills of ${name}`}.`} />}
                </Stack>
              </Panel>
              <Panel title="What a template may use">
                <Stack gap={2}>
                  {Object.entries(list.fields).map(([field, holds]) => (
                    <UnstyledButton key={field} className={classes.field} disabled={!canEdit} onClick={() => editorRef.current?.insertText(fieldInsert(field))}
                      aria-label={`Insert ${field}`}>
                      <Text size="sm" ff="monospace" fw={600}>{field}</Text>
                      <Text size="xs" c="dimmed">{holds}</Text>
                    </UnstyledButton>
                  ))}
                </Stack>
              </Panel>
            </Stack>
          </Splitter.Pane>
        </SplitColumns>
      )}
      {tab === "changes" && (
        <Box className={classes.scroll} p="lg">
          <PromptChanges draft={text} published={published} dirty={dirty} />
        </Box>
      )}
      {tab === "history" && (
        <PromptHistory name={name} draft={text} published={published} revision={route.revision} canEdit={canEdit}
          onSelect={(version) => go({ ...route, revision: version }, "replace")} onRestore={setRestoring} />
      )}

      <ConfirmDialog opened={confirm === "publish"} title={`Publish the template of ${name}?`} confirmLabel="Publish" busy={actions.busy}
        onCancel={() => setConfirm(null)} onConfirm={() => void publish()}>
        {isDefault
          ? "Every agent without a published template of its own gets this template's text from its next request, in running conversations too."
          : <>The prompt of <b>{name}</b> is written by this template from its next request, in running conversations too.</>}
      </ConfirmDialog>
      <ConfirmDialog opened={confirm === "unpublish"} title={`Unpublish the template of ${name}?`} confirmLabel="Unpublish" danger
        onCancel={() => setConfirm(null)} onConfirm={() => void unpublish()}>
        {isDefault
          ? "Agents without a published template of their own get the built-in template's text. The draft stays, so you can publish it again."
          : <>The prompt of <b>{name}</b> is written by {fallback} again. The draft stays, so you can publish it again.</>}
      </ConfirmDialog>
      <ConfirmDialog opened={confirm === "delete"} title={`Delete the template of ${name}?`} confirmLabel="Delete" danger
        onCancel={() => setConfirm(null)} onConfirm={() => void remove()}>
        The draft is deleted{entry?.published ? <>, and the prompt is written by {isDefault ? "the built-in template" : fallback} again</> : ""}. Its published revisions stay.
      </ConfirmDialog>
      <ConfirmDialog opened={restoring !== null} title={`Restore version ${restoring}?`} confirmLabel="Restore into the draft"
        onCancel={() => setRestoring(null)} onConfirm={() => restoring !== null && void restore(restoring)}>
        It replaces the saved draft{dirty ? ", and your unsaved edits are lost" : ""}. Publishing it is a separate step.
      </ConfirmDialog>
    </Box>
  );
}
