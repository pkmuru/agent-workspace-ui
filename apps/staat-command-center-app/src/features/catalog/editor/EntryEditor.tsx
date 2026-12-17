import { Alert, Anchor, Badge, Box, Button, Group, Loader, Menu, Modal, Skeleton, Splitter, Stack, Tabs, Text, ThemeIcon, Tooltip } from "@mantine/core";
import { useHotkeys } from "@mantine/hooks";
import { ApiError } from "@staat-app/api-client/http";
import { IconAlertCircle, IconArrowLeft, IconCircleCheck, IconClock, IconCopy, IconDots, IconDeviceFloppy, IconEyeOff, IconLock, IconRocket, IconTrash } from "@tabler/icons-react";
import { type ReactNode, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { config } from "@/config";
import { type CatalogRoute, emptyCatalogRoute } from "@/features/catalog/catalogRoute";
import { CATALOG_STATE_HINTS, JsonField } from "@/features/catalog/catalogUi";
import { StateBadge, WhoWhen } from "@/ui/entryUi";
import { AgentView, AppHostPanel, BackendRequestPanel, ChecksPanel, linkedByText, NotServedNote, type ProblemItem, skillsLinking, toolsUsing, UsedByPanel, UsedBySkillsPanel } from "@/features/catalog/Inspector";
import type { CatalogEntry, CatalogKind, CatalogRevision } from "@/features/catalog/spec/catalogSchema";
import { appChecks, backendChecks, toolChecks, withApiProblems } from "@/features/catalog/spec/checks";
import { specText } from "@/features/catalog/spec/diff";
import { diffLines, summarize } from "@/lib/diff";
import { type Section, SECTION_LABELS, focusField, sectionOf, sectionsOf } from "@/features/catalog/spec/fields";
import { sameJson } from "@/features/catalog/spec/schemaProperties";
import { notServedReason } from "@/features/catalog/spec/served";
import { copyName, OPEN_APP_STARTER, startersFor, toolOpeningApp } from "@/features/catalog/spec/starters";
import { AppTestPanel } from "@/features/catalog/test-panel/AppTestPanel";
import { MOD_KEY, TestPanel } from "@/features/catalog/test-panel/TestPanel";
import { useCatalogActions, useCatalogEntry, useCatalogList, useCatalogOptions, usePublishedCatalog, useReadOnlyReason, useSkillLinks, useToolCheck } from "@/features/catalog/useCatalog";
import { SplitColumns } from "@/ui/SplitColumns";
import { toast } from "@/ui/toast";
import { AppBasics } from "./AppForm";
import { BackendAdvanced, BackendAuth, BackendBasics } from "./BackendForm";
import { ChangesView, HistoryView } from "./EntryHistory";
import { ArgumentsSection, BasicsSection, CallSection, type FormProps, ResponseSection } from "./ToolForm";
import { type Editor, useEditor, useUnsavedGuard } from "./useEditor";
import { type LiveState, useLiveWatch } from "./useLiveWatch";
import classes from "@/features/catalog/catalog.module.css";

type Go = (route: CatalogRoute, mode?: "push" | "replace") => void;
const LABEL: Record<CatalogKind, string> = { tools: "tool", backends: "backend", apps: "app" };

/** The catalog name of a spec: `<group>_<name>` for a tool. */
export function entryNameOf(kind: CatalogKind, spec: Record<string, unknown>): string {
  return kind === "tools" ? `${String(spec.group ?? "")}_${String(spec.name ?? "")}` : String(spec.name ?? "");
}

function EditorSkeleton() {
  return (
    <Stack p="lg" gap="md" aria-busy="true" aria-label="Loading">
      <Skeleton h={28} w={280} />
      <Skeleton h={14} w={360} />
      <Group gap="xs">{[0, 1, 2, 3, 4].map((i) => <Skeleton key={i} h={30} w={90} />)}</Group>
      <Group align="flex-start" gap="lg" wrap="nowrap">
        <Stack gap="md" style={{ flex: 7 }}>{[0, 1, 2, 3].map((i) => <Skeleton key={i} h={64} />)}</Stack>
        <Stack gap="md" style={{ flex: 5 }}>{[0, 1].map((i) => <Skeleton key={i} h={140} />)}</Stack>
      </Group>
    </Stack>
  );
}

/** Loads the entry (or builds the new one from its starter or copy), then shows the editor. */
export function EntryEditor({ route, go, canEdit, openSkill }: { route: CatalogRoute; go: Go; canEdit: boolean; openSkill: (name: string) => void }) {
  const { kind } = route;
  const entry = useCatalogEntry(kind, route.name);
  const copySource = useCatalogEntry(kind, route.newFrom === "copy" ? route.from : null);
  // "Open an app": a new tool that opens this app (?catalog=tools&new=open-app&from=<app>).
  const openedApp = useCatalogEntry("apps", kind === "tools" && route.newFrom === OPEN_APP_STARTER ? route.from : null);
  const list = useCatalogList(kind);
  const backends = useCatalogList("backends");

  // A new entry keeps its editor (and test results) when its first save gives it a name.
  const savedAs = useRef<string | null>(null);
  const routeKey = route.name ?? `new:${route.newFrom}:${route.from}`;
  const instance = useRef(routeKey);
  const lastRouteKey = useRef(routeKey);
  if (routeKey !== lastRouteKey.current) {
    if (!route.name || route.name !== savedAs.current) instance.current = routeKey;
    savedAs.current = null;
    lastRouteKey.current = routeKey;
  }

  const backToList = () => go(emptyCatalogRoute(kind));
  let initial: Record<string, unknown> | null = null;
  let current: CatalogEntry | null = null;

  if (route.name) {
    if (entry.error) {
      const missing = entry.error instanceof ApiError && entry.error.status === 404;
      const showHistory = missing && route.tab === "history";
      return (
        <Box className={classes.page}>
          <Box p="lg" className={showHistory ? classes.pageHeader : undefined}>
            <Alert color={missing ? "orange" : "red"} variant="light" icon={<IconAlertCircle size={18} />} maw={560}
              title={missing ? `There is no ${LABEL[kind]} ${route.name}` : `Couldn't load ${route.name}`}>
              <Stack gap="xs" align="flex-start">
                <Text size="sm">{missing ? "It may have been deleted. Its published revisions are kept: restore one to bring it back." : entry.error.message}</Text>
                <Group gap="xs">
                  <Button size="xs" variant="light" onClick={backToList}>Back to the list</Button>
                  {missing && !showHistory && <Button size="xs" variant="subtle" onClick={() => go({ ...route, tab: "history" })}>Show its history</Button>}
                </Group>
              </Stack>
            </Alert>
          </Box>
          {/* Below the alert, as wide as the page: the same split panel as the History tab. */}
          {showHistory && <DeletedHistory route={route} go={go} canEdit={canEdit} />}
        </Box>
      );
    }
    if (!entry.data) return <EditorSkeleton />;
    current = entry.data;
    initial = entry.data.draft;
  } else if (route.newFrom === "copy") {
    if (copySource.error) return <Box p="lg"><Alert color="red" variant="light" title={`Couldn't copy ${route.from}`}>{copySource.error.message}</Alert></Box>;
    if (!copySource.data || list.isPending) return <EditorSkeleton />;
    const taken = new Set((list.data ?? []).map((e) => e.name));
    const source = copySource.data.draft;
    initial = kind === "tools"
      ? { ...source, name: copyName(String(source.name ?? ""), (n) => taken.has(`${String(source.group ?? "")}_${n}`)) }
      : { ...source, name: copyName(String(source.name ?? ""), (n) => taken.has(n)) };
  } else if (kind === "tools" && route.newFrom === OPEN_APP_STARTER) {
    if (!route.from || openedApp.error) {
      return <Box p="lg"><Alert color="orange" variant="light" title={route.from ? `Couldn't load the app ${route.from}` : "No app chosen"}>
        <Stack gap="xs" align="flex-start">
          {openedApp.error && <Text size="sm">{openedApp.error.message}</Text>}
          <Button size="xs" variant="light" onClick={() => go({ ...emptyCatalogRoute(kind), newFrom: "1" })}>Choose a starter</Button>
        </Stack>
      </Alert></Box>;
    }
    if (!openedApp.data || list.isPending) return <EditorSkeleton />;
    const taken = new Set((list.data ?? []).map((e) => e.name));
    const tool = toolOpeningApp({ name: openedApp.data.name, spec: openedApp.data.published ?? openedApp.data.draft });
    initial = taken.has(`${tool.group}_${tool.name}`) ? { ...tool, name: copyName(tool.name, (n) => taken.has(`${tool.group}_${n}`)) } : tool;
  } else {
    if (kind === "tools" && backends.isPending) return <EditorSkeleton />;
    const starter = startersFor(kind).find((s) => s.id === route.newFrom);
    if (!starter) {
      return <Box p="lg"><Alert color="orange" variant="light" title="Unknown starter">
        <Button size="xs" variant="light" onClick={() => go({ ...emptyCatalogRoute(kind), newFrom: "1" })}>Choose a starter</Button>
      </Alert></Box>;
    }
    const firstBackend = backends.data?.find((b) => b.published)?.name ?? backends.data?.[0]?.name ?? "";
    initial = starter.build(route.from ?? firstBackend);
  }

  return (
    <EditorBody key={instance.current} route={route} go={go} canEdit={canEdit} openSkill={openSkill} entry={current} initial={initial}
      takenNames={list.data?.map((e) => e.name) ?? []} onSavedNew={(name) => (savedAs.current = name)} />
  );
}

function DeletedHistory({ route, go, canEdit }: { route: CatalogRoute; go: Go; canEdit: boolean }) {
  const actions = useCatalogActions(route.kind);
  return (
    <HistoryView kind={route.kind} name={route.name} draft={{}} published={null} revision={route.revision} canEdit={canEdit}
      onSelect={(version) => go({ ...route, revision: version }, "replace")}
      onRestore={async (revision) => {
        try {
          await actions.restore({ name: route.name!, version: revision.version });
          toast.success("Restored into the draft", `Version ${revision.version} is the draft again; publish it to serve it.`);
          go({ ...route, tab: "edit", revision: null });
        } catch (error) {
          toast.error("Couldn't restore", error instanceof Error ? error.message : String(error));
        }
      }} />
  );
}

type Confirm = { kind: "delete" } | { kind: "unpublish" } | { kind: "restore"; revision: CatalogRevision } | null;

function LiveLine({ state, onDismiss, onOpenBackend }: { state: LiveState; onDismiss: () => void; onOpenBackend: (name: string) => void }) {
  let content: ReactNode;
  if (state.phase === "excluded") {
    content = (
      <><ThemeIcon size={16} color="yellow" variant="transparent"><IconAlertCircle size={16} /></ThemeIcon>
        <Text size="xs">
          Published, but the MCP server will not serve it: {state.reason.message}
          {state.reason.backend && <>{" "}<Anchor component="button" type="button" size="xs" onClick={() => onOpenBackend(state.reason.backend!)}>Open {state.reason.backend}</Anchor></>}
        </Text></>
    );
  } else if (state.phase === "waiting") {
    content = <><Loader size={12} /> <Text size="xs">Published. Waiting for the MCP server to load it (usually within 10 s)…</Text></>;
  } else if (state.phase === "live") {
    content = <><ThemeIcon size={16} color="teal" variant="transparent"><IconCircleCheck size={16} /></ThemeIcon><Text size="xs" c="teal.8" fw={700}>Live on the MCP server</Text><Text size="xs" c="dimmed">after {state.seconds} s, catalog {state.target.slice(0, 8)}</Text>
      {state.skipped > 0 && <Text size="xs" c="yellow.8">· it skipped {state.skipped} of the tools it got; its log says which and why</Text>}</>;
  } else if (state.phase === "late") {
    content = (
      <><ThemeIcon size={16} color="yellow" variant="transparent"><IconClock size={16} /></ThemeIcon>
        <Text size="xs">
          Not live yet after {config.catalog.liveWaitSeconds} s (it serves {state.served ? state.served.slice(0, 8) : "no catalog"}, published is {state.target.slice(0, 8)}).
          It normally loads within catalog.refresh_seconds (10 s); see its /health and log.
        </Text></>
    );
  } else {
    content = <><ThemeIcon size={16} color="gray" variant="transparent"><IconEyeOff size={16} /></ThemeIcon><Text size="xs" c="dimmed">Published. Whether the MCP server serves it is unknown: {state.reason}</Text></>;
  }
  return (
    <Group gap={6} wrap="nowrap" py={4} align="flex-start">
      {content}
      {state.phase !== "waiting" && <Anchor component="button" type="button" size="xs" c="dimmed" onClick={onDismiss}>dismiss</Anchor>}
    </Group>
  );
}

interface BodyProps {
  route: CatalogRoute;
  go: Go;
  canEdit: boolean;
  openSkill: (name: string) => void;
  entry: CatalogEntry | null;
  initial: Record<string, unknown>;
  takenNames: string[];
  onSavedNew: (name: string) => void;
}

function EditorBody({ route, go, canEdit, openSkill, entry, initial, takenNames, onSavedNew }: BodyProps) {
  const { kind } = route;
  const editor: Editor = useEditor(initial, entry ? entry.draft : null);
  const { spec, dirty } = editor;
  const actions = useCatalogActions(kind);
  const backends = useCatalogList("backends");
  const tools = useCatalogList("tools");
  const apps = useCatalogList("apps");
  const skillLinks = useSkillLinks(kind === "tools");
  const live = useLiveWatch();
  const [confirm, setConfirm] = useState<Confirm>(null);
  const [testProblems, setTestProblems] = useState<{ field: string; message: string }[]>([]);
  const isNew = !entry;
  const readOnly = useReadOnlyReason();
  const name = entryNameOf(kind, spec);
  const savedName = entry?.name ?? null;
  const section: Section = route.section ?? "basics";
  const published = entry?.published ?? null;
  // A tool needs it for its checks too: "Not for" may name a tool that agents don't get.
  const publishedCatalog = usePublishedCatalog(!!published || kind === "tools");

  useUnsavedGuard(dirty && canEdit, route, savedName ?? `the new ${LABEL[kind]}`);

  // Someone else saved meanwhile and we have no edits: show theirs.
  const { reset, saved } = editor;
  useEffect(() => {
    if (entry && !dirty && saved && !sameJson(entry.draft, saved)) reset(entry.draft);
  }, [entry, dirty, saved, reset]);

  // The tool as the API sees it: what the agent reads, and what publishing would refuse.
  const toolCheck = useToolCheck(spec, kind === "tools");
  const options = useCatalogOptions(kind === "tools");

  // ---- problems ----
  const checks = useMemo(() => {
    let list = kind === "tools"
      ? toolChecks(spec, { backends: backends.data, apps: apps.data, tools: tools.data, published: publishedCatalog.data, jsonErrors: editor.jsonErrors, contextVariables: options.data?.contextVariables })
      : kind === "apps" ? appChecks(spec, { jsonErrors: editor.jsonErrors, tools: tools.data })
      : backendChecks(spec, { jsonErrors: editor.jsonErrors });
    if (kind === "tools") {
      // What only the API can say, while typing: a draft it cannot read (422), else what publishing would refuse.
      const fromApi = toolCheck.data?.problems ?? (toolCheck.error instanceof ApiError ? toolCheck.error.problems : []);
      list = withApiProblems(list, fromApi, editor.serverProblems);
    }
    if (isNew && takenNames.includes(name)) {
      list.unshift({ id: "taken", level: "error", field: "name", message: `A ${LABEL[kind]} named ${name} exists already: saving would overwrite it. Choose another name.` });
    }
    return list;
  }, [kind, spec, backends.data, apps.data, tools.data, publishedCatalog.data, editor.jsonErrors, editor.serverProblems, toolCheck.data, toolCheck.error, isNew, takenNames, name, options.data]);

  const items: ProblemItem[] = useMemo(() => [
    ...editor.serverProblems.map((p, i) => ({ id: `server:${i}`, level: "error" as const, field: p.field, message: p.message, source: p.source })),
    ...testProblems.map((p, i) => ({ id: `test:${i}`, level: "error" as const, field: p.field, message: p.message, source: "test" as const })),
    ...checks.map((c) => ({ ...c, source: "check" as const })),
  ], [editor.serverProblems, testProblems, checks]);

  const errorOf = useCallback((field: string) => items.find((i) => i.level === "error" && (i.field === field || i.field.startsWith(`${field}.`)))?.message, [items]);

  const pendingFocus = useRef<string | null>(null);
  const jump = useCallback((field: string) => {
    const target = sectionOf(kind, field);
    pendingFocus.current = field || null;
    if (route.tab !== "edit" || section !== target) go({ ...route, tab: "edit", section: target, test: false });
    else if (field) focusField(field);
  }, [kind, route, section, go]);
  useEffect(() => {
    const field = pendingFocus.current;
    if (!field || route.tab !== "edit") return;
    const id = requestAnimationFrame(() => {
      if (focusField(field)) pendingFocus.current = null;
    });
    return () => cancelAnimationFrame(id);
  });

  // ---- actions ----
  const save = useCallback(async (): Promise<string | null> => {
    if (!canEdit) return null;
    const firstJson = editor.jsonErrors[0];
    if (firstJson) {
      toast.error("Not saved", `${firstJson.field} is not valid JSON yet.`);
      jump(firstJson.field);
      return null;
    }
    const taken = checks.find((c) => c.id === "taken");
    if (taken) {
      toast.error("Not saved", taken.message);
      jump("name");
      return null;
    }
    try {
      const saved = await actions.save({ name, spec });
      editor.reset(saved.draft);
      editor.setServerProblems([]);
      if (isNew) {
        onSavedNew(saved.name);
        go({ ...route, name: saved.name, newFrom: null, from: null }, "replace");
      }
      toast.success("Draft saved", saved.state === "changed" ? "Not published yet: agents still get the published version." : undefined);
      return saved.name;
    } catch (error) {
      if (error instanceof ApiError && error.problems.length > 0) {
        editor.setServerProblems(error.problems.map((p) => ({ ...p, source: "save" })));
        toast.error("Not saved", `${error.problems.length === 1 ? "1 problem" : `${error.problems.length} problems`}: see Checks.`);
      } else toast.error("Not saved", error instanceof Error ? error.message : String(error));
      return null;
    }
  }, [canEdit, editor, checks, actions, name, spec, isNew, onSavedNew, go, route, jump]);

  const publish = useCallback(async () => {
    if (!canEdit) return;
    const target = dirty ? await save() : savedName;
    if (!target) return;
    try {
      const result = await actions.publish(target);
      editor.reset(result.draft);
      editor.setServerProblems([]);
      setTestProblems([]);
      toast.success("Published", `${target} is published.`);
      void live.watch(kind, target);
    } catch (error) {
      if (error instanceof ApiError && error.problems.length > 0) {
        editor.setServerProblems(error.problems.map((p) => ({ ...p, source: "publish" })));
        toast.error("Not published", `${error.problems.length === 1 ? "1 problem" : `${error.problems.length} problems`}: see Checks, next to the Test panel.`);
        const [first] = error.problems;
        if (first?.field) jump(first.field);
      } else toast.error("Not published", error instanceof Error ? error.message : String(error));
    }
  }, [canEdit, dirty, save, savedName, actions, editor, live, jump]);

  const unpublish = async () => {
    if (!savedName) return;
    setConfirm(null);
    try {
      await actions.unpublish(savedName);
      live.clear();
      toast.success("Unpublished", `The MCP server stops serving ${savedName} within a few seconds.`);
    } catch (error) {
      toast.error("Not unpublished", error instanceof Error ? error.message : String(error));
    }
  };

  const remove = async () => {
    if (!savedName) return;
    setConfirm(null);
    try {
      await actions.remove(savedName);
      editor.reset(spec); // nothing unsaved any more: leave without asking
      toast.success("Deleted", `${savedName} is deleted; its revisions stay in the history.`);
      go(emptyCatalogRoute(kind), "replace");
    } catch (error) {
      toast.error("Not deleted", error instanceof Error ? error.message : String(error));
    }
  };

  const restore = async (revision: CatalogRevision) => {
    if (!savedName) return;
    setConfirm(null);
    try {
      const restored = await actions.restore({ name: savedName, version: revision.version });
      editor.reset(restored.draft);
      toast.success("Restored into the draft", `Version ${revision.version} is the draft now. Publish to serve it.`);
      go({ ...route, tab: "changes", revision: null });
    } catch (error) {
      toast.error("Not restored", error instanceof Error ? error.message : String(error));
    }
  };

  useHotkeys([["mod+S", () => void save()]], []);

  const openBackend = useCallback((backend: string) => go({ ...emptyCatalogRoute("backends"), name: backend }), [go]);
  const openApp = useCallback((app: string) => go({ ...emptyCatalogRoute("apps"), name: app }), [go]);
  const onUseSelect = useCallback((expression: string | null) => {
    editor.set("select", expression);
    toast.info("select updated", "Save the draft to keep it.");
  }, [editor]);

  // ---- derived for the header ----
  const changes = useMemo(() => (published ? summarize(diffLines(specText(published), specText(spec))) : null), [published, spec]);
  const sections = sectionsOf(kind);
  const sectionErrors = (s: Section) => items.filter((i) => i.level === "error" && sectionOf(kind, i.field) === s).length;
  // The tools that name this backend or app: the API refuses to delete it (or, if published, to unpublish it) while any do.
  const usedByField = kind === "apps" ? "app" : "backend";
  const usedBy = useMemo(() => (kind !== "tools" && savedName ? toolsUsing(tools.data ?? [], savedName, usedByField) : []), [kind, savedName, tools.data, usedByField]);
  const publishedUsers = usedBy.filter((t) => t.published?.[usedByField] === savedName);
  const linkedBy = skillLinks.data && savedName ? skillsLinking(skillLinks.data, savedName) : undefined;
  /** Unpublish and Delete of a tool: the skills that link it, which lose it. */
  const skillsWarning = linkedBy?.length
    ? <Text size="sm">{linkedByText(linkedBy)} Agents using these skills will not be able to call it.</Text>
    : null;
  const state = entry ? (dirty && entry.published ? "changed" : entry.state) : null;
  const notServed = useMemo(
    () => (savedName && publishedCatalog.data && tools.data && backends.data
      ? notServedReason(kind, savedName, { tools: tools.data, backends: backends.data, apps: apps.data, published: publishedCatalog.data })
      : null),
    [kind, savedName, publishedCatalog.data, tools.data, backends.data, apps.data],
  );

  const formProps: FormProps = { spec, set: editor.set, errorOf, setJsonError: editor.setJsonError, isNew, canEdit };

  let form: ReactNode;
  if (section === "json") {
    form = (
      <JsonField field="" label={`The whole ${LABEL[kind]} as JSON`} value={spec} onJsonError={editor.setJsonError}
        onChange={(value) => value && typeof value === "object" && !Array.isArray(value) && editor.replace(value as Record<string, unknown>)}
        description="The same draft as the form: a valid change here shows there at once. While the text is invalid, the form keeps the last valid version."
        minRows={24} maxRows={60} readOnly={!canEdit} error={errorOf("")} />
    );
  } else if (kind === "tools") {
    form = section === "arguments" ? <ArgumentsSection {...formProps} />
      : section === "call" ? <CallSection {...formProps} options={options.data} />
      : section === "response" ? <ResponseSection {...formProps} onTrySelect={() => go({ ...route, tab: "edit", test: true })} apps={apps.data} onOpenApp={openApp} />
      : <BasicsSection {...formProps} backends={backends.data} tools={tools.data} options={options.data} onOpenBackend={openBackend} />;
  } else if (kind === "apps") {
    form = <AppBasics {...formProps} tools={tools.data} />;
  } else {
    form = section === "auth" ? <BackendAuth {...formProps} /> : section === "advanced" ? <BackendAdvanced {...formProps} /> : <BackendBasics {...formProps} />;
  }

  return (
    <Box className={classes.page}>
      <Box className={classes.pageHeader} pb={0}>
        <Group justify="space-between" wrap="wrap" gap="sm" align="flex-start">
          <Group gap="sm" wrap="nowrap" style={{ minWidth: 0 }} align="flex-start">
            <Tooltip label={`All ${kind}`}>
              <Button variant="subtle" color="gray" size="compact-sm" px={4} onClick={() => go(emptyCatalogRoute(kind))} aria-label={`Back to all ${kind}`}>
                <IconArrowLeft size={18} />
              </Button>
            </Tooltip>
            <Stack gap={2} style={{ minWidth: 0 }}>
              <Group gap="xs" wrap="nowrap">
                <Text fw={700} fz="lg" ff="monospace" style={{ overflowWrap: "anywhere" }}>{name || `New ${LABEL[kind]}`}</Text>
                {state ? <StateBadge hints={CATALOG_STATE_HINTS} state={state} /> : <Badge size="sm" variant="outline" color="gray" radius="sm">New</Badge>}
                {dirty && canEdit && (
                  <Tooltip label={`Not saved. ${MOD_KEY}+S saves the draft.`}>
                    <Badge size="sm" color="yellow" variant="light" radius="sm">Unsaved changes</Badge>
                  </Tooltip>
                )}
              </Group>
              {entry && (
                <Group gap="sm">
                  <WhoWhen by={entry.updatedBy} name={entry.updatedByName} at={entry.updatedAt} verb="Draft saved" />
                  {entry.publishedAt && <WhoWhen by={entry.publishedBy} name={entry.publishedByName} at={entry.publishedAt} verb="Published" />}
                </Group>
              )}
            </Stack>
          </Group>
          <Group gap="xs" wrap="nowrap">
            <Tooltip label={canEdit ? `${MOD_KEY}+S` : readOnly}>
              <Button variant="default" leftSection={<IconDeviceFloppy size={16} />} onClick={() => void save()} disabled={!canEdit || !dirty} loading={actions.busy && dirty}>
                Save draft
              </Button>
            </Tooltip>
            <Tooltip label={!canEdit ? readOnly : dirty ? "Saves the draft first, then publishes it" : state === "published" ? "Already published as it is" : "The MCP server serves it within seconds"}>
              <Button leftSection={<IconRocket size={16} />} onClick={() => void publish()} disabled={!canEdit || (!dirty && state === "published")} loading={actions.busy && !dirty}>
                Publish
              </Button>
            </Tooltip>
            <Menu position="bottom-end">
              <Menu.Target>
                <Button variant="default" px={8} aria-label="More actions"><IconDots size={16} /></Button>
              </Menu.Target>
              <Menu.Dropdown>
                <Menu.Item leftSection={<IconCopy size={14} />} disabled={!savedName || !canEdit} onClick={() => go({ ...emptyCatalogRoute(kind), newFrom: "copy", from: savedName })}>
                  Duplicate…
                </Menu.Item>
                <Menu.Item leftSection={<IconEyeOff size={14} />} disabled={!published || !canEdit} onClick={() => setConfirm({ kind: "unpublish" })}>
                  Unpublish…
                </Menu.Item>
                <Menu.Divider />
                <Menu.Item color="red" leftSection={<IconTrash size={14} />} disabled={!savedName || !canEdit} onClick={() => setConfirm({ kind: "delete" })}>
                  Delete…
                </Menu.Item>
              </Menu.Dropdown>
            </Menu>
          </Group>
        </Group>
        {!canEdit && (
          <Group gap={6} mt={6} c="dimmed">
            <IconLock size={14} />
            <Text size="xs">Read-only: {readOnly} You can still read and test everything here.</Text>
          </Group>
        )}
        {live.state ? <LiveLine state={live.state} onDismiss={live.clear} onOpenBackend={openBackend} />
          : notServed && <NotServedNote reason={notServed} onOpenBackend={openBackend} />}
        <Tabs value={route.tab} onChange={(tab) => tab && go({ ...route, tab: tab as CatalogRoute["tab"], test: false })} mt={6}>
          <Tabs.List style={{ borderBottom: 0 }}>
            <Tabs.Tab value="edit">Edit</Tabs.Tab>
            <Tabs.Tab value="changes" rightSection={changes && (changes.added || changes.removed) ? <Badge size="xs" variant="light" color="orange">+{changes.added} −{changes.removed}</Badge> : undefined}>
              Changes
            </Tabs.Tab>
            <Tabs.Tab value="history" disabled={!savedName}>History</Tabs.Tab>
          </Tabs.List>
        </Tabs>
      </Box>

      {route.tab === "edit" ? (
        <SplitColumns storageKey="catalog.edit" stackBelow="wide">
          <Splitter.Pane defaultSize={58} min={35} className={classes.form}>
            <Tabs value={section} onChange={(s) => s && go({ ...route, section: s as Section, test: false }, "replace")} mb="md" variant="pills" radius="sm" classNames={{ tab: classes.sectionTab }}>
              <Tabs.List>
                {sections.map((s) => (
                  <Tabs.Tab key={s} value={s} rightSection={sectionErrors(s) ? <Badge size="xs" color="red" circle>{sectionErrors(s)}</Badge> : undefined}>
                    {SECTION_LABELS[s]}
                  </Tabs.Tab>
                ))}
              </Tabs.List>
            </Tabs>
            <fieldset disabled={!canEdit} className={classes.fieldset}>
              {form}
            </fieldset>
          </Splitter.Pane>
          <Splitter.Pane defaultSize={42} min={30} className={classes.inspector}>
            <Stack gap="sm">
              <ChecksPanel items={items} sectionOf={(f) => sectionOf(kind, f)} onJump={jump} canEdit={canEdit}
                onFix={(item) => item.fix && editor.replace(item.fix.apply(spec))} />
              {kind === "tools" ? (
                <>
                  <AgentView spec={spec} check={toolCheck} />
                  {savedName && <UsedBySkillsPanel skills={linkedBy} error={skillLinks.error?.message} onOpen={openSkill} />}
                  <TestPanel draft={spec} published={published} backends={backends.data ?? []} canEdit={canEdit} focusOnMount={route.test}
                    onUseSelect={onUseSelect} onJump={jump} onOpenBackend={openBackend} onFieldProblems={setTestProblems} />
                </>
              ) : (
                <>
                  <UsedByPanel tools={usedBy} what={usedByField} onOpen={(tool) => go({ ...emptyCatalogRoute("tools"), name: tool })}
                    onAddTool={kind === "apps" ? () => go({ ...emptyCatalogRoute("tools"), newFrom: OPEN_APP_STARTER, from: savedName }) : undefined}
                    addToolDisabled={!canEdit ? readOnly : !savedName ? "Save the app first." : undefined} />
                  {kind === "apps" ? (
                    <>
                      {savedName && (
                        <AppTestPanel name={savedName} published={published} changed={dirty || state === "changed"} openers={usedBy} focusOnMount={route.test}
                          onTestTool={(tool) => go({ ...emptyCatalogRoute("tools"), name: tool, test: true })} />
                      )}
                      <AppHostPanel spec={spec} />
                    </>
                  ) : <BackendRequestPanel spec={spec} />}
                </>
              )}
            </Stack>
          </Splitter.Pane>
        </SplitColumns>
      ) : route.tab === "changes" ? (
        <Box className={classes.scroll} p="lg">
          <ChangesView draft={spec} published={published} dirty={dirty} kindLabel={LABEL[kind]} />
        </Box>
      ) : (
        <HistoryView kind={kind} name={savedName} draft={spec} published={published} revision={route.revision} canEdit={canEdit}
          onSelect={(version) => go({ ...route, revision: version }, "replace")}
          onRestore={(revision) => setConfirm({ kind: "restore", revision })} />
      )}

      <Modal opened={confirm?.kind === "delete"} onClose={() => setConfirm(null)} title={`Delete ${savedName}?`}>
        <Stack gap="sm">
          {kind === "tools" ? (
            <>
              <Text size="sm">{published ? <>Agents stop being offered <b>{savedName}</b> within seconds, and </> : "The "}draft is deleted. Published revisions stay in the history and can be restored.</Text>
              {skillsWarning}
            </>
          ) : usedBy.length > 0 ? (
            <Alert color="orange" variant="light" p="sm">
              <Text size="sm">
                The API refuses this while tools use it: {usedBy.map((t) => t.name).join(", ")}.{" "}
                {kind === "apps" ? "Choose another app for them (or none) first." : "Point them at another backend or delete them first."}
              </Text>
            </Alert>
          ) : (
            <Text size="sm">No tool uses <b>{savedName}</b>. {published ? `The MCP server stops ${kind === "apps" ? "offering" : "using"} it within seconds. ` : ""}Published revisions stay in the history.</Text>
          )}
          <Group justify="flex-end">
            <Button variant="default" onClick={() => setConfirm(null)} data-autofocus>Cancel</Button>
            <Button color="red" onClick={() => void remove()} disabled={kind !== "tools" && usedBy.length > 0}>Delete {savedName}</Button>
          </Group>
        </Stack>
      </Modal>
      <Modal opened={confirm?.kind === "unpublish"} onClose={() => setConfirm(null)} title={`Unpublish ${savedName}?`}>
        <Stack gap="sm">
          {kind === "tools" ? (
            <>
              <Text size="sm">Agents stop being offered <b>{savedName}</b> within seconds. The draft stays, so you can publish it again.</Text>
              {skillsWarning}
            </>
          ) : publishedUsers.length > 0 ? (
            <Alert color="orange" variant="light" p="sm">
              <Text size="sm">The API refuses this while published tools use it: {publishedUsers.map((t) => t.name).join(", ")}. Unpublish them first.</Text>
            </Alert>
          ) : (
            <Text size="sm">The MCP server stops {kind === "apps" ? "offering" : "using"} <b>{savedName}</b>; no published tool uses it. The draft stays.</Text>
          )}
          <Group justify="flex-end">
            <Button variant="default" onClick={() => setConfirm(null)} data-autofocus>Cancel</Button>
            <Button color="red" onClick={() => void unpublish()} disabled={kind !== "tools" && publishedUsers.length > 0}>Unpublish</Button>
          </Group>
        </Stack>
      </Modal>
      <Modal opened={confirm?.kind === "restore"} onClose={() => setConfirm(null)} title={confirm?.kind === "restore" ? `Restore version ${confirm.revision.version}?` : ""}>
        <Stack gap="sm">
          <Text size="sm">
            It replaces the saved draft{dirty ? ", and your unsaved edits are lost" : ""}. Nothing changes for the agents until you publish.
          </Text>
          <Group justify="flex-end">
            <Button variant="default" onClick={() => setConfirm(null)} data-autofocus>Cancel</Button>
            <Button onClick={() => confirm?.kind === "restore" && void restore(confirm.revision)}>Restore into the draft</Button>
          </Group>
        </Stack>
      </Modal>
    </Box>
  );
}
