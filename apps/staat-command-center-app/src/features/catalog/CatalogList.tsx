import { ActionIcon, Alert, Badge, Box, Button, Group, Menu, Paper, Select, Skeleton, Stack, Table, Text, TextInput, ThemeIcon, Title, Tooltip, UnstyledButton, VisuallyHidden } from "@mantine/core";
import { IconAlertCircle, IconArrowDown, IconArrowUp, IconCheck, IconCopy, IconDownload, IconPencil, IconPlayerPlay, IconPlus, IconSearch, IconX } from "@tabler/icons-react";
import { type KeyboardEvent, useMemo, useState } from "react";
import { useAuth } from "@/auth/AuthContext";
import { type CatalogEntry, type CatalogKind, opensAppOnly } from "@/features/catalog/spec/catalogSchema";
import { getRegister } from "./catalogApi";
import { type CatalogRoute, emptyCatalogRoute } from "./catalogRoute";
import { StateBadge, WhoWhen } from "@/ui/entryUi";
import { toast } from "@/ui/toast";
import { CATALOG_STATE_HINTS } from "./catalogUi";
import { useCatalogList, useReadOnlyReason } from "./useCatalog";
import classes from "./catalog.module.css";

type Go = (route: CatalogRoute, mode?: "push" | "replace") => void;

const STATES = [
  { value: "draft", label: "Draft" },
  { value: "published", label: "Published" },
  { value: "changed", label: "Changed" },
];

const LABEL: Record<CatalogKind, string> = { tools: "tool", backends: "backend", apps: "app" };
const AUTH_LABEL: Record<string, string> = { obo: "as the user", app: "as the MCP server", passthrough: "user's token", api_key: "API key", none: "none" };
const str = (value: unknown) => (typeof value === "string" ? value : "");

type SortKey = "name" | "state" | "updated" | "backend";

/** Filtered and sorted entries, for the list's current URL filters. */
export function filterEntries(entries: CatalogEntry[], route: CatalogRoute): CatalogEntry[] {
  const q = route.q.trim().toLowerCase();
  const out = entries.filter((e) => {
    if (route.state && e.state !== route.state) return false;
    if (route.backend && e.draft.backend !== route.backend) return false;
    if (route.group && e.draft.group !== route.group) return false;
    if (!q) return true;
    return [e.name, str(e.draft.description), str(e.draft.base_url), str(e.draft.path), str(e.draft.title), str(e.draft.html_url)].some((s) => s.toLowerCase().includes(q));
  });
  const sort = route.sort ?? "name";
  const desc = sort.startsWith("-");
  const key = (desc ? sort.slice(1) : sort) as SortKey;
  const order = { draft: 0, changed: 1, published: 2 };
  const value = (e: CatalogEntry): string | number =>
    key === "state" ? order[e.state] : key === "updated" ? e.updatedAt : key === "backend" ? str(e.draft.backend) : e.name;
  out.sort((a, b) => {
    const [x, y] = [value(a), value(b)];
    const c = typeof x === "number" && typeof y === "number" ? x - y : String(x).localeCompare(String(y));
    return (desc ? -c : c) || a.name.localeCompare(b.name);
  });
  return out;
}

function SortHeader({ label, sortKey, route, go }: { label: string; sortKey: SortKey; route: CatalogRoute; go: Go }) {
  const current = route.sort ?? "name";
  const active = current === sortKey || current === `-${sortKey}`;
  const desc = current === `-${sortKey}`;
  return (
    <Table.Th aria-sort={active ? (desc ? "descending" : "ascending") : undefined}>
      <UnstyledButton className={classes.sortButton} onClick={() => go({ ...route, sort: active && !desc ? `-${sortKey}` : sortKey }, "replace")}>
        {label}
        {active && (desc ? <IconArrowDown size={13} /> : <IconArrowUp size={13} />)}
      </UnstyledButton>
    </Table.Th>
  );
}

/** The App catalog before its first app: what an app is, and the way to add one. */
function NoApps({ go, canEdit }: { go: Go; canEdit: boolean }) {
  const readOnly = useReadOnlyReason();
  return (
    <Paper withBorder p="lg" radius="sm" maw={720}>
      <Title order={3} fz="lg" mb={4}>No apps yet</Title>
      <Text size="sm" c="dimmed" mb="md">
        An app is a page of staat-mcp-apps that shows a tool's result in hosts that show MCP apps (MCP Apps). Add the page's URL here and
        publish it; then choose it as the App of the tools whose result it shows.
      </Text>
      <Button size="sm" leftSection={<IconPlus size={16} />} onClick={() => go({ ...emptyCatalogRoute("apps"), newFrom: "1" })} disabled={!canEdit}>Add an app</Button>
      {!canEdit && <Text size="xs" c="dimmed" mt="md">Read-only: {readOnly}</Text>}
    </Paper>
  );
}

function Steps({ hasBackends, hasTools, kind, go, canEdit }: { hasBackends: boolean; hasTools: boolean; kind: CatalogKind; go: Go; canEdit: boolean }) {
  const readOnly = useReadOnlyReason();
  const steps = [
    { done: hasBackends, title: "Add a backend", text: "The service your tools call: its base URL and how the MCP server signs in to it. Publish it, so tools can use it.", action: () => go({ ...emptyCatalogRoute("backends"), newFrom: "1" }), button: "Add a backend" },
    { done: hasTools, title: "Add a tool", text: "One call to that backend, starting from a working example: REST GET, POST with a body, or an SSE stream.", action: () => go({ ...emptyCatalogRoute("tools"), newFrom: "1" }), button: "Add a tool" },
    { done: false, title: "Test and publish", text: "Run it as yourself from the editor, fix what the trace shows, then publish: agents see it within seconds.", action: undefined, button: "" },
  ];
  const next = steps.findIndex((s) => !s.done);
  return (
    <Paper withBorder p="lg" radius="sm" maw={720}>
      <Title order={3} fz="lg" mb={4}>{kind === "tools" ? "No tools yet" : "No backends yet"}</Title>
      <Text size="sm" c="dimmed" mb="md">Agents get catalog tools from the MCP server, without code or a redeploy. Three steps:</Text>
      <Stack gap="md">
        {steps.map((s, i) => (
          <Group key={s.title} gap="sm" align="flex-start" wrap="nowrap">
            <ThemeIcon radius="xl" size={26} variant={s.done ? "light" : i === next ? "filled" : "default"} color={s.done ? "teal" : undefined}>
              {s.done ? <IconCheck size={15} /> : <Text size="xs" fw={700}>{i + 1}</Text>}
            </ThemeIcon>
            <Box style={{ flex: 1 }}>
              <Text fw={700} size="sm" td={s.done ? "line-through" : undefined} c={s.done ? "dimmed" : undefined}>{s.title}</Text>
              <Text size="sm" c="dimmed">{s.text}</Text>
              {i === next && s.action && (
                <Button mt="xs" size="sm" leftSection={<IconPlus size={16} />} onClick={s.action} disabled={!canEdit}>{s.button}</Button>
              )}
            </Box>
          </Group>
        ))}
      </Stack>
      {!canEdit && <Text size="xs" c="dimmed" mt="md">Read-only: {readOnly}</Text>}
    </Paper>
  );
}

/**
 * The register: every tool and skill the agents get, in the governance template's shape. The API
 * writes it from what is published, so it is downloaded, never edited.
 */
function RegisterMenu() {
  const { getApiToken } = useAuth();
  const [busy, setBusy] = useState(false);
  const download = async (format: "yaml" | "json") => {
    setBusy(true);
    try {
      const text = await getRegister(format, getApiToken);
      const url = URL.createObjectURL(new Blob([text], { type: format === "json" ? "application/json" : "application/yaml" }));
      const link = document.createElement("a");
      link.href = url;
      link.download = `tool-and-skill-register.${format}`;
      link.click();
      URL.revokeObjectURL(url);
    } catch (error) {
      toast.error("Couldn't download the register", error instanceof Error ? error.message : String(error));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Menu position="bottom-end">
      <Menu.Target>
        <Tooltip label="Every published tool and skill: when to use it, its inputs and output, sensitivity and action type">
          <Button variant="default" leftSection={<IconDownload size={16} />} loading={busy}>Register</Button>
        </Tooltip>
      </Menu.Target>
      <Menu.Dropdown>
        <Menu.Item onClick={() => void download("yaml")}>Download as YAML</Menu.Item>
        <Menu.Item onClick={() => void download("json")}>Download as JSON</Menu.Item>
      </Menu.Dropdown>
    </Menu>
  );
}

export function CatalogList({ route, go, canEdit }: { route: CatalogRoute; go: Go; canEdit: boolean }) {
  const { kind } = route;
  const readOnly = useReadOnlyReason();
  const list = useCatalogList(kind);
  const backends = useCatalogList("backends");
  const tools = useCatalogList("tools");
  const entries = list.data ?? [];
  const shown = useMemo(() => filterEntries(entries, route), [entries, route]);
  const filtered = !!(route.q || route.state || route.backend || route.group);
  const groups = useMemo(() => [...new Set((tools.data ?? []).map((t) => str(t.draft.group)).filter(Boolean))].sort(), [tools.data]);
  const backendsByName = useMemo(() => new Map((backends.data ?? []).map((b) => [b.name, b])), [backends.data]);
  // How many tools name each backend (or, in the App catalog, each app).
  const usage = useMemo(() => {
    const field = kind === "apps" ? "app" : "backend";
    const map = new Map<string, number>();
    for (const t of tools.data ?? []) map.set(str(t.draft[field]), (map.get(str(t.draft[field])) ?? 0) + 1);
    return map;
  }, [tools.data, kind]);
  const usedBy = (name: string) => (usage.get(name) ? `${usage.get(name)} ${usage.get(name) === 1 ? "tool" : "tools"}` : "no tools yet");

  // A row opens the preview drawer (CatalogPreview). Like the filters, it replaces the address
  // instead of adding a history entry, so Back never lands on the same list again.
  const preview = (name: string, test = false) => go({ ...route, preview: name, test }, "replace");
  const edit = (name: string) => go({ ...emptyCatalogRoute(kind), name });
  const onRowKey = (e: KeyboardEvent, name: string) => {
    if (e.key === "Enter") preview(name);
  };
  const label = LABEL[kind];

  if (list.isPending) {
    return (
      <Stack p="lg" gap="xs" aria-busy="true" aria-label={`Loading ${kind}`}>
        <Group gap="xs"><Skeleton h={36} w={280} /><Skeleton h={36} w={140} /><Skeleton h={36} w={140} /></Group>
        {[0, 1, 2, 3, 4].map((i) => <Skeleton key={i} h={44} />)}
      </Stack>
    );
  }
  if (list.error) {
    return (
      <Box p="lg">
        <Alert color="red" variant="light" icon={<IconAlertCircle size={18} />} title={`Couldn't load the ${kind}`} maw={560}>
          <Stack gap="xs" align="flex-start">
            <Text size="sm">{list.error.message}</Text>
            <Button size="xs" variant="light" onClick={() => void list.refetch()}>Try again</Button>
          </Stack>
        </Alert>
      </Box>
    );
  }
  if (entries.length === 0) {
    return (
      <Box p="lg">
        {kind === "apps" ? <NoApps go={go} canEdit={canEdit} /> : <Steps kind={kind} hasBackends={(backends.data ?? []).length > 0} hasTools={(tools.data ?? []).length > 0} go={go} canEdit={canEdit} />}
      </Box>
    );
  }

  return (
    <Stack p="lg" gap="md">
      <Group justify="space-between" align="flex-end" wrap="wrap" gap="sm">
        <Group gap="xs" wrap="wrap" align="flex-end">
          <TextInput placeholder={kind === "tools" ? "Search name, description, path" : kind === "apps" ? "Search name, title or URL" : "Search name or URL"} leftSection={<IconSearch size={16} />} w={280}
            value={route.q} onChange={(e) => go({ ...route, q: e.currentTarget.value }, "replace")} aria-label={`Search ${kind}`}
            rightSection={route.q ? <ActionIcon variant="subtle" color="gray" size="sm" onClick={() => go({ ...route, q: "" }, "replace")} aria-label="Clear search"><IconX size={14} /></ActionIcon> : undefined} />
          <Select placeholder="Any state" data={STATES} value={route.state} onChange={(v) => go({ ...route, state: v }, "replace")} clearable w={150} aria-label="Filter by state" />
          {kind === "tools" && (
            <>
              <Select placeholder="Any backend" data={(backends.data ?? []).map((b) => b.name)} value={route.backend} onChange={(v) => go({ ...route, backend: v }, "replace")} clearable searchable w={170} aria-label="Filter by backend" />
              <Select placeholder="Any group" data={groups} value={route.group} onChange={(v) => go({ ...route, group: v }, "replace")} clearable searchable w={150} aria-label="Filter by group" />
            </>
          )}
        </Group>
        <Group gap="xs">
          {kind === "tools" && <RegisterMenu />}
          <Tooltip label={readOnly} disabled={canEdit}>
            <Button leftSection={<IconPlus size={16} />} onClick={() => go({ ...emptyCatalogRoute(kind), newFrom: "1" })} disabled={!canEdit}>
              New {label}
            </Button>
          </Tooltip>
        </Group>
      </Group>

      {shown.length === 0 ? (
        <Alert color="gray" variant="light" maw={560}>
          <Group gap="sm">
            <Text size="sm">No {kind} match{filtered ? " these filters" : ""}.</Text>
            <Button size="compact-sm" variant="light" onClick={() => go(emptyCatalogRoute(kind), "replace")}>Clear filters</Button>
          </Group>
        </Alert>
      ) : (
        <Paper withBorder radius="sm" style={{ overflowX: "auto" }}>
          <Table verticalSpacing={8} highlightOnHover={false} miw={760}>
            <Table.Thead>
              <Table.Tr>
                <SortHeader label={kind === "tools" ? "Tool (as the agent sees it)" : kind === "apps" ? "App" : "Backend"} sortKey="name" route={route} go={go} />
                {kind === "tools" ? <SortHeader label="Backend" sortKey="backend" route={route} go={go} />
                  : kind === "apps" ? <><Table.Th>Page</Table.Th><Table.Th>Used by</Table.Th></>
                  : <><Table.Th>Base URL</Table.Th><Table.Th>Sign-in</Table.Th></>}
                <SortHeader label="State" sortKey="state" route={route} go={go} />
                <SortHeader label="Last change" sortKey="updated" route={route} go={go} />
                <Table.Th style={{ width: 1 }}><VisuallyHidden>Actions</VisuallyHidden></Table.Th>
              </Table.Tr>
            </Table.Thead>
            <Table.Tbody>
              {shown.map((e) => {
                const backend = kind === "tools" ? backendsByName.get(str(e.draft.backend)) : undefined;
                return (
                  <Table.Tr key={e.name} className={classes.row} data-active={route.preview === e.name || undefined} onClick={() => preview(e.name)}
                    onKeyDown={(ev) => onRowKey(ev, e.name)} tabIndex={0} aria-label={`Show ${e.name}`}>
                    <Table.Td style={{ maxWidth: 420 }}>
                      <Group gap={6} wrap="nowrap">
                        <Text ff="monospace" fw={700} size="sm">{e.name}</Text>
                        {e.draft.enabled === false && <Badge size="xs" variant="outline" color="gray">off</Badge>}
                        {kind === "tools" && e.draft.mode === "sse" && <Badge size="xs" variant="light" color="gray">SSE</Badge>}
                        {kind === "tools" && str(e.draft.action_type) && (
                          <Tooltip label={`Action type${str(e.draft.sensitivity) ? `; sensitivity ${str(e.draft.sensitivity)}` : ""}`}>
                            <Badge size="xs" variant="light" color={e.draft.action_type === "READ" ? "gray" : e.draft.action_type === "ACT" ? "red" : "orange"}>{str(e.draft.action_type)}</Badge>
                          </Tooltip>
                        )}
                      </Group>
                      {kind === "tools" && <Text size="xs" c="dimmed" lineClamp={1}>{str(e.draft.description)}</Text>}
                      {kind === "backends" && <Text size="xs" c="dimmed">{usedBy(e.name)}</Text>}
                      {kind === "apps" && <Text size="xs" c="dimmed" lineClamp={1}>{str(e.draft.title)}</Text>}
                    </Table.Td>
                    {kind === "tools" && opensAppOnly(e.draft) ? (
                      <Table.Td>
                        <Text size="sm" c="dimmed">None</Text>
                        <Text size="xs" c="dimmed">Opens the app <Text span ff="monospace" inherit>{str(e.draft.app)}</Text></Text>
                      </Table.Td>
                    ) : kind === "tools" ? (
                      <Table.Td>
                        <Group gap={6} wrap="nowrap">
                          <Text size="sm" ff="monospace">{str(e.draft.backend)}</Text>
                          {backend && !backend.published && <Tooltip label="Not published: this tool can be neither tested nor published"><Badge size="xs" color="yellow" variant="light">unpublished</Badge></Tooltip>}
                          {!backend && backends.data && <Tooltip label="No such backend"><Badge size="xs" color="red" variant="light">missing</Badge></Tooltip>}
                        </Group>
                        <Text size="xs" c="dimmed" ff="monospace">{str(e.draft.method)} {str(e.draft.path)}</Text>
                      </Table.Td>
                    ) : kind === "apps" ? (
                      <>
                        <Table.Td><Text size="sm" ff="monospace" style={{ wordBreak: "break-all" }}>{str(e.draft.html_url)}</Text></Table.Td>
                        <Table.Td><Text size="sm">{usedBy(e.name)}</Text></Table.Td>
                      </>
                    ) : (
                      <>
                        <Table.Td><Text size="sm" ff="monospace" style={{ wordBreak: "break-all" }}>{str(e.draft.base_url)}</Text></Table.Td>
                        <Table.Td><Text size="sm">{AUTH_LABEL[str(e.draft.auth)] ?? str(e.draft.auth)}</Text></Table.Td>
                      </>
                    )}
                    <Table.Td><StateBadge hints={CATALOG_STATE_HINTS} state={e.state} /></Table.Td>
                    <Table.Td>
                      <Stack gap={0}>
                        <WhoWhen by={e.updatedBy} name={e.updatedByName} at={e.updatedAt} verb="saved" />
                        {e.publishedAt && <WhoWhen by={e.publishedBy} name={e.publishedByName} at={e.publishedAt} verb="published" />}
                      </Stack>
                    </Table.Td>
                    <Table.Td onClick={(ev) => ev.stopPropagation()} onKeyDown={(ev) => ev.stopPropagation()}>
                      <Group gap={2} wrap="nowrap">
                        <Tooltip label={canEdit ? "Edit" : "Open in the editor"}>
                          <ActionIcon variant="subtle" color="gray" onClick={() => edit(e.name)} aria-label={`Edit ${e.name}`}><IconPencil size={16} /></ActionIcon>
                        </Tooltip>
                        {kind !== "backends" && (
                          <Tooltip label="Test">
                            <ActionIcon variant="subtle" color="gray" onClick={() => preview(e.name, true)} aria-label={`Test ${e.name}`}><IconPlayerPlay size={16} /></ActionIcon>
                          </Tooltip>
                        )}
                        <Tooltip label={canEdit ? "Duplicate" : readOnly}>
                          <ActionIcon variant="subtle" color="gray" disabled={!canEdit} onClick={() => go({ ...emptyCatalogRoute(kind), newFrom: "copy", from: e.name })} aria-label={`Duplicate ${e.name}`}>
                            <IconCopy size={16} />
                          </ActionIcon>
                        </Tooltip>
                      </Group>
                    </Table.Td>
                  </Table.Tr>
                );
              })}
            </Table.Tbody>
          </Table>
        </Paper>
      )}
      <Text size="xs" c="dimmed">{shown.length} of {entries.length} {kind}</Text>
    </Stack>
  );
}
