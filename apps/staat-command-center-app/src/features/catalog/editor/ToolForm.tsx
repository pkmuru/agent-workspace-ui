import { ActionIcon, Alert, Anchor, Badge, Box, Button, Checkbox, Code, Collapse, Group, NumberInput, Paper, Radio, SegmentedControl, Select, SimpleGrid, Stack, Switch, TagsInput, Text, TextInput, Textarea, Tooltip } from "@mantine/core";
import { IconAlertTriangle, IconPlus, IconTrash } from "@tabler/icons-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { ArgChips, CATALOG_STATE_HINTS, JsonField, besideOthers, insertAtCursor } from "@/features/catalog/catalogUi";
import { StateBadge } from "@/ui/entryUi";
import { ACTION_TYPES, type CatalogEntry, type CatalogOptions, DESCRIPTION_MAX, HTTP_METHODS, NO_CALL, opensAppOnly, TOOL_NAME_MAX, TOOL_SECTION_MAX, type ToolTextSection } from "@/features/catalog/spec/catalogSchema";
import { ANNOTATION_KEYS, SECTION_TEXT_LABELS } from "@/features/catalog/spec/checks";
import { fieldDomId } from "@/features/catalog/spec/fields";
import { PROPERTY_TYPES, type PropertyRow, type SchemaModel, emptyRow, exampleToText, fromSchema, listable, textToExample, textToValue, toSchema, valueToText } from "@/features/catalog/spec/schemaProperties";

export interface FormProps {
  spec: Record<string, unknown>;
  set: (key: string, value: unknown) => void;
  /** The message to show under a field (an error from the checks or the server), if any. */
  errorOf: (field: string) => string | undefined;
  setJsonError: (field: string, message: string | null) => void;
  /** A new entry: its name can still change. */
  isNew: boolean;
  canEdit: boolean;
}

const mono = { input: { fontFamily: "var(--mantine-font-family-monospace)" } };
const str = (value: unknown) => (typeof value === "string" ? value : "");
/** The Backend select's "None": not a catalog name, so no backend can be called that. */
const NO_BACKEND = "(none)";
const isObject = (value: unknown): value is Record<string, unknown> => !!value && typeof value === "object" && !Array.isArray(value);

/** The argument names of a spec's input_schema. */
export function argumentNames(spec: Record<string, unknown>): string[] {
  const schema = spec.input_schema;
  return isObject(schema) && isObject(schema.properties) ? Object.keys(schema.properties) : [];
}

// ---- 1. Basics ------------------------------------------------------------------------------

const ANNOTATIONS: { key: (typeof ANNOTATION_KEYS)[number]; label: string; help: string; default: boolean }[] = [
  { key: "readOnlyHint", label: "Read-only", help: "Only reads; changes nothing. Agents may call it without asking.", default: false },
  { key: "destructiveHint", label: "Destructive", help: "May delete or overwrite data (only matters when not read-only).", default: true },
  { key: "idempotentHint", label: "Idempotent", help: "Calling it twice with the same arguments does no more than once.", default: false },
  { key: "openWorldHint", label: "Open world", help: "Reaches systems outside our control (the internet, other companies).", default: true },
];

/** "n / max" under a text field, red when over. */
function Counter({ length, max }: { length: number; max: number }) {
  return <Text size="xs" c={length > max ? "red" : "dimmed"}>{length.toLocaleString("en")} / {max.toLocaleString("en")}</Text>;
}

/** The other catalog tools for "Insert a tool name…": published first, then by name. */
function otherTools(tools: readonly CatalogEntry[], toolName: string) {
  return tools
    .filter((t) => t.name !== toolName)
    .sort((a, b) => Number(!a.published) - Number(!b.published) || a.name.localeCompare(b.name))
    .map((t) => ({ name: t.name, description: str((t.published ?? t.draft).description) }));
}

/**
 * The sections of the description, in the order the agent reads them. The API joins the filled
 * ones into the description under a heading each; "What the agent sees" shows the result.
 * `picker`: the section sends the agent to other tools, so it gets "Insert a tool name…".
 */
const SECTION_FIELDS: { field: ToolTextSection; placeholder: string; description: string; picker: boolean }[] = [
  {
    field: "use_when",
    placeholder: "The user names an order id, such as A-1001.\nYou need an order's status before you answer.",
    description: "When the agent should use this tool, one case per line: what the user asks for, or what the agent already has.",
    picker: false,
  },
  {
    field: "not_for",
    placeholder: "Looking up clients or customers: use insights_get instead.\nChanging someone's contact details.",
    description: "When the agent must not use this tool, one case per line, and what to use instead.",
    picker: true,
  },
  {
    field: "prerequisites",
    placeholder: "A client_id from contacts_search: never guess one.",
    description: "What the agent needs before it calls, one per line, and where it comes from.",
    picker: true,
  },
  {
    field: "output",
    placeholder: "The order's status, amount and customer.",
    description: "What comes back, in a line or two, so the agent knows what it will have.",
    picker: false,
  },
];

/** One section of the description; with `picker`, a select that inserts another tool's name at the cursor. */
function SectionField({ field, placeholder, description, picker, spec, set, errorOf, canEdit, tools, toolName }: (typeof SECTION_FIELDS)[number] & Pick<FormProps, "spec" | "set" | "errorOf" | "canEdit"> & {
  tools: readonly CatalogEntry[] | undefined;
  /** This tool, left out of the picker. */
  toolName: string;
}) {
  const ref = useRef<HTMLTextAreaElement>(null);
  const label = SECTION_TEXT_LABELS[field];
  const text = str(spec[field]);
  const options = picker ? otherTools(tools ?? [], toolName) : [];
  const descriptions = new Map(options.map((o) => [o.name, o.description]));
  const showPicker = canEdit && options.length > 0;
  // The counter shows as the limit comes near; the whole text's length is under "What the agent sees".
  const showCounter = text.length >= TOOL_SECTION_MAX - 300;
  return (
    <Stack gap={4}>
      <Textarea ref={ref} id={fieldDomId(field)} label={label} autosize minRows={2} maxRows={8} value={text}
        onChange={(e) => set(field, e.currentTarget.value)} error={errorOf(field)} placeholder={placeholder} description={description} />
      {(showPicker || showCounter) && (
        <Group gap="xs" wrap="nowrap">
          {showPicker && (
            <Select size="xs" w={260} placeholder="Insert a tool name…" aria-label={`Insert a tool name in ${label}`} searchable value={null} data={options.map((o) => o.name)}
              nothingFoundMessage="No such tool" comboboxProps={{ width: 360, position: "bottom-start" }}
              renderOption={({ option }) => (
                <Box style={{ minWidth: 0 }}>
                  <Text size="xs" ff="monospace" fw={600}>{option.value}</Text>
                  <Text size="xs" c="dimmed" lineClamp={2}>{descriptions.get(option.value)}</Text>
                </Box>
              )}
              onChange={(name) => name && set(field, insertAtCursor(ref.current, text, name))} />
          )}
          {showCounter && <Box ml="auto"><Counter length={text.length} max={TOOL_SECTION_MAX} /></Box>}
        </Group>
      )}
    </Stack>
  );
}

const ACTION_TYPE_HELP: Record<string, string> = {
  READ: "only reads",
  PREPARE: "drafts or proposes; no effect until a person acts",
  ACT: "sends, submits, books or deletes",
};

/**
 * What the tool is, for people, the register and the agents' prompt: neither field is sent to the
 * MCP server. The action type decides the Read-only hint (the API does the same when it serves
 * the tool), so choosing one sets the hint here too.
 */
function ClassificationFields({ spec, set, errorOf, canEdit, options }: Pick<FormProps, "spec" | "set" | "errorOf" | "canEdit"> & { options: CatalogOptions | undefined }) {
  const actionType = str(spec.action_type);
  const sensitivity = str(spec.sensitivity);
  const levels = options?.sensitivityLevels ?? [];
  const setActionType = (value: string | null) => {
    set("action_type", value);
    if (!value) return;
    const hints: Record<string, unknown> = { ...(isObject(spec.annotations) ? spec.annotations : {}), readOnlyHint: value === "READ" };
    if (value === "READ" && hints.destructiveHint === true) delete hints.destructiveHint;
    set("annotations", hints);
  };
  return (
    <SimpleGrid cols={{ base: 1, sm: 2 }} spacing="md">
      <Select {...besideOthers} id={fieldDomId("action_type")} label="Action type" description="What the tool does to the world. Needed to publish."
        placeholder="Choose one" value={actionType || null} onChange={setActionType} error={errorOf("action_type")} disabled={!canEdit} clearable
        data={(options?.actionTypes ?? ACTION_TYPES).map((type) => ({ value: type, label: ACTION_TYPE_HELP[type] ? `${type}: ${ACTION_TYPE_HELP[type]}` : type }))} />
      <Select {...besideOthers} id={fieldDomId("sensitivity")} label="Sensitivity" description="How the data it returns is classified. Optional."
        placeholder={options && levels.length === 0 ? "No levels configured (catalog.sensitivity_levels)" : "Not classified"}
        value={sensitivity || null} onChange={(value) => set("sensitivity", value ?? "")} error={errorOf("sensitivity")} disabled={!canEdit} clearable
        // A level that is no longer configured stays visible, so it can be seen and changed.
        data={sensitivity && !levels.includes(sensitivity) ? [...levels, sensitivity] : levels} />
    </SimpleGrid>
  );
}

export function BasicsSection({ spec, set, errorOf, isNew, canEdit, backends, tools, options, onOpenBackend }: FormProps & {
  backends: readonly CatalogEntry[] | undefined;
  /** The catalog's tools, for "Insert a tool name…" under Not for and Prerequisites. */
  tools: readonly CatalogEntry[] | undefined;
  /** The choices of Action type and Sensitivity (GET /api/catalog/options). */
  options?: CatalogOptions;
  onOpenBackend: (name: string) => void;
}) {
  const group = str(spec.group);
  const name = str(spec.name);
  const toolName = `${group}_${name}`;
  const description = str(spec.description);
  const annotations = isObject(spec.annotations) ? spec.annotations : {};
  const appOnly = opensAppOnly(spec);
  const backendName = str(spec.backend);
  const backend = backends?.find((b) => b.name === backendName);
  const backendUrl = backend ? str((backend.published ?? backend.draft).base_url) : "";
  const chooseBackend = (value: string | null) => {
    // None: the tool calls nothing, so the call's fields go (an app-only tool must not have them).
    if (value === NO_BACKEND) for (const [key, empty] of Object.entries(NO_CALL)) set(key, empty);
    else if (appOnly && value) {
      set("backend", value);
      set("method", "GET");
      set("path", "/");
    } else set("backend", value ?? "");
  };

  const setAnnotation = (key: string, value: unknown) => {
    const next = { ...annotations };
    if (value === undefined) delete next[key];
    else next[key] = value;
    set("annotations", next);
  };

  return (
    <Stack gap="md">
      <SimpleGrid cols={{ base: 1, sm: 2 }} spacing="md">
        <TextInput {...besideOthers} id={fieldDomId("group")} label="Group" description="Groups related tools; the first part of the name the agent sees."
          placeholder="orders" value={group} onChange={(e) => set("group", e.currentTarget.value)} error={errorOf("group")} styles={mono}
          readOnly={!isNew} data-autofocus={isNew || undefined} />
        <TextInput {...besideOthers} id={fieldDomId("name")} label="Name" description="What it does, as a short verb: get, search, create."
          placeholder="get" value={name} onChange={(e) => set("name", e.currentTarget.value)} error={errorOf("name")} styles={mono} readOnly={!isNew} />
      </SimpleGrid>
      <Group gap="xs" align="baseline">
        <Text size="sm" c="dimmed">The agent sees:</Text>
        <Code fz="sm" fw={700}>{toolName}</Code>
        {toolName.length > TOOL_NAME_MAX - 8 && <Text size="xs" c={toolName.length > TOOL_NAME_MAX ? "red" : "dimmed"}>{toolName.length}/{TOOL_NAME_MAX}</Text>}
        {!isNew && <Text size="xs" c="dimmed">To rename, duplicate it and delete this one.</Text>}
      </Group>

      <Stack gap={4}>
        <Textarea id={fieldDomId("description")} label="Description" autosize minRows={3} maxRows={10} value={description}
          onChange={(e) => set("description", e.currentTarget.value)} error={errorOf("description")}
          placeholder={'Get one order by its id. Example: order_id "A-1001".'}
          description="What the tool does, in a sentence or two, with an example call. The agent picks tools by this text and the four sections below: together they are what it reads." />
        {/* The counter shows from 3,000 characters, as the limit comes near. */}
        {description.length >= DESCRIPTION_MAX - 1_000 && <Box ml="auto"><Counter length={description.length} max={DESCRIPTION_MAX} /></Box>}
      </Stack>
      {SECTION_FIELDS.map((section) => (
        <SectionField key={section.field} {...section} spec={spec} set={set} errorOf={errorOf} canEdit={canEdit} tools={tools} toolName={toolName} />
      ))}
      <ClassificationFields spec={spec} set={set} errorOf={errorOf} canEdit={canEdit} options={options} />

      <Stack gap={4}>
        <Select id={fieldDomId("backend")} label="Backend" description="The service this tool calls. The test and the MCP server use its published version. None: the tool only opens an app."
          placeholder={backends?.length ? "Choose a backend" : "No backends yet"} searchable value={appOnly ? NO_BACKEND : backendName || null}
          data={[{ value: NO_BACKEND, label: "None: opens an app, calls nothing" }, ...(backends ?? []).map((b) => ({ value: b.name, label: `${b.name}${b.published ? "" : " (not published)"}` }))]}
          onChange={chooseBackend} error={errorOf("backend")} disabled={!canEdit} styles={mono} nothingFoundMessage="No such backend" />
        {appOnly && (
          <Text size="xs" c="dimmed">
            This tool calls nothing. The agent calls it when the user should see its app (Response): the app gets the arguments and fetches what it shows itself, with the tools it may call (App catalog).
          </Text>
        )}
        {backend && (
          <Group gap="xs" wrap="nowrap">
            <StateBadge hints={CATALOG_STATE_HINTS} state={backend.state} size="xs" />
            <Text size="xs" ff="monospace" c="dimmed" style={{ overflowWrap: "anywhere" }}>{backendUrl}</Text>
            <Anchor size="xs" component="button" type="button" onClick={() => onOpenBackend(backend.name)}>Open</Anchor>
          </Group>
        )}
        {backend && !backend.published && (
          <Alert color="yellow" variant="light" p="xs" icon={<IconAlertTriangle size={16} />}>
            <Text size="xs">
              {backend.name} is not published, so this tool can be neither tested nor published.{" "}
              <Anchor size="xs" component="button" type="button" onClick={() => onOpenBackend(backend.name)}>Publish {backend.name}</Anchor>
            </Text>
          </Alert>
        )}
      </Stack>

      <Switch id={fieldDomId("enabled")} label="Offered to agents" description="Off: kept in the catalog, but the MCP server does not list it."
        checked={spec.enabled !== false} onChange={(e) => set("enabled", e.currentTarget.checked)} />

      <Box id={fieldDomId("annotations")}>
        <Text size="sm" fw={500}>Hints for the agent</Text>
        <Text size="xs" c="dimmed" mb={6}>MCP annotations. Unset means the MCP default, shown greyed.</Text>
        <SimpleGrid cols={{ base: 1, sm: 2 }} spacing="xs" verticalSpacing="xs">
          {ANNOTATIONS.map((a) => {
            const value = annotations[a.key];
            const isSet = typeof value === "boolean";
            // The API serves a tool that has an action type with the Read-only hint that follows from it.
            const decided = a.key === "readOnlyHint" && !!spec.action_type;
            return (
              <Group key={a.key} gap={6} wrap="nowrap" align="flex-start">
                <Switch checked={decided ? spec.action_type === "READ" : isSet ? value : a.default} onChange={(e) => setAnnotation(a.key, e.currentTarget.checked)} aria-label={a.label}
                  style={{ opacity: isSet || decided ? 1 : 0.55 }} mt={2} disabled={decided} />
                <Box style={{ minWidth: 0 }}>
                  <Group gap={4}>
                    <Text size="sm">{a.label}</Text>
                    {decided ? <Text size="xs" c="dimmed">(from the action type)</Text> : isSet ? (
                      <Anchor component="button" type="button" size="xs" c="dimmed" onClick={() => setAnnotation(a.key, undefined)}>reset</Anchor>
                    ) : <Text size="xs" c="dimmed">(default)</Text>}
                  </Group>
                  <Text size="xs" c="dimmed">{a.help}</Text>
                </Box>
              </Group>
            );
          })}
        </SimpleGrid>
        <TextInput mt="xs" size="xs" label="Title (optional)" description="A human-readable name some clients show instead of the tool name."
          placeholder="Get order" value={str(annotations.title)} onChange={(e) => setAnnotation("title", e.currentTarget.value || undefined)} />
        {errorOf("annotations") && <Text size="xs" c="red" mt={4}>{errorOf("annotations")}</Text>}
      </Box>
    </Stack>
  );
}

// ---- 2. Arguments ---------------------------------------------------------------------------

function PropertyEditor({ row, onChange, onRemove, autoFocus }: { row: PropertyRow; onChange: (row: PropertyRow) => void; onRemove: () => void; autoFocus: boolean }) {
  const hasMore = row.enum !== null || !!row.pattern || row.default !== undefined;
  const [more, setMore] = useState(hasMore);
  const [defaultText, setDefaultText] = useState(() => valueToText(row.default, row.type));
  const [defaultError, setDefaultError] = useState<string | null>(null);
  const extraKeys = Object.keys(row.extra).filter((k) => k !== "$value" && !(k === "type" && row.type !== null));

  return (
    <Paper withBorder p="xs" radius="sm">
      <Stack gap={6}>
        <Group gap="xs" wrap="nowrap" align="flex-end">
          <TextInput label="Name" placeholder="order_id" value={row.name} onChange={(e) => onChange({ ...row, name: e.currentTarget.value })}
            styles={mono} style={{ flex: 2, minWidth: 0 }} size="xs" autoFocus={autoFocus} />
          <Select label="Type" size="xs" style={{ flex: 1, minWidth: 96 }} value={row.type ?? "__other"} allowDeselect={false}
            data={[...PROPERTY_TYPES.map((t) => ({ value: t, label: t })), ...(row.type === null ? [{ value: "__other", label: "other (JSON)" }] : [])]}
            onChange={(v) => v && v !== "__other" && onChange({ ...row, type: v as PropertyRow["type"] })} />
          <Checkbox label="Required" size="xs" checked={row.required} onChange={(e) => onChange({ ...row, required: e.currentTarget.checked })} mb={6} />
          <Tooltip label="Remove argument">
            <ActionIcon variant="subtle" color="gray" onClick={onRemove} aria-label={`Remove ${row.name || "argument"}`} mb={2}>
              <IconTrash size={15} />
            </ActionIcon>
          </Tooltip>
        </Group>
        <TextInput size="xs" placeholder="What the agent should pass, with an example: The order id, e.g. A-1001."
          value={row.description} onChange={(e) => onChange({ ...row, description: e.currentTarget.value })} aria-label="Description" />
        {/* splitChars: none, so an example may contain a comma ("Hello, world", [1, 2]). */}
        <TagsInput size="xs" label="Examples" placeholder={row.examples?.length ? undefined : "A sample value, then Enter"} splitChars={[]}
          description="Sample values. The agent sees them, and the Test panel starts with the first one."
          value={(row.examples ?? []).map(exampleToText)}
          onChange={(texts) => onChange({ ...row, examples: texts.length === 0 ? null : texts.map((text) => textToExample(text, row.type)) })} />
        <Group gap="xs">
          <Anchor component="button" type="button" size="xs" onClick={() => setMore((m) => !m)}>
            {more ? "Fewer options" : "Allowed values, pattern, default"}
          </Anchor>
          {extraKeys.length > 0 && (
            <Tooltip label="Kept as they are; edit them in the JSON Schema tab." withArrow>
              <Badge size="xs" variant="light" color="gray">also: {extraKeys.join(", ")}</Badge>
            </Tooltip>
          )}
        </Group>
        <Collapse expanded={more}>
          <SimpleGrid cols={{ base: 1, sm: 3 }} spacing="xs">
            <TagsInput size="xs" label="Allowed values (enum)" placeholder="Type, then Enter" value={(row.enum ?? []).map((v) => valueToText(v, row.type === "string" ? "string" : null))}
              onChange={(values) => {
                if (values.length === 0) return onChange({ ...row, enum: null });
                const parsed = values.map((v) => {
                  try {
                    return textToValue(v, row.type === "string" || row.type === null ? "string" : row.type);
                  } catch {
                    return v;
                  }
                });
                onChange({ ...row, enum: parsed });
              }} />
            <TextInput size="xs" label="Pattern (regex)" placeholder="^[A-Z]-\d+$" styles={mono} value={row.pattern} onChange={(e) => onChange({ ...row, pattern: e.currentTarget.value })}
              disabled={row.type !== "string" && row.type !== null} />
            <TextInput size="xs" label="Default" placeholder={row.type === "string" ? "normal" : row.type === "boolean" ? "false" : "10"} styles={mono}
              value={defaultText} error={defaultError}
              onChange={(e) => {
                const text = e.currentTarget.value;
                setDefaultText(text);
                if (text === "") {
                  setDefaultError(null);
                  return onChange({ ...row, default: undefined });
                }
                try {
                  onChange({ ...row, default: textToValue(text, row.type) });
                  setDefaultError(null);
                } catch (err) {
                  setDefaultError(err instanceof Error ? err.message : String(err));
                }
              }} />
          </SimpleGrid>
        </Collapse>
      </Stack>
    </Paper>
  );
}

export function ArgumentsSection({ spec, set, errorOf, setJsonError, canEdit }: FormProps) {
  const schema = isObject(spec.input_schema) ? spec.input_schema : { type: "object", properties: {} };
  const canList = listable(schema);
  const [view, setView] = useState<"list" | "json">(canList ? "list" : "json");
  const [model, setModel] = useState<SchemaModel>(() => fromSchema(schema));
  const emitted = useRef<unknown>(spec.input_schema);
  const [added, setAdded] = useState<string | null>(null);

  // The schema changed elsewhere (JSON tab, restore): rebuild the list.
  useEffect(() => {
    if (spec.input_schema !== emitted.current) {
      emitted.current = spec.input_schema;
      if (listable(spec.input_schema)) setModel(fromSchema(spec.input_schema as Record<string, unknown>));
    }
  }, [spec.input_schema]);

  const update = (rows: PropertyRow[]) => {
    const next = { ...model, rows };
    setModel(next);
    const out = toSchema(next);
    emitted.current = out;
    set("input_schema", out);
  };

  const duplicate = useMemo(() => {
    const seen = new Set<string>();
    return model.rows.find((r) => r.name && (seen.has(r.name) || !seen.add(r.name)))?.name;
  }, [model.rows]);

  return (
    <Stack gap="sm" id={fieldDomId("input_schema")} tabIndex={-1}>
      <Group justify="space-between" align="flex-end">
        <Box>
          <Text size="sm" fw={500}>Arguments</Text>
          <Text size="xs" c="dimmed">The JSON Schema the agent fills in. Describe each argument with an example; the agent reads these too.</Text>
        </Box>
        <SegmentedControl size="xs" value={view} onChange={(v) => setView(v as "list" | "json")}
          data={[{ label: "List", value: "list", disabled: !canList }, { label: "JSON Schema", value: "json" }]} />
      </Group>
      {errorOf("input_schema") && <Text size="xs" c="red">{errorOf("input_schema")}</Text>}
      {!canList && <Alert color="gray" variant="light" p="xs"><Text size="xs">This schema is beyond what the list shows; edit it as JSON Schema.</Text></Alert>}
      {duplicate && <Text size="xs" c="red">Two arguments are named {duplicate}; only the last one is kept.</Text>}

      {view === "list" && canList ? (
        <Stack gap="xs">
          {model.rows.length === 0 && <Text size="sm" c="dimmed">No arguments: the tool is called without any.</Text>}
          {model.rows.map((row, i) => (
            <PropertyEditor key={row.id} row={row} autoFocus={row.id === added}
              onChange={(next) => update(model.rows.map((r, j) => (j === i ? next : r)))}
              onRemove={() => update(model.rows.filter((_, j) => j !== i))} />
          ))}
          <Button variant="default" size="xs" w="fit-content" leftSection={<IconPlus size={14} />} disabled={!canEdit}
            onClick={() => {
              const row = emptyRow("");
              setAdded(row.id);
              update([...model.rows, row]);
            }}>
            Add argument
          </Button>
        </Stack>
      ) : (
        <JsonField field="input_schema" label="input_schema" value={spec.input_schema} onChange={(v) => set("input_schema", v)} onJsonError={setJsonError}
          description={'A JSON Schema with "type": "object". Keywords the list does not show (minimum, items, format…) are kept.'}
          minRows={10} maxRows={30} readOnly={!canEdit} />
      )}
    </Stack>
  );
}

// ---- 3. Call --------------------------------------------------------------------------------

const DECODERS = [
  { value: "text", label: "Text", help: "A token stream: each event carries a piece of one answer, joined into text.", sample: 'data: {"delta": "Hel"}' },
  { value: "typed", label: "Typed", help: 'Events that name their kind: streaming text, status, follow-up questions.', sample: 'data: {"type": "streaming", "value": "Hel"}' },
  { value: "array", label: "Array", help: "Neither: every event is kept, the tool returns the list of {event, data}.", sample: 'event: step\ndata: {"n": 1}' },
] as const;

const PROGRESS = [
  { value: "text", label: "The decoded text, as it arrives" },
  { value: "raw", label: "The backend's events unchanged" },
  { value: "none", label: "Nothing; only the final answer" },
];

export function CallSection({ spec, set, errorOf, setJsonError, canEdit, options }: FormProps & {
  /** Its context variables are the "Insert context" chips (GET /api/catalog/options). */
  options?: CatalogOptions;
}) {
  const args = argumentNames(spec);
  const context = options?.contextVariables;
  const pathRef = useRef<HTMLInputElement>(null);
  if (opensAppOnly(spec)) return <NoCall />;
  const sse = isObject(spec.sse) ? spec.sse : null;
  const mode = spec.mode === "sse" ? "sse" : "rest";

  const setMode = (next: string) => {
    set("mode", next);
    if (next === "sse" && !sse) set("sse", { decoder: "text", text_field: null, progress: "text" });
    if (next === "rest" && spec.sse !== null) set("sse", null);
  };
  const setSse = (key: string, value: unknown) => set("sse", { decoder: "text", text_field: null, progress: "text", ...sse, [key]: value });

  return (
    <Stack gap="md">
      <Group gap="md" align="flex-end" wrap="wrap">
        <Box id={fieldDomId("method")}>
          <Text size="sm" fw={500} mb={4}>Method</Text>
          <SegmentedControl size="sm" value={str(spec.method) || "GET"} onChange={(v) => set("method", v)} data={[...HTTP_METHODS]} disabled={!canEdit} />
        </Box>
        <Box id={fieldDomId("mode")}>
          <Text size="sm" fw={500} mb={4}>Response</Text>
          <SegmentedControl size="sm" value={mode} onChange={setMode} disabled={!canEdit}
            data={[{ label: "JSON (REST)", value: "rest" }, { label: "Stream (SSE)", value: "sse" }]} />
        </Box>
      </Group>

      <Box>
        <TextInput ref={pathRef} id={fieldDomId("path")} label="Path" placeholder="/orders/{order_id}" styles={mono} value={str(spec.path)}
          description="After the backend's base URL. {name} is filled from the argument of that name, percent-encoded."
          onChange={(e) => set("path", e.currentTarget.value)} error={errorOf("path")} />
        {canEdit && <ArgChips names={args} label="Insert into the path:" onInsert={(name) => set("path", insertAtCursor(pathRef.current, str(spec.path), `{${name}}`))} />}
      </Box>

      {mode === "sse" && (
        <Paper withBorder p="sm" radius="sm" id={fieldDomId("sse")}>
          <Stack gap="sm">
            <Radio.Group label="How to read the stream" value={str(sse?.decoder) || "text"} onChange={(v) => setSse("decoder", v)} error={errorOf("sse")}>
              <Stack gap={6} mt={6}>
                {DECODERS.map((d) => (
                  <Radio key={d.value} value={d.value} disabled={!canEdit}
                    label={<Text size="sm"><b>{d.label}</b>: {d.help}</Text>}
                    description={<Code fz={11} style={{ whiteSpace: "pre" }}>{d.sample}</Code>} />
                ))}
              </Stack>
            </Radio.Group>
            {(str(sse?.decoder) || "text") === "text" && (
              <TextInput size="xs" label="Text field (optional)" placeholder="delta" styles={mono} value={str(sse?.text_field)}
                description="The JSON property that holds the text. Empty: the first of content, text, delta, answer, message, value."
                onChange={(e) => setSse("text_field", e.currentTarget.value || null)} />
            )}
            <Select size="xs" label="While it streams, the client gets" value={str(sse?.progress) || "text"} data={PROGRESS}
              onChange={(v) => v && setSse("progress", v)} allowDeselect={false} disabled={!canEdit} />
          </Stack>
        </Paper>
      )}

      <Text size="xs" c="dimmed">
        Templates: <Code fz={11}>"${"{args.limit}"}"</Code> is the argument with its type; inside text it is written as text. Empty values are left out, so optional arguments can stay unset.{" "}
        <Code fz={11}>"${"{context.user_gpn}"}"</Code> is a context variable: the MCP server fills it in from the signed-in user's token, so the agent never passes it. A value the token lacks is left out.
      </Text>
      <JsonField field="query" label="Query" value={spec.query} onChange={(v) => set("query", v)} onJsonError={setJsonError} args={args} context={context}
        description="Query parameters as a JSON object; empty for none." placeholder={'{"lines": "${args.include_lines}"}'} emptyValue={{}}
        error={errorOf("query")} readOnly={!canEdit} minRows={2} />
      <JsonField field="body" label="Body" value={spec.body} onChange={(v) => set("body", v)} onJsonError={setJsonError} args={args} context={context} emptyText=""
        description="The JSON body; empty for none (usual for GET)." placeholder={'{"title": "${args.title}", "priority": "${args.priority}"}'}
        error={errorOf("body")} readOnly={!canEdit} minRows={2} />
      <JsonField field="headers" label="Headers" value={spec.headers} onChange={(v) => set("headers", v)} onJsonError={setJsonError} args={args} context={context}
        description="Extra headers, values as text; empty for none. Sign-in headers come from the backend." placeholder={'{"Accept-Language": "${args.language}"}'} emptyValue={{}}
        error={errorOf("headers")} readOnly={!canEdit} minRows={2} />
    </Stack>
  );
}

/** The Call section of a tool without a backend. */
function NoCall() {
  return (
    <Alert variant="light" color="gray" p="sm">
      <Text size="sm">
        This tool has no backend, so it makes no call. The MCP server answers it with its arguments, and the host shows them in its app (Response). The app fetches what it shows itself, by calling the tools it may call (App catalog).
      </Text>
      <Text size="sm" mt={6}>To make it call a service, choose a backend under Basics.</Text>
    </Alert>
  );
}

// ---- 4. Response ----------------------------------------------------------------------------

export function ResponseSection({ spec, set, errorOf, canEdit, onTrySelect, apps, onOpenApp }: FormProps & {
  onTrySelect: () => void;
  /** The App catalog, for App. */
  apps: readonly CatalogEntry[] | undefined;
  onOpenApp: (name: string) => void;
}) {
  const rules = Array.isArray(spec.errors) ? (spec.errors as Record<string, unknown>[]) : [];
  const setRule = (i: number, key: string, value: unknown) => set("errors", rules.map((r, j) => (j === i ? { ...r, [key]: value } : r)));
  const select = typeof spec.select === "string" ? spec.select : "";
  const appOnly = opensAppOnly(spec);
  const appName = str(spec.app);
  const app = apps?.find((a) => a.name === appName);
  // An app the catalog no longer has stays choosable, so the field shows what the spec says.
  const appOptions = (apps ?? []).map((a) => ({ value: a.name, label: `${a.name}: ${str((a.published ?? a.draft).title)}${a.published ? "" : " (not published)"}` }));
  if (appName && !app) appOptions.push({ value: appName, label: `${appName} (not in the App catalog)` });
  return (
    <Stack gap="md">
      <Stack gap={4}>
        <Select id={fieldDomId("app")} label={appOnly ? "App" : "App (optional)"} styles={mono} clearable={!appOnly} searchable value={appName || null} data={appOptions}
          withAsterisk={appOnly}
          description={appOnly
            ? "The page this tool opens: hosts that show MCP apps open it with the tool's arguments. This tool has no backend, so it needs one."
            : "A page of the App catalog that shows the result. Hosts that show MCP apps open it with the tool's result; others show the result as text."}
          placeholder={apps?.length ? (appOnly ? "Choose the app" : "None: the result as text") : "No apps in the App catalog"} nothingFoundMessage="No such app"
          onChange={(v) => set("app", v ?? undefined)} error={errorOf("app")} disabled={!canEdit} />
        {app && (
          <Group gap="xs" wrap="nowrap">
            <StateBadge hints={CATALOG_STATE_HINTS} state={app.state} size="xs" />
            <Text size="xs" ff="monospace" c="dimmed" style={{ overflowWrap: "anywhere" }}>{str((app.published ?? app.draft).html_url)}</Text>
            <Anchor size="xs" component="button" type="button" onClick={() => onOpenApp(app.name)}>Open</Anchor>
          </Group>
        )}
      </Stack>

      {appOnly ? (
        <Text size="sm" c="dimmed">There is no backend answer to reshape or errors to translate: the tool answers with its arguments.</Text>
      ) : <>
      <Box>
        <TextInput id={fieldDomId("select")} label="Select (JMESPath)" styles={mono} value={select} error={errorOf("select")}
          placeholder="{id: id, status: status, amount: total.amount}"
          description="Reshapes the backend's JSON before the agent gets it: keep what the agent needs, drop the rest. Empty: the response as is."
          onChange={(e) => set("select", e.currentTarget.value === "" ? null : e.currentTarget.value)} />
        <Group gap="xs" mt={4}>
          <Anchor component="button" type="button" size="xs" onClick={onTrySelect}>Try it on a real response in the Test panel</Anchor>
          <Anchor href="https://jmespath.org/tutorial.html" target="_blank" rel="noreferrer" size="xs">JMESPath tutorial</Anchor>
        </Group>
      </Box>

      <Box id={fieldDomId("errors")}>
        <Text size="sm" fw={500}>Error messages for the agent</Text>
        <Text size="xs" c="dimmed" mb={6}>
          Turn a backend error into a sentence the agent can act on. The first rule whose status matches (and whose text is in the body, if set) wins. ${"{args.x}"} works in the message.
        </Text>
        <Stack gap="xs">
          {rules.map((rule, i) => (
            <Paper key={i} withBorder p="xs" radius="sm" id={fieldDomId(`errors.${i}`)}>
              <Group gap="xs" align="flex-start" wrap="nowrap">
                <NumberInput id={fieldDomId(`errors.${i}.status`)} size="xs" label="Status" w={90} min={300} max={599} allowDecimal={false} placeholder="404"
                  value={typeof rule.status === "number" ? rule.status : ""} onChange={(v) => setRule(i, "status", typeof v === "number" ? v : null)}
                  error={errorOf(`errors.${i}.status`)} />
                <TextInput id={fieldDomId(`errors.${i}.contains`)} size="xs" label="Body contains (optional)" placeholder="invalid id" style={{ flex: 1 }}
                  value={str(rule.contains)} onChange={(e) => setRule(i, "contains", e.currentTarget.value || null)} />
                <TextInput id={fieldDomId(`errors.${i}.message`)} size="xs" label="Message" placeholder="There is no order ${args.order_id}." style={{ flex: 2 }}
                  value={str(rule.message)} onChange={(e) => setRule(i, "message", e.currentTarget.value)} error={errorOf(`errors.${i}.message`)} />
                <ActionIcon variant="subtle" color="gray" mt={22} onClick={() => set("errors", rules.filter((_, j) => j !== i))} aria-label="Remove rule">
                  <IconTrash size={15} />
                </ActionIcon>
              </Group>
            </Paper>
          ))}
          <Button variant="default" size="xs" w="fit-content" leftSection={<IconPlus size={14} />} disabled={!canEdit}
            onClick={() => set("errors", [...rules, { status: 404, contains: null, message: "" }])}>
            Add rule
          </Button>
        </Stack>
      </Box>
      </>}
    </Stack>
  );
}
