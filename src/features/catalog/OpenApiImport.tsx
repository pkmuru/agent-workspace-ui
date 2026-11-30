import { Alert, Anchor, Autocomplete, Badge, Box, Button, Code, FileButton, Group, ScrollArea, Skeleton, Stack, Text, TextInput, Textarea, Title, UnstyledButton } from "@mantine/core";
import { IconAlertTriangle, IconArrowLeft, IconCircleCheck, IconSearch, IconUpload } from "@tabler/icons-react";
import { memo, useMemo, useState } from "react";
import { ApiError } from "@/api/http";
import { CATALOG_NAME, type CatalogEntry, type OpenApiOperation, type OpenApiOperations, type OpenApiTool, TOOL_NAME_MAX } from "@/features/catalog/spec/catalogSchema";
import { toolChecks } from "@/features/catalog/spec/checks";
import { CodePreview } from "@/ui/CodePreview";
import { type CatalogRoute, emptyCatalogRoute } from "./catalogRoute";
import { pretty } from "./catalogUi";
import { type OpenApiSource, useCatalogActions, useCatalogList, useOpenApiTool, useReadOnlyReason, useReadOpenApi } from "./useCatalog";
import classes from "./catalog.module.css";

/*
 * Import from OpenAPI: our API reads the spec and lists its endpoints; the admin chooses one and it
 * becomes one tool draft. The backend need not exist yet: a draft only names it, publishing checks
 * it, and the editor's checks say so. Only the draft is stored, never the spec.
 */

type Go = (route: CatalogRoute, mode?: "push" | "replace") => void;

const MAX_FILE_BYTES = 5 * 1024 * 1024;
const METHOD_COLOR: Record<string, string> = { GET: "blue", POST: "teal", PUT: "orange", PATCH: "yellow", DELETE: "red" };
const NAME_RULE = "lowercase letters, digits and _, starting with a letter";

const validName = (name: string) => CATALOG_NAME.test(name) && name.length <= 64;
const errorText = (error: unknown) => (error instanceof Error ? error.message : String(error));

interface ReadSpec extends OpenApiSource {
  doc: OpenApiOperations;
}

export function OpenApiImport({ backend: initialBackend, go, canEdit }: { backend: string | null; go: Go; canEdit: boolean }) {
  const reader = useReadOpenApi();
  const tools = useCatalogList("tools");
  const backends = useCatalogList("backends");
  const readOnly = useReadOnlyReason();

  const [text, setText] = useState("");
  const [inputError, setInputError] = useState<string | null>(null);
  const [read, setRead] = useState<ReadSpec | null>(null);
  const [changingSpec, setChangingSpec] = useState(false);
  const [chosenId, setChosenId] = useState<string | null>(null);
  const [backendInput, setBackendInput] = useState<string | null>(null);
  const [created, setCreated] = useState<string[]>([]);

  const firstPublished = backends.data?.find((b) => b.published)?.name;
  const backend = backendInput ?? initialBackend ?? firstPublished ?? read?.doc.suggestedBackend ?? "";
  // Any valid name fills tool.backend; the Backend field replaces it without asking the API again.
  const backendToConvert = validName(backend) ? backend : (read?.doc.suggestedBackend ?? "");
  const converted = useOpenApiTool(read, chosenId, backendToConvert);

  const taken = useMemo(() => (tools.data ? new Set(tools.data.map((e) => e.name)) : null), [tools.data]);
  const backendNames = useMemo(() => (backends.data ?? []).map((b) => b.name), [backends.data]);
  const chosen = read?.doc.operations.find((o) => o.id === chosenId) ?? null;

  const readEndpoints = async () => {
    setInputError(null);
    try {
      const doc = await reader.mutateAsync(text);
      setRead({ id: crypto.randomUUID(), spec: text, doc });
      setChangingSpec(false);
      setChosenId(null);
    } catch (error) {
      setInputError(error instanceof ApiError && error.status === 404
        ? "This API has no OpenAPI import yet (POST /api/catalog/openapi/operations): agent-workspace-api needs it first."
        : errorText(error));
    }
  };

  const upload = async (file: File | null) => {
    setInputError(null);
    if (!file) return;
    if (file.size > MAX_FILE_BYTES) setInputError(`${file.name} is larger than 5 MB.`);
    else setText(await file.text());
  };

  const open = (name: string) => go({ ...emptyCatalogRoute("tools"), name });

  return (
    <Stack p="lg" gap="md">
      <Group gap="xs">
        <Button variant="subtle" color="gray" size="compact-sm" leftSection={<IconArrowLeft size={16} />} onClick={() => go({ ...emptyCatalogRoute("tools"), newFrom: "1" })}>
          New tool
        </Button>
      </Group>
      <Box>
        <Title order={2} fz="xl">Import from OpenAPI</Title>
        <Text size="sm" c="dimmed">
          Choose one endpoint: it becomes one tool draft. Set the backend now or later in the tool editor; nothing is published.
        </Text>
      </Box>
      {!canEdit && <Alert color="gray" variant="light">{readOnly}</Alert>}

      {!read || changingSpec ? (
        <Stack gap="xs" maw={1040}>
          <Textarea label="OpenAPI spec" description="OpenAPI 3.0 or 3.1, JSON or YAML: paste it or upload the file (at most 5 MB)."
            value={text} onChange={(e) => setText(e.currentTarget.value)} autosize minRows={4} maxRows={12} disabled={!canEdit}
            placeholder={"openapi: 3.1.0\ninfo:\n  title: Orders API\n…"} styles={{ input: { fontFamily: "var(--mantine-font-family-monospace)", fontSize: 12 } }} />
          <Group gap="xs">
            <Button onClick={readEndpoints} loading={reader.isPending} disabled={!canEdit || !text.trim()}>Read endpoints</Button>
            <FileButton onChange={upload} accept=".json,.yaml,.yml,application/json,application/yaml,text/yaml" disabled={!canEdit}>
              {(props) => <Button {...props} variant="default" leftSection={<IconUpload size={16} />} disabled={!canEdit}>Upload file</Button>}
            </FileButton>
            {read && <Button variant="subtle" color="gray" onClick={() => setChangingSpec(false)}>Cancel</Button>}
          </Group>
          {inputError && <Alert color="red" variant="light" title="Couldn't read the spec">{inputError}</Alert>}
        </Stack>
      ) : (
        <SpecSummary doc={read.doc} onChange={() => setChangingSpec(true)} />
      )}

      {created.length > 0 && (
        <Alert color="teal" variant="light" icon={<IconCircleCheck size={18} />} title="Drafts created">
          <Group gap="xs">
            {created.map((name) => <Anchor key={name} component="button" size="sm" ff="monospace" onClick={() => open(name)}>{name}</Anchor>)}
          </Group>
        </Alert>
      )}

      {read && (
        <Box className={classes.importGrid}>
          <EndpointList key={read.id} operations={read.doc.operations} chosenId={chosenId} taken={taken} onChoose={setChosenId} />
          <Box>
            {!chosen ? (
              <Text size="sm" c="dimmed" pt="xl">Choose an endpoint to see the tool it becomes.</Text>
            ) : converted.error ? (
              <Alert color="red" variant="light" title={`Couldn't convert ${chosen.id}`}>{converted.error.message}</Alert>
            ) : !converted.data ? (
              <Stack gap="sm"><Skeleton h={28} /><Skeleton h={120} /><Skeleton h={240} /></Stack>
            ) : (
              <ChosenEndpoint key={`${read.id} ${chosen.id}`} operation={chosen} result={converted.data} backend={backend} onBackend={setBackendInput}
                backendNames={backendNames} backends={backends.data} taken={taken} created={created} canEdit={canEdit}
                onCreated={(name) => setCreated((list) => [...list, name])} onOpen={open} />
            )}
          </Box>
        </Box>
      )}
    </Stack>
  );
}

/** The spec that was read, with the hints for whoever creates its backend. */
function SpecSummary({ doc, onChange }: { doc: OpenApiOperations; onChange: () => void }) {
  return (
    <Group justify="space-between" align="flex-start" wrap="nowrap" maw={1040}>
      <Stack gap={2}>
        <Text fw={700}>{doc.title} <Text span c="dimmed" fw={400}>{doc.version}</Text></Text>
        <Text size="sm">Server: {doc.server ? <Code>{doc.server}</Code> : <Text span c="dimmed">none in the spec</Text>}</Text>
        {doc.security.map((hint) => <Text key={hint} size="sm">Sign-in: {hint}</Text>)}
        <Text size="xs" c="dimmed">Use these when you create the backend.</Text>
      </Stack>
      <Button variant="default" size="xs" onClick={onChange}>Change spec</Button>
    </Group>
  );
}

function MethodBadge({ method }: { method: string }) {
  return <Badge variant="light" color={METHOD_COLOR[method] ?? "gray"} radius="sm" w={64} style={{ flexShrink: 0 }}>{method}</Badge>;
}

/** Endpoints whose method, path, summary, operationId or tag hold every word of the query, by first tag. */
function groupByTag(operations: OpenApiOperation[], query: string) {
  const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const groups = new Map<string, OpenApiOperation[]>();
  for (const op of operations) {
    if (words.length > 0) {
      const text = `${op.method} ${op.path} ${op.summary ?? ""} ${op.operationId ?? ""} ${op.tags.join(" ")}`.toLowerCase();
      if (!words.every((word) => text.includes(word))) continue;
    }
    const tag = op.tags[0] ?? "other";
    const group = groups.get(tag);
    if (group) group.push(op);
    else groups.set(tag, [op]);
  }
  return [...groups].map(([tag, ops]) => ({ tag, operations: ops }));
}

/** All endpoints of the spec, by tag; the search only filters. */
const EndpointList = memo(function EndpointList({ operations, chosenId, taken, onChoose }: {
  operations: OpenApiOperation[];
  chosenId: string | null;
  taken: ReadonlySet<string> | null;
  onChoose: (id: string) => void;
}) {
  const [query, setQuery] = useState("");
  const groups = useMemo(() => groupByTag(operations, query), [operations, query]);
  const shown = groups.reduce((n, group) => n + group.operations.length, 0);

  return (
    <Stack gap="xs">
      <Group justify="space-between">
        <Text fw={700}>Endpoints ({operations.length})</Text>
        {query.trim() && <Text size="xs" c="dimmed">{shown} shown</Text>}
      </Group>
      <TextInput placeholder="Search path, summary, operationId or tag" aria-label="Search endpoints" leftSection={<IconSearch size={14} />}
        value={query} onChange={(e) => setQuery(e.currentTarget.value)} />
      <ScrollArea.Autosize mah="65vh" type="auto" offsetScrollbars>
        {groups.map((group) => (
          <Box key={group.tag} mb="sm">
            <Text size="xs" fw={700} c="dimmed" tt="uppercase" px={10} mb={4}>{group.tag}</Text>
            {group.operations.map((op) => (
              <EndpointRow key={op.id} operation={op} active={op.id === chosenId} inCatalog={!!taken?.has(op.toolName)} onChoose={onChoose} />
            ))}
          </Box>
        ))}
        {shown === 0 && <Text size="sm" c="dimmed">No endpoint matches.</Text>}
      </ScrollArea.Autosize>
    </Stack>
  );
});

const EndpointRow = memo(function EndpointRow({ operation, active, inCatalog, onChoose }: {
  operation: OpenApiOperation;
  active: boolean;
  inCatalog: boolean;
  onChoose: (id: string) => void;
}) {
  return (
    <UnstyledButton className={classes.endpoint} data-active={active || undefined} disabled={!!operation.unsupported}
      onClick={() => onChoose(operation.id)} aria-current={active || undefined}>
      <Group gap="xs" wrap="nowrap" align="flex-start">
        <MethodBadge method={operation.method} />
        <Box style={{ flex: 1, minWidth: 0 }}>
          <Text size="sm" ff="monospace" style={{ wordBreak: "break-all" }}>{operation.path}</Text>
          {operation.summary && <Text size="xs" c="dimmed" lineClamp={1}>{operation.summary}</Text>}
          {operation.unsupported && <Text size="xs" c="dimmed">Not supported: {operation.unsupported}</Text>}
        </Box>
        {inCatalog && <Badge size="xs" variant="light" color="teal" style={{ flexShrink: 0 }}>in catalog</Badge>}
        {operation.deprecated && <Badge size="xs" variant="light" color="gray" style={{ flexShrink: 0 }}>deprecated</Badge>}
      </Group>
    </UnstyledButton>
  );
});

/** The chosen endpoint as a tool: its name, its backend, what to check, the spec, and Create draft. */
function ChosenEndpoint({ operation, result, backend, onBackend, backendNames, backends, taken, created, canEdit, onCreated, onOpen }: {
  operation: OpenApiOperation;
  result: OpenApiTool;
  backend: string;
  onBackend: (name: string) => void;
  backendNames: string[];
  backends: readonly CatalogEntry[] | undefined;
  /** null until the tools list is loaded: a draft is not created before it is known to be free. */
  taken: ReadonlySet<string> | null;
  created: readonly string[];
  canEdit: boolean;
  onCreated: (name: string) => void;
  onOpen: (name: string) => void;
}) {
  const { save, busy } = useCatalogActions("tools");
  const [group, setGroup] = useState(result.tool.group);
  const [name, setName] = useState(result.tool.name);
  const [saveError, setSaveError] = useState<string | null>(null);

  const toolName = `${group}_${name}`;
  const spec = useMemo(() => ({ ...result.tool, backend, group, name }), [result.tool, backend, group, name]);
  // Name and group problems show on their fields.
  const checks = useMemo(() => toolChecks(spec, { backends }).filter((c) => c.field !== "name" && c.field !== "group"), [spec, backends]);
  const done = created.includes(toolName);

  const groupError = CATALOG_NAME.test(group) ? null : NAME_RULE;
  const nameError = CATALOG_NAME.test(name) ? null : NAME_RULE;
  const backendError = validName(backend) ? null : NAME_RULE;
  const toolNameError =
    toolName.length > TOOL_NAME_MAX ? `${toolName} has ${toolName.length} characters; at most ${TOOL_NAME_MAX}.`
    : !done && taken?.has(toolName) ? `${toolName} is already in the catalog, and creating it would replace its draft: choose another name.`
    : null;
  const blocked = !canEdit || busy || !taken || done || !!(groupError || nameError || backendError || toolNameError);

  const create = async () => {
    setSaveError(null);
    try {
      const entry = await save({ name: toolName, spec });
      onCreated(entry.name);
    } catch (error) {
      setSaveError(errorText(error));
    }
  };

  return (
    <Stack gap="sm">
      <Box>
        <Group gap="xs" wrap="nowrap">
          <MethodBadge method={operation.method} />
          <Text fw={700} ff="monospace" style={{ wordBreak: "break-all" }}>{operation.path}</Text>
        </Group>
        {(operation.summary || operation.operationId) && (
          <Text size="sm" c="dimmed" mt={4}>{operation.summary}{operation.summary && operation.operationId ? " · " : ""}{operation.operationId && <Code>{operation.operationId}</Code>}</Text>
        )}
      </Box>

      <Group grow align="flex-start">
        <TextInput label="Group" value={group} onChange={(e) => setGroup(e.currentTarget.value)} error={groupError} disabled={!canEdit} />
        <TextInput label="Name" value={name} onChange={(e) => setName(e.currentTarget.value)} error={nameError} disabled={!canEdit} />
      </Group>
      <Text size="sm">The agent sees it as <Code>{toolName}</Code></Text>
      {toolNameError && <Text size="sm" c="red">{toolNameError}</Text>}

      <Autocomplete label="Backend" description="Any name: it doesn't have to exist yet. The editor's checks remind you to create or choose it before publishing."
        data={backendNames} value={backend} onChange={onBackend} error={backendError} disabled={!canEdit} />

      {(result.warnings.length > 0 || checks.length > 0) && (
        <Box>
          <Text size="sm" fw={700} mb={4}>To check before publishing</Text>
          <Stack gap={4}>
            {result.warnings.map((warning) => (
              <Group key={warning} gap={6} wrap="nowrap" align="flex-start">
                <IconAlertTriangle size={16} color="var(--mantine-color-yellow-6)" style={{ flexShrink: 0, marginTop: 2 }} />
                <Text size="sm">{warning}</Text>
              </Group>
            ))}
            {checks.map((check) => (
              <Group key={check.id} gap={6} wrap="nowrap" align="flex-start">
                <IconAlertTriangle size={16} color={`var(--mantine-color-${check.level === "error" ? "red" : "yellow"}-6)`} style={{ flexShrink: 0, marginTop: 2 }} />
                <Text size="sm">{check.message}</Text>
              </Group>
            ))}
          </Stack>
        </Box>
      )}

      <CodePreview text={pretty(spec)} maxLines={24} maxChars={4000} />

      {saveError && <Alert color="red" variant="light" title="Couldn't create the draft">{saveError}</Alert>}
      <Group gap="sm">
        <Button onClick={create} loading={busy} disabled={blocked}>Create draft</Button>
        {done && (
          <Text size="sm" c="teal">
            Created. <Anchor component="button" size="sm" onClick={() => onOpen(toolName)}>Open {toolName}</Anchor> to test and publish it.
          </Text>
        )}
      </Group>
    </Stack>
  );
}
