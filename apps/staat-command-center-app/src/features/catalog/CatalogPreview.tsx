import { Alert, Anchor, Badge, Button, Code, Drawer, Group, Skeleton, Stack, Text, Tooltip } from "@mantine/core";
import { ApiError } from "@staat-app/api-client/http";
import { IconCopy, IconHistory, IconPencil, IconPlayerPlay } from "@tabler/icons-react";
import { useRef } from "react";
import { type CatalogKind, opensAppOnly } from "@/features/catalog/spec/catalogSchema";
import { appChecks, backendChecks, toolChecks, withApiProblems } from "@/features/catalog/spec/checks";
import { type Section, sectionOf } from "@/features/catalog/spec/fields";
import { notServedReason } from "@/features/catalog/spec/served";
import { OPEN_APP_STARTER } from "@/features/catalog/spec/starters";
import { AppTestPanel } from "@/features/catalog/test-panel/AppTestPanel";
import { TEST_PANEL_ID, TestPanel } from "@/features/catalog/test-panel/TestPanel";
import { type CatalogRoute, emptyCatalogRoute } from "./catalogRoute";
import { StateBadge, WhoWhen } from "@/ui/entryUi";
import { CATALOG_STATE_HINTS } from "./catalogUi";
import { AgentView, AppHostPanel, BackendRequestPanel, ChecksPanel, NotServedNote, skillsLinking, toolsUsing, UsedByPanel, UsedBySkillsPanel } from "./Inspector";
import { useCatalogEntry, useCatalogList, usePublishedCatalog, useReadOnlyReason, useSkillLinks, useToolCheck } from "./useCatalog";

/*
 * The lists' preview drawer: a click on a row shows the entry here, as the editor's right-hand
 * column does (checks, what the agent sees and the test; for a backend its tools and request; for
 * an app its tools and how a host sees it),
 * with Edit, Test, Duplicate and History. Nothing is edited here.
 *
 * It does not block the list (no overlay): a click on another row shows that entry instead, and
 * Escape or × closes it. It is in the URL (`preview=<name>`) like the list's filters: a reload
 * keeps it, and Back from the editor comes back to it.
 */

type Go = (route: CatalogRoute, mode?: "push" | "replace") => void;

const ignore = () => {};
const NO_SPEC: Record<string, unknown> = {};
const LABEL: Record<CatalogKind, string> = { tools: "tool", backends: "backend", apps: "app" };
const str = (value: unknown) => (typeof value === "string" ? value : "");

export function CatalogPreview({ route, go, canEdit, openSkill }: { route: CatalogRoute; go: Go; canEdit: boolean; openSkill: (name: string) => void }) {
  // While the drawer slides out, it keeps showing the entry it had.
  const shown = useRef(route.preview);
  if (route.preview) shown.current = route.preview;
  const name = shown.current;

  return (
    <Drawer opened={!!route.preview} onClose={() => go({ ...route, preview: null, test: false }, "replace")}
      position="right" size="lg" padding="md" shadow="xl" withOverlay={false} trapFocus={false} lockScroll={false}
      title={<Text span ff="monospace" fw={700} style={{ overflowWrap: "anywhere" }}>{name}</Text>}>
      {name && <PreviewBody key={`${route.kind}:${name}`} kind={route.kind} name={name} test={route.test} go={go} canEdit={canEdit} openSkill={openSkill} />}
    </Drawer>
  );
}

function PreviewBody({ kind, name, test, go, canEdit, openSkill }: { kind: CatalogKind; name: string; test: boolean; go: Go; canEdit: boolean; openSkill: (name: string) => void }) {
  const entry = useCatalogEntry(kind, name);
  const skillLinks = useSkillLinks(kind === "tools");
  const backends = useCatalogList("backends");
  const tools = useCatalogList("tools");
  const apps = useCatalogList("apps");
  const readOnly = useReadOnlyReason();
  const publishedCatalog = usePublishedCatalog(!!entry.data?.published || kind === "tools");
  const toolCheck = useToolCheck(entry.data?.draft ?? NO_SPEC, kind === "tools" && !!entry.data);

  const edit = (section: Section | null = null) => go({ ...emptyCatalogRoute(kind), name, section });
  const jump = (field: string) => edit(sectionOf(kind, field));
  const history = () => go({ ...emptyCatalogRoute(kind), name, tab: "history" });
  const previewBackend = (backend: string) => go({ ...emptyCatalogRoute("backends"), preview: backend });
  const previewTool = (tool: string) => go({ ...emptyCatalogRoute("tools"), preview: tool });
  const showTest = () => document.getElementById(TEST_PANEL_ID)?.scrollIntoView({ block: "start", behavior: "smooth" });

  if (entry.error) {
    const missing = entry.error instanceof ApiError && entry.error.status === 404;
    return (
      <Alert color={missing ? "orange" : "red"} variant="light" title={missing ? `There is no ${LABEL[kind]} ${name}` : `Couldn't load ${name}`}>
        <Stack gap="xs" align="flex-start">
          <Text size="sm">{missing ? "It may have been deleted. Its published revisions are kept: restore one to bring it back." : entry.error.message}</Text>
          {missing && <Button size="xs" variant="light" onClick={history}>Show its history</Button>}
        </Stack>
      </Alert>
    );
  }
  if (!entry.data) return <Stack gap="sm"><Skeleton h={24} w={200} /><Skeleton h={32} /><Skeleton h={160} /><Skeleton h={240} /></Stack>;

  const { draft, published, state } = entry.data;
  const checks = (kind === "tools"
    ? withApiProblems(toolChecks(draft, { backends: backends.data, apps: apps.data, tools: tools.data, published: publishedCatalog.data }), toolCheck.data?.problems ?? [])
    : kind === "apps" ? appChecks(draft, { tools: tools.data })
    : backendChecks(draft, {}))
    .map((check) => ({ ...check, source: "check" as const }));
  const notServed = publishedCatalog.data && tools.data && backends.data
    ? notServedReason(kind, name, { tools: tools.data, backends: backends.data, apps: apps.data, published: publishedCatalog.data })
    : null;

  return (
    <Stack gap="sm">
      <Group gap="xs">
        <StateBadge hints={CATALOG_STATE_HINTS} state={state} />
        {draft.enabled === false && <Badge size="sm" variant="outline" color="gray" radius="sm">off</Badge>}
        {kind === "tools" && draft.mode === "sse" && <Badge size="sm" variant="light" color="gray" radius="sm">SSE</Badge>}
      </Group>
      {kind === "tools" && opensAppOnly(draft) ? (
        <Text size="sm">
          Calls nothing: opens the app{" "}
          <Anchor component="button" type="button" ff="monospace" size="sm" onClick={() => go({ ...emptyCatalogRoute("apps"), preview: str(draft.app) })}>{str(draft.app)}</Anchor>
        </Text>
      ) : kind === "tools" ? (
        <Text size="sm">
          Calls <Code>{str(draft.method)} {str(draft.path)}</Code> on{" "}
          <Anchor component="button" type="button" ff="monospace" size="sm" onClick={() => previewBackend(str(draft.backend))}>{str(draft.backend)}</Anchor>
        </Text>
      ) : kind === "apps" ? (
        <>
          <Text size="sm">{str(draft.title)}</Text>
          <Text size="sm" ff="monospace" style={{ wordBreak: "break-all" }}>{str(draft.html_url)}</Text>
        </>
      ) : (
        <Text size="sm" ff="monospace" style={{ wordBreak: "break-all" }}>{str(draft.base_url)}</Text>
      )}
      <Stack gap={0}>
        <WhoWhen by={entry.data.updatedBy} name={entry.data.updatedByName} at={entry.data.updatedAt} verb="Draft saved" />
        <WhoWhen by={entry.data.publishedBy} name={entry.data.publishedByName} at={entry.data.publishedAt} verb="Published" />
      </Stack>
      {notServed && <NotServedNote reason={notServed} onOpenBackend={previewBackend} />}

      <Group gap="xs">
        <Button size="xs" leftSection={<IconPencil size={14} />} onClick={() => edit()}>{canEdit ? "Edit" : "Open in the editor"}</Button>
        {kind !== "backends" && <Button size="xs" variant="default" leftSection={<IconPlayerPlay size={14} />} onClick={showTest}>Test</Button>}
        <Tooltip label={readOnly} disabled={canEdit}>
          <Button size="xs" variant="default" leftSection={<IconCopy size={14} />} disabled={!canEdit}
            onClick={() => go({ ...emptyCatalogRoute(kind), newFrom: "copy", from: name })}>
            Duplicate
          </Button>
        </Tooltip>
        <Button size="xs" variant="subtle" color="gray" leftSection={<IconHistory size={14} />} onClick={history}>History</Button>
      </Group>

      {/* What the editor's right-hand column shows, for the saved draft. A problem opens its section in the editor. */}
      <ChecksPanel items={checks} sectionOf={(field) => sectionOf(kind, field)} onJump={jump} onFix={ignore} canEdit={false} />
      {kind === "tools" ? (
        <>
          <AgentView spec={draft} check={toolCheck} />
          <UsedBySkillsPanel skills={skillLinks.data && skillsLinking(skillLinks.data, name)} error={skillLinks.error?.message} onOpen={openSkill} />
          {/* Try select's "Use" needs the editor, so canEdit is false here. */}
          <TestPanel draft={draft} published={published} backends={backends.data ?? []} canEdit={false} focusOnMount={test}
            onUseSelect={ignore} onJump={jump} onOpenBackend={previewBackend} onFieldProblems={ignore} />
        </>
      ) : kind === "apps" ? (
        <>
          <UsedByPanel tools={toolsUsing(tools.data ?? [], name, "app")} what="app" onOpen={previewTool}
            onAddTool={() => go({ ...emptyCatalogRoute("tools"), newFrom: OPEN_APP_STARTER, from: name })} addToolDisabled={canEdit ? undefined : readOnly} />
          <AppTestPanel name={name} published={published} changed={state === "changed"} openers={toolsUsing(tools.data ?? [], name, "app")} focusOnMount={test}
            onTestTool={(tool) => go({ ...emptyCatalogRoute("tools"), preview: tool, test: true })} />
          <AppHostPanel spec={draft} />
        </>
      ) : (
        <>
          <UsedByPanel tools={toolsUsing(tools.data ?? [], name)} onOpen={previewTool} />
          <BackendRequestPanel spec={draft} />
        </>
      )}
    </Stack>
  );
}
