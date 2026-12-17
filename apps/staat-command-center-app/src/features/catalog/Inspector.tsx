import { Alert, Anchor, Badge, Box, Button, Code, Group, Stack, Table, Text, ThemeIcon, Tooltip, UnstyledButton } from "@mantine/core";
import { IconAlertCircle, IconAlertTriangle, IconCircleCheck, IconCircleX, IconEyeOff } from "@tabler/icons-react";
import { appResource, appUri, pageOrigin } from "@/features/catalog/spec/appResource";
import type { CatalogEntry, SkillLink, ToolCheck } from "@/features/catalog/spec/catalogSchema";
import type { Check } from "@/features/catalog/spec/checks";
import { type Section, SECTION_LABELS } from "@/features/catalog/spec/fields";
import type { NotServed } from "@/features/catalog/spec/served";
import { buildRequest, type RequestPreview } from "@/features/catalog/spec/template";
import { config } from "@/config";
import { CodePreview } from "@/ui/CodePreview";
import { CopyIcon, Panel, StateBadge } from "@/ui/entryUi";
import { CATALOG_STATE_HINTS, pretty } from "./catalogUi";
import classes from "./catalog.module.css";

/** A check, a problem the server returned, or one from the last test run. */
export interface ProblemItem {
  id: string;
  level: "error" | "warning";
  field: string;
  message: string;
  source: "check" | "publish" | "save" | "test";
  fix?: Check["fix"];
}

const SOURCE_LABEL: Record<ProblemItem["source"], string> = { check: "", publish: "Publish", save: "Save", test: "Test" };

/** Every problem, clickable: it opens the field's section and focuses the field. */
export function ChecksPanel({ items, sectionOf, onJump, onFix, canEdit }: {
  items: ProblemItem[];
  sectionOf: (field: string) => Section;
  onJump: (field: string) => void;
  onFix: (item: ProblemItem) => void;
  canEdit: boolean;
}) {
  const errors = items.filter((i) => i.level === "error").length;
  const warnings = items.length - errors;
  const summary = items.length === 0
    ? <Badge color="teal" variant="light" size="sm">No problems</Badge>
    : (
      <Group gap={4}>
        {errors > 0 && <Badge color="red" variant="light" size="sm">{errors} {errors === 1 ? "error" : "errors"}</Badge>}
        {warnings > 0 && <Badge color="yellow" variant="light" size="sm">{warnings} {warnings === 1 ? "warning" : "warnings"}</Badge>}
      </Group>
    );
  return (
    <Panel title="Checks" right={summary}>
      {items.length === 0 ? (
        <Group gap={6} wrap="nowrap">
          <ThemeIcon size="sm" color="teal" variant="transparent"><IconCircleCheck size={16} /></ThemeIcon>
          <Text size="sm" c="dimmed">Nothing found while you type. Publishing runs the server's checks too.</Text>
        </Group>
      ) : (
        <Stack gap={2}>
          {items.map((item) => {
            // A problem the API found with the whole spec has no field and names the place itself: it jumps nowhere.
            const jumps = item.field !== "" || item.source === "check";
            const place = jumps ? `${SECTION_LABELS[sectionOf(item.field)]}${item.field ? ` › ${item.field}` : ""}` : "";
            const from = SOURCE_LABEL[item.source] ? `from ${SOURCE_LABEL[item.source].toLowerCase()}` : "";
            const row = (
              <Group gap={6} wrap="nowrap" align="flex-start">
                <Box mt={2} c={item.level === "error" ? "red.7" : "yellow.7"} style={{ flexShrink: 0 }}>
                  {item.level === "error" ? <IconCircleX size={15} /> : <IconAlertTriangle size={15} />}
                </Box>
                <Box style={{ minWidth: 0 }}>
                  <Text size="sm" style={{ overflowWrap: "anywhere" }}>{item.message}</Text>
                  <Text size="xs" c="dimmed">{[place, from].filter(Boolean).join(" · ")}</Text>
                </Box>
              </Group>
            );
            return (
              <Group key={item.id} gap={6} wrap="nowrap" align="flex-start">
                {jumps ? (
                  <UnstyledButton onClick={() => onJump(item.field)} style={{ flex: 1, minWidth: 0, borderRadius: 4 }} px={4} py={3}
                    className={classes.problem} aria-label={`Go to ${item.field || "the spec"}: ${item.message}`}>
                    {row}
                  </UnstyledButton>
                ) : <Box style={{ flex: 1, minWidth: 0 }} px={4} py={3}>{row}</Box>}
                {item.fix && canEdit && (
                  <Button size="compact-xs" variant="light" onClick={() => onFix(item)} mt={2}>
                    {item.fix.label}
                  </Button>
                )}
              </Group>
            );
          })}
        </Stack>
      )}
    </Panel>
  );
}

/** The API's answer for the draft (useToolCheck): `stale` while a newer one is on its way. */
export interface ToolCheckState {
  data?: ToolCheck;
  error: Error | null;
  stale: boolean;
}

/** The hints the API serves, without the ones that are not set. */
function servedAnnotations(served: Record<string, unknown>): Record<string, unknown> | undefined {
  if (!served.annotations || typeof served.annotations !== "object") return undefined;
  const set = Object.entries(served.annotations).filter(([, value]) => value !== null && value !== undefined);
  return set.length > 0 ? Object.fromEntries(set) : undefined;
}

/**
 * The tool as an agent receives it in tools/list. The description is the API's
 * (POST /api/catalog/tools/check): it joins the sections into it, and the MCP server lists what
 * the API serves. Nothing of it is put together here.
 */
export function AgentView({ spec, check }: { spec: Record<string, unknown>; check: ToolCheckState }) {
  // As the MCP server lists it (and the tools/list entry to copy), and as the agent names it to the
  // model: its key for the server first (config.mcpServerKey).
  const name = `${String(spec.group ?? "")}_${String(spec.name ?? "")}`;
  const agentName = config.mcpServerKey ? `${config.mcpServerKey}_${name}` : name;
  const served = check.data?.served;
  const description = served && typeof served.description === "string" ? served.description : "";
  const app = typeof spec.app === "string" && spec.app ? spec.app : null;
  let copy: string | null = null;
  if (served) {
    const listed: Record<string, unknown> = { name, description, inputSchema: served.input_schema ?? {} };
    const annotations = servedAnnotations(served);
    if (annotations) listed.annotations = annotations;
    if (typeof served.app === "string" && served.app) listed._meta = { ui: { resourceUri: appUri(served.app) } };
    copy = pretty(listed);
  }
  const over = !!check.data && check.data.descriptionLength > check.data.descriptionLimit;
  return (
    <Panel title="What the agent sees" right={copy && !check.stale ? <CopyIcon value={copy} label="Copy as tools/list entry" /> : undefined}>
      <Stack gap="xs">
        {spec.enabled === false && (
          <Alert color="gray" variant="light" p="xs" icon={<IconEyeOff size={16} />}>
            <Text size="xs">Turned off: agents do not see this tool at all.</Text>
          </Alert>
        )}
        <Text ff="monospace" fw={700} size="sm" style={{ overflowWrap: "anywhere" }}>{agentName}</Text>
        {agentName !== name && (
          <Text size="xs" c="dimmed">
            The MCP server lists it as <Code fz="xs">{name}</Code>; the agent puts its name for the server first.
          </Text>
        )}
        {check.data ? (
          <>
            <Text size="sm" style={{ whiteSpace: "pre-wrap", opacity: check.stale ? 0.55 : 1 }} c={description ? undefined : "dimmed"} aria-busy={check.stale}>
              {description || "No description: the agent has nothing to choose this tool by."}
            </Text>
            <Text size="xs" c={over ? "red" : "dimmed"}>
              {check.data.descriptionLength.toLocaleString("en")} / {check.data.descriptionLimit.toLocaleString("en")} characters
              {over ? ": the agents' model refuses a longer description, so this cannot be published." : ", the most the agents' model accepts."}
            </Text>
          </>
        ) : check.error ? (
          <Text size="sm" c="dimmed">The API cannot read this draft yet, so there is no description to show: {check.error.message}</Text>
        ) : <Text size="sm" c="dimmed">Asking the API…</Text>}
        <CodePreview text={pretty(spec.input_schema ?? {})} maxLines={14} />
        {app && (
          <Text size="xs" c="dimmed">
            Hosts that show MCP apps open the app {app} with its result: <Code fz="xs">{`_meta.ui.resourceUri: "${appUri(app)}"`}</Code>
          </Text>
        )}
      </Stack>
    </Panel>
  );
}

/** An app as hosts get it from the MCP server: the resource, and the page it loads. */
export function AppHostPanel({ spec }: { spec: Record<string, unknown> }) {
  const resource = appResource(spec);
  const url = pageOrigin(spec.html_url) ? String(spec.html_url).trim() : null;
  return (
    <Panel title="How a host sees it" right={<CopyIcon value={pretty(resource)} label="Copy as resources/list entry" />}>
      <Stack gap="xs">
        {spec.enabled === false && (
          <Alert color="gray" variant="light" p="xs" icon={<IconEyeOff size={16} />}>
            <Text size="xs">Turned off: the MCP server does not offer this page, and the tools that name it are served without it.</Text>
          </Alert>
        )}
        <Text size="xs" c="dimmed">
          The MCP server offers it as a resource and fetches its HTML from the page URL. A tool that names this app gets{" "}
          <Code fz="xs">_meta.ui.resourceUri</Code>; a host that shows MCP apps then shows the page with the tool's result.
        </Text>
        <CodePreview text={pretty(resource)} maxLines={14} />
        {url && <Anchor href={url} target="_blank" rel="noreferrer" size="xs">Open the page (outside a host it shows its sample data)</Anchor>}
      </Stack>
    </Panel>
  );
}

const FROM_LABEL = { backend: "backend", tool: "tool", auth: "sign-in", client: "HTTP client" } as const;

/** The exact request for the current test arguments (template.ts, the MCP server's rules). */
export function RequestPreviewView({ request, backendKnown }: { request: RequestPreview; backendKnown: boolean }) {
  const line = `${request.method} ${request.url}`;
  return (
    <Stack gap={6}>
      <Group gap={4} wrap="nowrap" align="flex-start">
        <Code block fz="xs" style={{ flex: 1, whiteSpace: "pre-wrap", wordBreak: "break-all" }}>{line}</Code>
        <CopyIcon value={line} label="Copy request line" />
      </Group>
      {!backendKnown && <Text size="xs" c="dimmed">Choose a backend to see the full URL and its sign-in.</Text>}
      {request.missing.length > 0 && (
        <Text size="xs" c="red.7">Missing for the path: {request.missing.join(", ")}. The MCP server refuses the call without it.</Text>
      )}
      {request.query && (
        <Box>
          <Text size="xs" fw={700}>Query</Text>
          <CodePreview text={pretty(request.query)} maxLines={8} />
        </Box>
      )}
      <Box>
        <Text size="xs" fw={700}>Body</Text>
        {request.body === undefined ? <Text size="xs" c="dimmed">No body.</Text> : <CodePreview text={pretty(request.body)} maxLines={12} />}
      </Box>
      {request.headers.length > 0 && (
        <Box>
          <Text size="xs" fw={700}>Headers</Text>
          <Table fz="xs" verticalSpacing={2} horizontalSpacing={6} withRowBorders={false}>
            <Table.Tbody>
              {request.headers.map((h) => (
                <Table.Tr key={h.name}>
                  <Table.Td ff="monospace" style={{ whiteSpace: "nowrap", verticalAlign: "top" }}>{h.name}</Table.Td>
                  <Table.Td ff="monospace" style={{ wordBreak: "break-all" }}>{h.value}</Table.Td>
                  <Table.Td c="dimmed" style={{ whiteSpace: "nowrap", verticalAlign: "top" }}>
                    <Tooltip label={`Set by the ${FROM_LABEL[h.from]}`}><span>{FROM_LABEL[h.from]}</span></Tooltip>
                  </Table.Td>
                </Table.Tr>
              ))}
            </Table.Tbody>
          </Table>
        </Box>
      )}
    </Stack>
  );
}

/** The tools whose draft or published spec names the backend (field "backend") or the app (field "app"). */
export function toolsUsing(tools: readonly CatalogEntry[], name: string, field: "backend" | "app" = "backend"): CatalogEntry[] {
  return tools.filter((t) => t.draft[field] === name || t.published?.[field] === name);
}

/** A backend's or app's tools, each a link. */
export function UsedByPanel({ tools, what = "backend", onOpen, onAddTool, addToolDisabled }: {
  tools: readonly CatalogEntry[];
  what?: "backend" | "app";
  onOpen: (name: string) => void;
  /** An app: "Add a tool that opens this app", a new tool without a backend. */
  onAddTool?: () => void;
  /** Why the user may not add one; absent when they may. */
  addToolDisabled?: string;
}) {
  return (
    <Panel title={`Used by ${tools.length === 1 ? "1 tool" : `${tools.length} tools`}`}>
      <Stack gap={6}>
        {tools.length === 0 ? (
          <Text size="sm" c="dimmed">
            No tool uses this {what} yet.{what === "app" ? " Agents open an app only by calling a tool that names it." : ""}
          </Text>
        ) : (
          <Stack gap={4}>
            {tools.map((t) => (
              <Group key={t.name} gap="xs" wrap="nowrap">
                <Anchor component="button" type="button" ff="monospace" size="sm" onClick={() => onOpen(t.name)}>{t.name}</Anchor>
                <StateBadge hints={CATALOG_STATE_HINTS} state={t.state} size="xs" />
              </Group>
            ))}
          </Stack>
        )}
        {onAddTool && (
          <Tooltip label={addToolDisabled} disabled={!addToolDisabled}>
            <Button size="xs" variant="light" w="fit-content" onClick={onAddTool} disabled={!!addToolDisabled}>Add a tool that opens this app</Button>
          </Tooltip>
        )}
      </Stack>
    </Panel>
  );
}

/** The skills that link a tool, by its name. */
export function skillsLinking(skills: readonly SkillLink[], tool: string): SkillLink[] {
  return skills.filter((s) => s.tools.includes(tool));
}

const STATE_WORD: Record<SkillLink["state"], string> = { draft: "Draft", published: "Published", changed: "Changed" };

/** "Linked by contacts (Published), kyc-checklist (Draft).", for the Unpublish and Delete confirmations. */
export function linkedByText(skills: readonly SkillLink[]): string {
  return `Linked by ${skills.map((s) => `${s.name} (${STATE_WORD[s.state]})`).join(", ")}.`;
}

/** A tool's skills (those that link it), each a link to the skill. */
export function UsedBySkillsPanel({ skills, error, onOpen }: { skills: readonly SkillLink[] | undefined; error?: string; onOpen: (name: string) => void }) {
  const title = skills ? `Used by ${skills.length === 1 ? "1 skill" : `${skills.length} skills`}` : "Used by skills";
  return (
    <Panel title={title}>
      {error ? <Text size="sm" c="dimmed">Couldn't load the skills: {error}</Text>
        : !skills ? <Text size="sm" c="dimmed">Loading…</Text>
        : skills.length === 0 ? <Text size="sm" c="dimmed">No skill links this tool.</Text> : (
          <Stack gap={4}>
            {skills.map((s) => (
              <Group key={s.name} gap="xs" wrap="nowrap">
                <Anchor component="button" type="button" ff="monospace" size="sm" onClick={() => onOpen(s.name)}>{s.name}</Anchor>
                <StateBadge state={s.state} size="xs" />
              </Group>
            ))}
          </Stack>
        )}
    </Panel>
  );
}

/** What the MCP server sends to a backend: a request to its probe path, with its headers and sign-in. */
export function BackendRequestPanel({ spec }: { spec: Record<string, unknown> }) {
  const request = buildRequest({ method: "GET", path: String(spec.probe_path || "/") }, spec, {});
  return (
    <Panel title="What the MCP server sends">
      <Text size="xs" c="dimmed" mb={6}>A request to the probe path, with this backend's fixed headers and sign-in. Tools add their own path, query and body.</Text>
      <RequestPreviewView request={request} backendKnown />
    </Panel>
  );
}

/** "Published, but the MCP server does not serve it: …", with a link to the backend at fault. */
export function NotServedNote({ reason, onOpenBackend }: { reason: NotServed; onOpenBackend: (name: string) => void }) {
  return (
    <Group gap={6} wrap="nowrap" py={4} align="flex-start">
      <ThemeIcon size={16} color="yellow" variant="transparent"><IconAlertCircle size={16} /></ThemeIcon>
      {/* The link runs on with the text, so it wraps with it instead of standing in a column. */}
      <Text size="xs">
        Published, but the MCP server does not serve it: {reason.message}
        {reason.backend && <>{" "}<Anchor component="button" type="button" size="xs" onClick={() => onOpenBackend(reason.backend!)}>Open {reason.backend}</Anchor></>}
      </Text>
    </Group>
  );
}
