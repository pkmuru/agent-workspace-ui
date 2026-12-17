import { Alert, Anchor, Badge, Box, Button, Code, Group, Kbd, Loader, NumberInput, SegmentedControl, Select, Stack, Switch, Table, Text, TextInput, Textarea, Tooltip } from "@mantine/core";
import { useHotkeys } from "@mantine/hooks";
import { IconAlertCircle, IconCheck, IconPlayerPlay, IconPlayerStop, IconRefresh, IconTerminal2 } from "@tabler/icons-react";
import type { CallToolResult } from "@modelcontextprotocol/client";
import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useAuth } from "@/auth/AuthContext";
import { config } from "@/config";
import { checkTool } from "@/features/catalog/catalogApi";
import { pretty } from "@/features/catalog/catalogUi";
import { CopyIcon, Panel } from "@/ui/entryUi";
import { RequestPreviewView } from "@/features/catalog/Inspector";
import { type TestOutcome, runCatalogTest } from "@/features/catalog/mcpApi";
import { type CatalogEntry, opensAppOnly, type SseEvent, type TestTrace } from "@/features/catalog/spec/catalogSchema";
import { appUri } from "@/features/catalog/spec/appResource";
import { AppPreview } from "@/features/mcp-apps/AppPreview";
import { curlCommand } from "@/features/catalog/spec/curl";
import { searchJmesPath } from "@/features/catalog/spec/jmespath";
import { exampleToText, sameJson } from "@/features/catalog/spec/schemaProperties";
import { buildRequest, contextPlaceholders } from "@/features/catalog/spec/template";
import { useCatalogOptions } from "@/features/catalog/useCatalog";
import { CodePreview } from "@/ui/CodePreview";
import { type ArgField, type TestProblem, appOnlyResult, argFields, argsToSend, explainFailure, explainOutcome, initialArgs, loadRememberedArgs, rememberArgs, seededArgs, selectInput, syncSuggested, toolCallResult } from "./testing";
import classes from "@/features/catalog/catalog.module.css";

const isMac = typeof navigator !== "undefined" && /Mac|iPhone|iPad/.test(navigator.platform);
export const MOD_KEY = isMac ? "⌘" : "Ctrl";
/** The test panel's element id, to scroll to it. */
export const TEST_PANEL_ID = "catalog-test-panel";

// ---- Arguments ------------------------------------------------------------------------------

function JsonArg({ field, value, onChange }: { field: ArgField; value: unknown; onChange: (v: unknown) => void }) {
  const [text, setText] = useState(() => (value === undefined ? "" : JSON.stringify(value)));
  const [error, setError] = useState<string | null>(null);
  return (
    <Textarea label={field.name} withAsterisk={field.required} description={field.description || "JSON value"} value={text} autosize minRows={1} maxRows={6}
      styles={{ input: { fontFamily: "var(--mantine-font-family-monospace)", fontSize: 12.5 } }} error={error}
      placeholder='e.g. ["a", "b"]'
      onChange={(e) => {
        const next = e.currentTarget.value;
        setText(next);
        if (!next.trim()) {
          setError(null);
          onChange(undefined);
          return;
        }
        try {
          onChange(JSON.parse(next));
          setError(null);
        } catch (err) {
          setError(`Invalid JSON: ${err instanceof Error ? err.message : String(err)}`);
        }
      }} />
  );
}

function ArgInput({ field, value, onChange, autoFocus }: { field: ArgField; value: unknown; onChange: (v: unknown) => void; autoFocus?: boolean }) {
  const common = { label: <Text span ff="monospace" fz="sm">{field.name}</Text>, withAsterisk: field.required, description: field.description || undefined, autoFocus };
  switch (field.kind) {
    case "string":
      return <TextInput {...common} value={typeof value === "string" ? value : value === undefined ? "" : String(value)} onChange={(e) => onChange(e.currentTarget.value)} />;
    case "enum":
      return (
        <Select {...common} clearable data={field.options.map(String)} value={value === undefined ? null : String(value)}
          onChange={(v) => onChange(v === null ? undefined : (field.options.find((o) => String(o) === v) ?? v))} />
      );
    case "number":
    case "integer":
      return (
        <NumberInput {...common} allowDecimal={field.kind === "number"} value={typeof value === "number" ? value : ""}
          onChange={(v) => onChange(typeof v === "number" ? v : undefined)} />
      );
    case "boolean":
      return (
        <Stack gap={2}>
          <Text size="sm" fw={500}>
            <Text span ff="monospace" fz="sm">{field.name}</Text>
            {field.required && <Text span c="red"> *</Text>}
          </Text>
          {field.description && <Text size="xs" c="dimmed">{field.description}</Text>}
          <SegmentedControl size="xs" w="fit-content" value={value === true ? "true" : value === false ? "false" : ""}
            onChange={(v) => onChange(v === "" ? undefined : v === "true")}
            data={[{ label: "not set", value: "" }, { label: "true", value: "true" }, { label: "false", value: "false" }]} />
        </Stack>
      );
    default:
      return <JsonArg field={field} value={value} onChange={onChange} />;
  }
}

/** The schema's examples for one argument: a click puts that one into the field. */
function ExampleChips({ field, value, onPick }: { field: ArgField; value: unknown; onPick: (example: unknown) => void }) {
  if (field.examples.length === 0) return null;
  return (
    <Group gap={4} mt={4}>
      <Text size="xs" c="dimmed">Examples:</Text>
      {field.examples.map((example, i) => (
        <Button key={i} size="compact-xs" variant={sameJson(example, value) ? "filled" : "light"} color="gray" ff="monospace" fw={400} maw={220}
          title={exampleToText(example)} onClick={() => onPick(example)}>
          {exampleToText(example)}
        </Button>
      ))}
    </Group>
  );
}

// ---- Result and trace -----------------------------------------------------------------------

function statusColor(status: number | null | undefined) {
  if (!status) return "gray";
  if (status < 300) return "teal";
  if (status < 400) return "yellow";
  if (status < 500) return "orange";
  return "red";
}

function prettyBody(text: string | null | undefined): string {
  if (!text) return "";
  try {
    return pretty(JSON.parse(text));
  } catch {
    return text;
  }
}

function SseEvents({ events }: { events: SseEvent[] }) {
  const [raw, setRaw] = useState(false);
  const rawText = events.map((e) => `${e.event && e.event !== "message" ? `event: ${e.event}\n` : ""}data: ${e.data}\n`).join("\n");
  return (
    <Stack gap={4}>
      <Group justify="space-between">
        <Text size="xs" fw={700}>{events.length} {events.length === 1 ? "event" : "events"}</Text>
        <Switch size="xs" label="Raw" checked={raw} onChange={(e) => setRaw(e.currentTarget.checked)} />
      </Group>
      {raw ? <CodePreview text={rawText} maxLines={20} /> : (
        <Box mah={320} style={{ overflow: "auto" }}>
          <Table fz="xs" verticalSpacing={2} horizontalSpacing={6} striped>
            <Table.Tbody>
              {events.map((e, i) => (
                <Table.Tr key={i}>
                  <Table.Td c="dimmed" style={{ width: 1, whiteSpace: "nowrap", verticalAlign: "top" }}>{i + 1}</Table.Td>
                  <Table.Td ff="monospace" style={{ width: 1, whiteSpace: "nowrap", verticalAlign: "top" }}>{e.event ?? "message"}</Table.Td>
                  <Table.Td ff="monospace" style={{ wordBreak: "break-word", whiteSpace: "pre-wrap" }}>{e.data}</Table.Td>
                </Table.Tr>
              ))}
            </Table.Tbody>
          </Table>
        </Box>
      )}
    </Stack>
  );
}

function Headers({ headers }: { headers: Record<string, string> }) {
  const entries = Object.entries(headers);
  if (entries.length === 0) return null;
  return (
    <Table fz="xs" verticalSpacing={1} horizontalSpacing={6} withRowBorders={false}>
      <Table.Tbody>
        {entries.map(([name, value]) => (
          <Table.Tr key={name}>
            <Table.Td ff="monospace" c="dimmed" style={{ whiteSpace: "nowrap", verticalAlign: "top", width: 1 }}>{name}</Table.Td>
            <Table.Td ff="monospace" style={{ wordBreak: "break-all" }}>{value}</Table.Td>
          </Table.Tr>
        ))}
      </Table.Tbody>
    </Table>
  );
}

function Trace({ trace }: { trace: TestTrace }) {
  const curl = curlCommand(trace);
  return (
    <Stack gap="sm">
      <Box>
        <Group justify="space-between" wrap="nowrap" mb={2}>
          <Text size="xs" fw={700}>Request to the backend</Text>
          {curl && (
            <Tooltip label="Secrets stay redacted: paste your own token in their place." withArrow multiline w={240}>
              <Box>
                <CopyIcon value={curl} label="Copy as curl" />
              </Box>
            </Tooltip>
          )}
        </Group>
        {trace.method ? (
          <>
            <Code block fz="xs" style={{ whiteSpace: "pre-wrap", wordBreak: "break-all" }}>{`${trace.method} ${trace.url}`}</Code>
            <Headers headers={trace.request_headers ?? {}} />
            {trace.request_body && <CodePreview text={prettyBody(trace.request_body)} maxLines={10} />}
          </>
        ) : <Text size="xs" c="dimmed">No request was sent (the MCP server stopped before calling the backend).</Text>}
      </Box>
      <Box>
        <Group gap="xs" mb={2}>
          <Text size="xs" fw={700}>Response</Text>
          {trace.status !== null && <Badge size="sm" color={statusColor(trace.status)} variant="light">{trace.status}</Badge>}
          {trace.duration_ms !== undefined && <Text size="xs" c="dimmed">{trace.duration_ms} ms on the MCP server</Text>}
        </Group>
        {trace.sse_events !== undefined ? <SseEvents events={trace.sse_events} />
          : trace.response_body ? <CodePreview text={prettyBody(trace.response_body)} maxLines={16} />
          : <Text size="xs" c="dimmed">{trace.status === null ? "No response." : "Empty body."}</Text>}
      </Box>
    </Stack>
  );
}

function TrySelect({ data, current, onUse, canEdit }: { data: unknown; current: string | null; onUse: (expression: string | null) => void; canEdit: boolean }) {
  const [expression, setExpression] = useState(current ?? "");
  useEffect(() => setExpression(current ?? ""), [current]);
  const result = useMemo(() => (expression.trim() ? searchJmesPath(data, expression) : { ok: true as const, value: data }), [data, expression]);
  const changed = (expression.trim() || null) !== current;
  return (
    <Stack gap={6}>
      <TextInput label="Try select" description="A JMESPath expression on the response above, evaluated here without calling the backend again."
        placeholder="{id: id, status: status, customer: customer.name}" value={expression} onChange={(e) => setExpression(e.currentTarget.value)}
        styles={{ input: { fontFamily: "var(--mantine-font-family-monospace)", fontSize: 12.5 } }}
        error={!result.ok ? result.error : undefined}
        rightSectionWidth={86}
        rightSection={
          <Button size="compact-xs" disabled={!changed || !result.ok || !canEdit} onClick={() => onUse(expression.trim() || null)}>
            Use this
          </Button>
        } />
      {result.ok && <CodePreview text={pretty(result.value)} maxLines={12} />}
      {!expression.trim() && <Text size="xs" c="dimmed">Empty: the tool returns the response as it is.</Text>}
    </Stack>
  );
}

// ---- Panel ----------------------------------------------------------------------------------

interface RunResult {
  /** The arguments it ran with. */
  args: Record<string, unknown>;
  outcome?: TestOutcome;
  problem: TestProblem | null;
  /** The spec that ran, for Try select. */
  spec: Record<string, unknown>;
  source: "draft" | "published";
  /** Total time in the browser, network included. */
  ms: number;
  at: Date;
}

export interface TestPanelProps {
  /** The draft as edited, unsaved changes included. */
  draft: Record<string, unknown>;
  published: Record<string, unknown> | null;
  backends: readonly CatalogEntry[];
  canEdit: boolean;
  focusOnMount: boolean;
  onUseSelect: (expression: string | null) => void;
  onJump: (field: string) => void;
  onOpenBackend: (name: string) => void;
  /** Problems the MCP server reported for fields (a 422), for the checks list. */
  onFieldProblems: (problems: { field: string; message: string }[]) => void;
}

export const TestPanel = memo(function TestPanel({ draft, published, backends, canEdit, focusOnMount, onUseSelect, onJump, onOpenBackend, onFieldProblems }: TestPanelProps) {
  const { getApiToken, getMcpToken, signOut, user } = useAuth();
  const [source, setSource] = useState<"draft" | "published">("draft");
  const spec = source === "published" && published ? published : draft;
  const toolName = `${String(draft.group ?? "")}_${String(draft.name ?? "")}`;
  const fields = useMemo(() => argFields(spec.input_schema), [spec.input_schema]);
  // What the form starts with: the last values used for this tool, else the schema's defaults and examples.
  const [initial] = useState(() => {
    const remembered = loadRememberedArgs(toolName);
    return { values: initialArgs(fields, remembered), seeded: seededArgs(fields, remembered) };
  });
  const [values, setValues] = useState<Record<string, unknown>>(initial.values);
  const valuesRef = useRef(values);
  valuesRef.current = values;
  // The values the form filled in itself (from the schema). They follow the schema while the
  // developer has not changed them; see syncSuggested.
  const seeded = useRef<Record<string, unknown>>(initial.seeded);
  const [formKey, setFormKey] = useState(0);
  const [rawArgs, setRawArgs] = useState(false);
  const [running, setRunning] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [result, setResult] = useState<RunResult | null>(null);
  const abort = useRef<AbortController | null>(null);
  // The tool's app, opened with a run's arguments and result (a new `run` is a new page).
  const [inApp, setInApp] = useState<{ app: string; args: Record<string, unknown>; result: CallToolResult; run: number } | null>(null);
  const resultRef = useRef<HTMLDivElement>(null);
  const rootRef = useRef<HTMLDivElement>(null);

  // The schema changed (an argument or one of its examples was added, edited or removed).
  useEffect(() => {
    const next = syncSuggested(valuesRef.current, seeded.current, fields);
    seeded.current = next.seeded;
    if (!next.changed) return;
    setValues(next.values);
    setFormKey((k) => k + 1); // inputs that keep their own text (JSON arguments) start again
  }, [fields]);

  useEffect(() => {
    if (!focusOnMount) return;
    rootRef.current?.scrollIntoView({ block: "start" });
    rootRef.current?.querySelector<HTMLElement>("input, textarea")?.focus({ preventScroll: true });
  }, [focusOnMount]);

  const backendName = typeof spec.backend === "string" ? spec.backend : "";
  const backend = backends.find((b) => b.name === backendName);
  const backendSpec = backend ? (backend.published ?? backend.draft) : undefined;
  const args = useMemo(() => argsToSend(values), [values]);
  // The context variables as "<user_gpn>": only the MCP server knows their values (the tester's own on "Run").
  const contextVariables = useCatalogOptions().data?.contextVariables;
  const context = useMemo(() => contextPlaceholders((contextVariables ?? []).map((v) => v.name)), [contextVariables]);
  const request = useMemo(() => buildRequest(spec, backendSpec, args, context), [spec, backendSpec, args, context]);

  useEffect(() => {
    if (!running) return;
    const started = Date.now();
    const id = window.setInterval(() => setElapsed(Date.now() - started), 100);
    return () => window.clearInterval(id);
  }, [running]);

  const appOnly = opensAppOnly(spec);
  const appName = typeof spec.app === "string" ? spec.app : "";
  const showInApp = useCallback((args: Record<string, unknown>, result: CallToolResult) => {
    setInApp((prev) => ({ app: appName, args, result, run: (prev?.run ?? 0) + 1 }));
    requestAnimationFrame(() => resultRef.current?.scrollIntoView({ block: "nearest", behavior: "smooth" }));
  }, [appName]);

  const run = useCallback(async () => {
    if (appOnly) {
      // Nothing to call: the MCP server answers with the arguments, and the app shows them.
      if (!appName) return;
      rememberArgs(toolName, values);
      setResult(null);
      showInApp(args, appOnlyResult(appName, args));
      return;
    }
    if (running || !config.mcpServerUrl) return;
    if (request.missing.length > 0) {
      // The MCP server would refuse the call: go to the empty argument instead.
      rootRef.current?.querySelector<HTMLElement>(`[data-arg="${request.missing[0]}"] input, [data-arg="${request.missing[0]}"] textarea`)?.focus();
      return;
    }
    rememberArgs(toolName, values);
    const controller = new AbortController();
    abort.current = controller;
    setRunning(true);
    setElapsed(0);
    const started = performance.now();
    const ran = spec;
    setInApp(null);
    try {
      // The MCP server runs a tool as our API serves it (the description finished, without the
      // fields only an author writes), so our API turns this spec into that first.
      const { served } = await checkTool(ran, getApiToken, controller.signal);
      const outcome = await runCatalogTest(served, args, getMcpToken, controller.signal);
      const problem = explainOutcome(outcome, { mcpScopesConfigured: config.msal.mcpScopes.length > 0 });
      onFieldProblems(problem?.problems.filter((p) => p.field) ?? []);
      setResult({ args, outcome, problem, spec: ran, source, ms: Math.round(performance.now() - started), at: new Date() });
    } catch (error) {
      if (controller.signal.aborted) return;
      const problem = explainFailure(error, { mcpServerUrl: config.mcpServerUrl, origin: window.location.origin });
      onFieldProblems(problem.problems.filter((p) => p.field));
      setResult({ args, problem, spec: ran, source, ms: Math.round(performance.now() - started), at: new Date() });
    } finally {
      setRunning(false);
      abort.current = null;
      requestAnimationFrame(() => resultRef.current?.scrollIntoView({ block: "nearest", behavior: "smooth" }));
    }
  }, [appOnly, appName, showInApp, running, request.missing, toolName, values, spec, args, getApiToken, getMcpToken, onFieldProblems, source]);

  useHotkeys([["mod+Enter", () => void run()]], []);

  const body = result?.outcome?.body;
  const trace = body?.trace;
  const selectData = body ? selectInput(body, result.spec, typeof result.spec.select === "string") : null;
  const ok = !!body?.ok && result?.problem === null;

  return (
    <Panel title="Test" id={TEST_PANEL_ID}>
      <Stack gap="sm" ref={rootRef}>
        <Text size="xs" c="dimmed">
          {appOnly
            ? <>Makes no request: a tool without a backend answers with its arguments, and its app {appName ? <b>{appName}</b> : ""} shows them below, as in a chat. The page's own tool calls run as you ({user.name}).</>
            : <>Runs the tool for real: the MCP server calls {backendName ? <b>{backendName}</b> : "the backend"} as you ({user.name}), with your permissions.</>}
        </Text>
        <SegmentedControl size="xs" fullWidth value={source} onChange={(v) => setSource(v as "draft" | "published")}
          data={[
            { label: "Draft (with unsaved edits)", value: "draft" },
            { label: published ? "Published" : "Published (none yet)", value: "published", disabled: !published },
          ]} />

        <Group justify="space-between">
          <Text size="sm" fw={700}>Arguments</Text>
          <Group gap={4}>
            <Button size="compact-xs" variant="subtle" color="gray" leftSection={<IconRefresh size={12} />}
              onClick={() => {
                seeded.current = seededArgs(fields, null);
                setValues(initialArgs(fields, null));
                setFormKey((k) => k + 1);
              }}>
              Reset to examples
            </Button>
            <Switch size="xs" label="Raw JSON" checked={rawArgs} onChange={(e) => setRawArgs(e.currentTarget.checked)} />
          </Group>
        </Group>
        {rawArgs ? (
          <RawArgs key={formKey} values={args} onChange={(v) => setValues(v)} />
        ) : fields.length === 0 ? (
          <Text size="sm" c="dimmed">This tool takes no arguments.</Text>
        ) : (
          <Stack gap="xs" key={formKey}>
            {fields.map((field) => (
              <Box key={field.name} data-arg={field.name}>
                <ArgInput field={field} value={values[field.name]} onChange={(v) => setValues((prev) => ({ ...prev, [field.name]: v }))} />
                <ExampleChips field={field} value={values[field.name]}
                  onPick={(example) => {
                    delete seeded.current[field.name]; // the developer's choice now: it stays when the schema changes
                    setValues((prev) => ({ ...prev, [field.name]: example }));
                    setFormKey((k) => k + 1);
                  }} />
              </Box>
            ))}
          </Stack>
        )}

        {!appOnly && (
          <Box>
            <Text size="sm" fw={700} mb={4}>Request preview</Text>
            <RequestPreviewView request={request} backendKnown={!!backendSpec} />
          </Box>
        )}

        {!config.mcpServerUrl && !appOnly ? (
          <Alert color="gray" variant="light" p="xs">Testing is off: set mcpServerUrl in src/config/api.config.ts.</Alert>
        ) : (
          <Group gap="xs">
            {running ? (
              <Button color="gray" variant="default" leftSection={<IconPlayerStop size={16} />} onClick={() => abort.current?.abort()}>
                Stop
              </Button>
            ) : (
              <Button leftSection={<IconPlayerPlay size={16} />} onClick={() => void run()} disabled={appOnly ? !appName : request.missing.length > 0}>
                {appOnly ? "Open the app" : "Run test"}
              </Button>
            )}
            {running ? (
              <Group gap={6}><Loader size="xs" /><Text size="sm" c="dimmed">Running… {(elapsed / 1000).toFixed(1)} s</Text></Group>
            ) : (
              <Text size="xs" c="dimmed"><Kbd size="xs">{MOD_KEY}</Kbd> + <Kbd size="xs">Enter</Kbd></Text>
            )}
          </Group>
        )}

        {result && (
          <Stack gap="sm" ref={resultRef} className={classes.result}>
            <Group gap="xs" justify="space-between">
              <Group gap="xs">
                <Badge color={ok ? "teal" : "red"} variant="filled" leftSection={ok ? <IconCheck size={12} /> : <IconAlertCircle size={12} />}>
                  {ok ? "Succeeded" : "Failed"}
                </Badge>
                <Text size="xs" c="dimmed">{result.source} · {result.ms} ms · {result.at.toLocaleTimeString()}</Text>
              </Group>
              {body?.request_id && (
                <Tooltip label="Quote this id when asking for the server logs" withArrow>
                  <Group gap={2}>
                    <Text size="xs" c="dimmed" ff="monospace">{body.request_id}</Text>
                    <CopyIcon value={body.request_id} label="Copy request id" />
                  </Group>
                </Tooltip>
              )}
            </Group>

            {result.problem && (
              <Alert color="red" variant="light" title={result.problem.title} icon={<IconAlertCircle size={18} />} styles={{ title: { overflowWrap: "anywhere" } }}>
                <Stack gap={6}>
                  <Text size="sm">{result.problem.detail}</Text>
                  {result.problem.problems.length > 0 && (
                    <Stack gap={2}>
                      {result.problem.problems.map((p, i) => (
                        <Anchor key={i} component="button" type="button" size="sm" ta="left" onClick={() => p.field && onJump(p.field)}>
                          {p.field ? <Code>{p.field}</Code> : null} {p.message}
                        </Anchor>
                      ))}
                    </Stack>
                  )}
                  {result.problem.next.kind === "openBackend" && (
                    <Button size="xs" variant="light" w="fit-content" onClick={() => onOpenBackend((result.problem!.next as { backend: string }).backend)}>
                      Open backend {(result.problem.next as { backend: string }).backend}
                    </Button>
                  )}
                  {result.problem.next.kind === "signIn" && (
                    <Button size="xs" variant="light" w="fit-content" onClick={signOut}>Sign out and in again</Button>
                  )}
                </Stack>
              </Alert>
            )}

            {ok && (
              <Box>
                <Group justify="space-between" mb={2}>
                  <Text size="sm" fw={700}>Result (what the agent gets)</Text>
                  <CopyIcon value={pretty(body?.result ?? null)} label="Copy result" />
                </Group>
                <CodePreview text={pretty(body?.result ?? null)} maxLines={20} />
                {typeof result.spec.app === "string" && result.spec.app && (
                  <Button size="xs" variant="light" mt={6} onClick={() => showInApp(result.args, toolCallResult(body?.result ?? null))}>
                    Show in the app {result.spec.app}
                  </Button>
                )}
              </Box>
            )}

            {selectData && (selectData.ok ? (
              <TrySelect data={selectData.data} current={typeof draft.select === "string" ? draft.select : null} onUse={onUseSelect} canEdit={canEdit} />
            ) : trace?.status && trace.status < 400 ? (
              <Text size="xs" c="dimmed">Try select: {selectData.reason}</Text>
            ) : null)}
            {trace && (
              <Box>
                <Group gap={6} mb={4}>
                  <IconTerminal2 size={14} />
                  <Text size="sm" fw={700}>Trace</Text>
                </Group>
                <Trace trace={trace} />
              </Box>
            )}

          </Stack>
        )}

        {inApp && (
          <Stack gap="xs" ref={result ? undefined : resultRef}>
            <Text size="sm" fw={700}>In the app {inApp.app}</Text>
            {appOnly && <Text size="xs" c="dimmed">The agent gets one line saying the app is shown; the app gets the arguments.</Text>}
            {/* The published app, as the MCP server serves it: a draft app cannot be opened. */}
            <AppPreview key={inApp.run} uri={appUri(inApp.app)} title={inApp.app} toolName={toolName} args={inApp.args} result={inApp.result} />
          </Stack>
        )}
      </Stack>
    </Panel>
  );
});

function RawArgs({ values, onChange }: { values: Record<string, unknown>; onChange: (v: Record<string, unknown>) => void }) {
  const [text, setText] = useState(() => pretty(values));
  const [error, setError] = useState<string | null>(null);
  return (
    <Textarea value={text} autosize minRows={3} maxRows={14} spellCheck={false} description="The arguments object, exactly as an agent would send it."
      styles={{ input: { fontFamily: "var(--mantine-font-family-monospace)", fontSize: 12.5 } }} error={error}
      onChange={(e) => {
        const next = e.currentTarget.value;
        setText(next);
        try {
          const parsed: unknown = JSON.parse(next || "{}");
          if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) throw new Error("must be an object");
          setError(null);
          onChange(parsed as Record<string, unknown>);
        } catch (err) {
          setError(`Invalid JSON: ${err instanceof Error ? err.message : String(err)}`);
        }
      }} />
  );
}
