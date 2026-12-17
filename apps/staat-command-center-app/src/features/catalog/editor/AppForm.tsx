import { Anchor, Code, Group, MultiSelect, Radio, Stack, Switch, Text, TextInput, Textarea } from "@mantine/core";
import { appUri, pageOrigin } from "@/features/catalog/spec/appResource";
import { APP_DESCRIPTION_MAX, APP_TITLE_MAX, APP_TOOLS_MAX, type CatalogEntry } from "@/features/catalog/spec/catalogSchema";
import { fieldDomId } from "@/features/catalog/spec/fields";
import type { FormProps } from "./ToolForm";

const mono = { input: { fontFamily: "var(--mantine-font-family-monospace)" } };
const str = (value: unknown) => (typeof value === "string" ? value : "");

/** An app of the App catalog: a page of staat-mcp-apps that tools name to show their result. */
export function AppBasics({ spec, set, errorOf, isNew, canEdit, tools }: FormProps & {
  /** The Tool catalog, for "Tools the page may call". */
  tools?: readonly CatalogEntry[];
}) {
  const name = str(spec.name);
  const url = str(spec.html_url).trim();
  const listed = Array.isArray(spec.tools) ? spec.tools.filter((tool): tool is string => typeof tool === "string") : [];
  // A listed tool the catalog no longer has stays in the list, so the field shows what the spec says.
  const toolOptions = (tools ?? []).map((t) => ({ value: t.name, label: `${t.name}${t.published ? "" : " (not published)"}` }));
  for (const tool of listed) if (!toolOptions.some((o) => o.value === tool)) toolOptions.push({ value: tool, label: `${tool} (not in the Tool catalog)` });
  return (
    <Stack gap="md">
      <TextInput id={fieldDomId("name")} label="Name" description="How tools refer to it. Lowercase letters, digits and _; usually the page's folder in staat-mcp-apps."
        placeholder="hello" styles={mono} value={name} onChange={(e) => set("name", e.currentTarget.value)} error={errorOf("name")} readOnly={!isNew}
        data-autofocus={isNew || undefined} />
      <Group gap="xs" mt={-10}>
        <Text size="xs" c="dimmed">Hosts get it as</Text>
        <Code fz="xs">{appUri(name)}</Code>
        {!isNew && <Text size="xs" c="dimmed">To rename, duplicate it and delete this one once no tool uses it.</Text>}
      </Group>
      <TextInput id={fieldDomId("title")} label="Title" description="The app's name as hosts show it." placeholder="Hello" maxLength={APP_TITLE_MAX}
        value={str(spec.title)} onChange={(e) => set("title", e.currentTarget.value)} error={errorOf("title")} />
      <Textarea id={fieldDomId("description")} label="Description (optional)" description="What the page shows, for the people who choose it for a tool." autosize minRows={2} maxRows={6}
        maxLength={APP_DESCRIPTION_MAX} value={str(spec.description)} onChange={(e) => set("description", e.currentTarget.value)} error={errorOf("description")} />
      <Stack gap={4}>
        <TextInput id={fieldDomId("html_url")} label="Page URL" styles={mono} placeholder="https://mcp-apps.example.com/hello/index.html"
          description="The page's index.html where staat-mcp-apps is deployed. The MCP server fetches it; the page loads its scripts and styles from the same host, which must be in the API's catalog.allowed_hosts."
          value={str(spec.html_url)} onChange={(e) => set("html_url", e.currentTarget.value)} error={errorOf("html_url")} />
        {pageOrigin(url) && (
          <Anchor href={url} target="_blank" rel="noreferrer" size="xs" w="fit-content">Open page (outside a host it shows its sample data)</Anchor>
        )}
      </Stack>
      <Radio.Group id={fieldDomId("display")} label="Shown" error={errorOf("display")}
        description="Where the chat shows the app at first. People can move it either way from there; other hosts place it themselves."
        value={spec.display === "drawer" ? "drawer" : "inline"}
        // Inline is the default: the API leaves it out of the spec, and so does the editor.
        onChange={(value) => set("display", value === "drawer" ? "drawer" : undefined)}>
        <Stack gap={6} mt={6}>
          <Radio value="inline" label="Inline: in the conversation, where the tool was called" />
          <Radio value="drawer" label="Drawer: in the panel beside the conversation, as HTML previews open" />
        </Stack>
      </Radio.Group>
      <MultiSelect id={fieldDomId("tools")} label="Tools the page may call" styles={mono} searchable clearable data={toolOptions} value={listed}
        maxValues={APP_TOOLS_MAX} disabled={!canEdit} error={errorOf("tools")} nothingFoundMessage="No such tool"
        placeholder={listed.length ? undefined : "None: the page shows only what it is opened with"}
        description="The page fetches what it shows with these, through the chat. They run as the user, without the agent's approval, so list only what the page needs. The tools that open the app may always be called."
        // None is the default: the API leaves an empty list out of the spec, and so does the editor.
        onChange={(value) => set("tools", value.length ? value : undefined)} />
      <Switch id={fieldDomId("enabled")} label="Enabled" description="Off: the MCP server does not offer the page, and the tools that name it are served without it."
        checked={spec.enabled !== false} onChange={(e) => set("enabled", e.currentTarget.checked)} />
    </Stack>
  );
}
