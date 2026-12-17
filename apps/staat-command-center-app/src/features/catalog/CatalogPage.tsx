import { Box, Group, Skeleton, Tabs, Text, Tooltip } from "@mantine/core";
import { IconAppWindow, IconPlugConnected, IconServer2 } from "@tabler/icons-react";
import { config } from "@/config";
import { EntryEditor } from "@/features/catalog/editor/EntryEditor";
import type { CatalogKind } from "@/features/catalog/spec/catalogSchema";
import { unservedTools } from "@/features/catalog/spec/served";
import { relativeTime } from "@/lib/format";
import { CatalogList } from "./CatalogList";
import { type CatalogRoute, emptyCatalogRoute } from "./catalogRoute";
import { CatalogPreview } from "./CatalogPreview";
import { McpUnreachableError } from "./mcpApi";
import { OpenApiImport } from "./OpenApiImport";
import { StarterChooser } from "./StarterChooser";
import { useCatalogList, useMcpHealth, usePublishedCatalog } from "./useCatalog";
import classes from "./catalog.module.css";

type Go = (route: CatalogRoute, mode?: "push" | "replace") => void;

function Dot({ color }: { color: string }) {
  return <span className={classes.statusDot} style={{ background: `var(--mantine-color-${color}-6)` }} aria-hidden />;
}

/** At a glance: is the MCP server up, and is it serving the current catalog? */
export function McpStatus() {
  const health = useMcpHealth(15_000);
  const published = usePublishedCatalog(!!config.mcpServerUrl);
  const tools = useCatalogList("tools");
  const backends = useCatalogList("backends");
  const apps = useCatalogList("apps");
  const unserved = published.data && tools.data && backends.data ? unservedTools({ tools: tools.data, backends: backends.data, apps: apps.data, published: published.data }) : [];
  const unservedNote = unserved.length > 0
    ? ` Published but not served: ${unserved.map((t) => `${t.name} (${t.reason.message})`).join("; ")}`
    : "";

  let dot = "gray";
  let text: string;
  let hint: string;
  if (!config.mcpServerUrl) {
    text = "MCP server: not configured";
    hint = "Set mcpServerUrl in src/config/api.config.ts to test tools and see what the server serves.";
  } else if (health.isPending) {
    return <Skeleton h={18} w={260} />;
  } else if (health.error) {
    dot = "red";
    text = "MCP server: not reachable";
    hint = health.error instanceof McpUnreachableError
      ? `${config.mcpServerUrl} did not answer. Is it running? Its server.cors_origins must include ${window.location.origin}.`
      : health.error.message;
  } else if (!health.data.catalog) {
    dot = "yellow";
    text = "MCP server is up, catalog off";
    hint = "It does not load the catalog: set catalog.enabled: true in its config.";
  } else {
    const c = health.data.catalog;
    const version = c.version ? c.version.slice(0, 8) : "none";
    text = `MCP server: serving catalog ${version}, ${c.tools} ${c.tools === 1 ? "tool" : "tools"}`;
    hint = `${config.mcpServerUrl} · ${health.data.name ?? ""} ${health.data.version ?? ""}${c.checked_at ? ` · asked the API ${relativeTime(c.checked_at)}` : ""}`;
    if (c.state === "unavailable") {
      dot = "yellow";
      text += " (can't reach the API)";
      hint += ". It keeps serving the last catalog it got and retries; its log says why.";
    } else if (c.state === "starting") {
      dot = "yellow";
      text += " (starting)";
    } else if (published.data && c.version !== published.data.version) {
      dot = "yellow";
      text += ` · behind (latest ${published.data.version.slice(0, 8)})`;
      hint += ". It loads a new catalog within catalog.refresh_seconds (10 s by default).";
    } else if (published.data && c.tools < published.data.tools.length) {
      // Same version, fewer tools: the MCP server skipped some of what it got.
      dot = "yellow";
      text += ` · skipped ${published.data.tools.length - c.tools}`;
      hint += `. It got ${published.data.tools.length} tools and serves ${c.tools}: it skips a tool it cannot read or whose name a code tool has; its log names them.`;
    } else {
      dot = "teal";
      if (published.data) text += " · current";
    }
    if (unserved.length > 0) text += ` · ${unserved.length} published ${unserved.length === 1 ? "tool" : "tools"} not served`;
  }
  hint += unservedNote;
  return (
    <Tooltip label={hint} multiline w={340} withArrow>
      <Group gap={6} wrap="nowrap" tabIndex={0} aria-label={`${text}. ${hint}`} style={{ cursor: "default" }}>
        <Dot color={dot} />
        <IconServer2 size={14} style={{ opacity: 0.6, flexShrink: 0 }} />
        <Text size="xs" c="dimmed" style={{ whiteSpace: "nowrap" }}>{text}</Text>
      </Group>
    </Tooltip>
  );
}

/**
 * The Tool catalog (Tools and Backends) or, for `apps`, the App catalog: the lists, the starter
 * chooser and the editors. `openSkill` opens a skill that links a tool.
 */
export function CatalogPage({ route, go, canEdit, openSkill }: { route: CatalogRoute; go: Go; canEdit: boolean; openSkill: (name: string) => void }) {
  const tools = useCatalogList("tools");
  const backends = useCatalogList("backends");
  const count = (n: number | undefined) => (n === undefined ? "" : ` (${n})`);

  let body;
  if (route.newFrom === "1") body = <Box className={classes.scroll}><StarterChooser kind={route.kind} go={go} canEdit={canEdit} /></Box>;
  else if (route.newFrom === "openapi") body = <Box className={classes.scroll}><OpenApiImport backend={route.from} go={go} canEdit={canEdit} /></Box>;
  else if (route.name || route.newFrom) body = <EntryEditor route={route} go={go} canEdit={canEdit} openSkill={openSkill} />;
  else {
    body = (
      <>
        <Box className={classes.scroll}><CatalogList route={route} go={go} canEdit={canEdit} /></Box>
        <CatalogPreview route={route} go={go} canEdit={canEdit} openSkill={openSkill} />
      </>
    );
  }

  return (
    <Box className={classes.page}>
      <Group justify="space-between" wrap="wrap" gap="xs" px="lg" pt={8} style={{ borderBottom: "1px solid var(--mantine-color-default-border)" }}>
        <Group gap="lg" wrap="nowrap" align="flex-end">
          <Group gap={6} pb={8} wrap="nowrap">
            {route.kind === "apps" ? <IconAppWindow size={18} /> : <IconPlugConnected size={18} />}
            <Text fw={700}>{route.kind === "apps" ? "App catalog" : "Tool catalog"}</Text>
          </Group>
          {route.kind !== "apps" && (
            <Tabs value={route.kind} onChange={(k) => k && go(emptyCatalogRoute(k as CatalogKind))}>
              <Tabs.List style={{ borderBottom: 0 }}>
                <Tabs.Tab value="tools">Tools{count(tools.data?.length)}</Tabs.Tab>
                <Tabs.Tab value="backends">Backends{count(backends.data?.length)}</Tabs.Tab>
              </Tabs.List>
            </Tabs>
          )}
        </Group>
        <Box pb={8}><McpStatus /></Box>
      </Group>
      <Box style={{ flex: 1, minHeight: 0, display: "flex", flexDirection: "column" }}>{body}</Box>
    </Box>
  );
}
