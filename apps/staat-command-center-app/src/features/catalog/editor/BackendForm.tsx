import { Alert, Code, NumberInput, Radio, SimpleGrid, Stack, Switch, TagsInput, Text, TextInput } from "@mantine/core";
import { IconLock } from "@tabler/icons-react";
import { JsonField, besideOthers } from "@/features/catalog/catalogUi";
import { fieldDomId } from "@/features/catalog/spec/fields";
import type { FormProps } from "./ToolForm";

const mono = { input: { fontFamily: "var(--mantine-font-family-monospace)" } };
const str = (value: unknown) => (typeof value === "string" ? value : "");

export function BackendBasics({ spec, set, errorOf, isNew }: FormProps) {
  return (
    <Stack gap="md">
      <TextInput id={fieldDomId("name")} label="Name" description="How tools refer to it. Lowercase letters, digits and _."
        placeholder="orders" styles={mono} value={str(spec.name)} onChange={(e) => set("name", e.currentTarget.value)} error={errorOf("name")} readOnly={!isNew} />
      {!isNew && <Text size="xs" c="dimmed" mt={-10}>To rename, duplicate it and delete this one once no tool uses it.</Text>}
      <TextInput id={fieldDomId("base_url")} label="Base URL" description="Absolute http(s) URL, without a trailing /. Its host must be in the API's catalog.allowed_hosts."
        placeholder="https://orders.example.com/api" styles={mono} value={str(spec.base_url)} onChange={(e) => set("base_url", e.currentTarget.value)} error={errorOf("base_url")} />
      <TextInput id={fieldDomId("probe_path")} label="Probe path (optional)" description="A path the MCP server's checks GET to see that the backend is up; empty: the base URL."
        placeholder="/health" styles={mono} value={str(spec.probe_path)} onChange={(e) => set("probe_path", e.currentTarget.value)} error={errorOf("probe_path")} />
      <Switch id={fieldDomId("enabled")} label="Enabled" description="Off: the MCP server ignores this backend, and its tools stop working."
        checked={spec.enabled !== false} onChange={(e) => set("enabled", e.currentTarget.checked)} />
    </Stack>
  );
}

const AUTH = [
  { value: "obo", label: "As the user (on-behalf-of)", help: "The MCP server exchanges the user's token for one for this backend. The backend sees who asked." },
  { value: "app", label: "As the MCP server", help: "The MCP server's own app token (client credentials). Every user gets the same access." },
  { value: "passthrough", label: "The user's token, as is", help: "Forwards the token the agent sent. Only for backends that accept the MCP server's audience." },
  { value: "api_key", label: "API key", help: "A key in a header. The key itself is a secret on the MCP server." },
  { value: "none", label: "No sign-in", help: "Public or local services only." },
];

export function BackendAuth({ spec, set, errorOf, canEdit }: FormProps) {
  const auth = str(spec.auth) || "obo";
  const scopes = Array.isArray(spec.scopes) ? spec.scopes.filter((s): s is string => typeof s === "string") : [];
  return (
    <Stack gap="md">
      <Radio.Group id={fieldDomId("auth")} label="How the MCP server signs in to this backend" value={auth} onChange={(v) => set("auth", v)}>
        <Stack gap={8} mt={6}>
          {AUTH.map((a) => <Radio key={a.value} value={a.value} label={a.label} description={a.help} disabled={!canEdit} />)}
        </Stack>
      </Radio.Group>

      {(auth === "obo" || auth === "app") && (
        <TagsInput id={fieldDomId("scopes")} label="Scopes" value={scopes} onChange={(v) => set("scopes", v)} error={errorOf("scopes")} styles={mono}
          description={auth === "app" ? 'The backend\'s "/.default" scope; the MCP server\'s app registration needs its application permission.' : "Delegated scopes of the backend's API; press Enter after each."}
          placeholder={auth === "app" ? "api://<backend-client-id>/.default" : "api://<backend-client-id>/access_as_user"} />
      )}

      {auth === "api_key" && (
        <>
          <Alert color="gray" variant="light" icon={<IconLock size={18} />} p="sm">
            <Text size="sm">
              Enter the <b>name</b> of a secret configured on the MCP server, never the key itself: the catalog is readable by every catalog user and stored in the API's database.
              The MCP server's admin sets the value under <Code>secrets:</Code> (or <Code>STAAT_MCP__SECRETS__&lt;NAME&gt;</Code>).
            </Text>
          </Alert>
          <SimpleGrid cols={{ base: 1, sm: 2 }} spacing="md">
            <TextInput {...besideOthers} id={fieldDomId("api_key_ref")} label="Secret name" placeholder="orders_api_key" styles={mono} value={str(spec.api_key_ref)}
              description="Lowercase, as under secrets: in the MCP server's config." onChange={(e) => set("api_key_ref", e.currentTarget.value)} error={errorOf("api_key_ref")} />
            <TextInput {...besideOthers} id={fieldDomId("api_key_header")} label="Header" placeholder="X-Api-Key" styles={mono} value={str(spec.api_key_header)}
              description="The header the key is sent in." onChange={(e) => set("api_key_header", e.currentTarget.value)} />
          </SimpleGrid>
        </>
      )}
      {auth !== "api_key" && str(spec.api_key_ref) && errorOf("api_key_ref") && <Text size="xs" c="red">{errorOf("api_key_ref")}</Text>}
    </Stack>
  );
}

const TIMEOUTS = [
  { key: "timeout_seconds", label: "Request timeout", help: "For one REST call.", placeholder: "30" },
  { key: "stream_idle_timeout_seconds", label: "Stream idle timeout", help: "Longest silence in an SSE stream.", placeholder: "120" },
  { key: "stream_total_timeout_seconds", label: "Stream total timeout", help: "Longest SSE stream overall.", placeholder: "300" },
];

export function BackendAdvanced({ spec, set, errorOf, setJsonError, canEdit }: FormProps) {
  return (
    <Stack gap="md">
      <JsonField field="headers" label="Fixed headers" value={spec.headers} onChange={(v) => set("headers", v)} onJsonError={setJsonError} emptyValue={{}}
        description="Sent with every request; text values. Never credentials: choose a sign-in mode instead." placeholder={'{"Accept": "application/json"}'}
        error={errorOf("headers")} readOnly={!canEdit} minRows={2} />
      <SimpleGrid cols={{ base: 1, sm: 3 }} spacing="md">
        {TIMEOUTS.map((t) => (
          <NumberInput {...besideOthers} key={t.key} id={fieldDomId(t.key)} label={t.label} description={t.help} suffix=" s" min={1} placeholder={t.placeholder}
            value={typeof spec[t.key] === "number" ? (spec[t.key] as number) : ""} onChange={(v) => set(t.key, typeof v === "number" ? v : undefined)} error={errorOf(t.key)} />
        ))}
      </SimpleGrid>
      <JsonField field="endpoints" label="Endpoints (Python tools only)" value={spec.endpoints} onChange={(v) => set("endpoints", v)} onJsonError={setJsonError} emptyValue={{}}
        description="Name → path, for the MCP server's own (code) tools. Catalog tools give their path directly and ignore this."
        placeholder={'{"order": "/orders/{order_id}"}'} error={errorOf("endpoints")} readOnly={!canEdit} minRows={2} />
    </Stack>
  );
}
