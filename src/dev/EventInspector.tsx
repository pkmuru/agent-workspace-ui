import { ActionIcon, Badge, Box, Drawer, Group, ScrollArea, SegmentedControl, Stack, Switch, Text, Tooltip, UnstyledButton } from "@mantine/core";
import { useClipboard } from "@mantine/hooks";
import { IconCheck, IconCopy, IconTrash } from "@tabler/icons-react";
import { memo, useMemo, useState } from "react";
import { type EventLog, type LoggedEvent, type WireEvent, useEventLog } from "@/agent/eventLog";
import { CodePreview } from "@/tools/components/CodePreview";

type Filter = "all" | "lifecycle" | "messages" | "state" | "custom" | "http";

/** Stream modes of the Agent Server API, grouped for filtering. */
function category(event: string): Exclude<Filter, "all"> {
  if (event === "request") return "http";
  if (event.startsWith("messages") || event === "events") return "messages";
  if (["values", "updates", "checkpoints", "tasks", "debug", "tools"].some((m) => event === m || event.startsWith(`${m}|`))) {
    return "state";
  }
  if (event.startsWith("custom")) return "custom";
  return "lifecycle"; // metadata, error, end, ...
}

const COLORS: Record<Exclude<Filter, "all">, string> = {
  lifecycle: "gray",
  messages: "grape",
  state: "teal",
  custom: "orange",
  http: "violet",
};

const isDelta = (event: string) => event.startsWith("messages");

function summary({ event, data }: WireEvent): string {
  const d = data as Record<string, unknown> | unknown[] | null;
  if (event === "request" && d && !Array.isArray(d)) return `${d.method} ${d.path}`;
  if (event === "metadata" && d && !Array.isArray(d)) return `run ${String(d.run_id ?? "")}`;
  if (event === "error" && d && !Array.isArray(d)) return String(d.message ?? d.error ?? "");
  if (event.startsWith("messages") && Array.isArray(d)) {
    const [chunk] = d as [{ content?: unknown; tool_call_chunks?: { name?: string; args?: string }[] }];
    const tool = chunk?.tool_call_chunks?.[0];
    if (tool) return tool.name ? `tool call: ${tool.name}` : JSON.stringify(tool.args ?? "");
    return JSON.stringify(typeof chunk?.content === "string" ? chunk.content : (chunk?.content ?? ""));
  }
  if (event === "values" && d && !Array.isArray(d)) {
    const messages = Array.isArray(d.messages) ? d.messages.length : 0;
    return `${messages} messages${Array.isArray(d.__interrupt__) ? " · interrupted" : ""}`;
  }
  if (event === "updates" && d && !Array.isArray(d)) return Object.keys(d).join(", ");
  return "";
}

/** Rows rendered at most; older ones are still in the log and in "Copy". */
const MAX_ROWS = 500;

const EventRow = memo(function EventRow({ entry, start }: { entry: LoggedEvent; start: number }) {
  const [open, setOpen] = useState(false);
  const cat = category(entry.event.event);
  return (
    <Box>
      <UnstyledButton onClick={() => setOpen((o) => !o)} w="100%" py={3}>
        <Group gap={6} wrap="nowrap">
          <Text size="xs" c="dimmed" ff="monospace" w={56} ta="right">
            +{((entry.at - start) / 1000).toFixed(2)}s
          </Text>
          <Badge size="xs" variant="light" color={COLORS[cat]} radius="sm" style={{ flexShrink: 0 }}>
            {entry.event.event}
          </Badge>
          <Text size="xs" ff="monospace" truncate c="dimmed">
            {summary(entry.event)}
          </Text>
        </Group>
      </UnstyledButton>
      {open && <EventPayload event={entry.event} />}
    </Box>
  );
});

function EventPayload({ event }: { event: WireEvent }) {
  const text = useMemo(() => JSON.stringify(event, null, 2), [event]);
  return (
    <Box my={4}>
      <CodePreview text={text} maxLines={60} maxChars={20000} mah={480} />
    </Box>
  );
}

/** The list itself; mounted only while the drawer is open, so a closed inspector costs nothing. */
function EventList({ log }: { log: EventLog }) {
  const entries = useEventLog(log);
  const [filter, setFilter] = useState<Filter>("all");
  const [hideDeltas, setHideDeltas] = useState(true);
  const clipboard = useClipboard({ timeout: 1500 });

  const visible = useMemo(
    () =>
      entries.filter((e) => {
        if (hideDeltas && isDelta(e.event.event)) return false;
        return filter === "all" || category(e.event.event) === filter;
      }),
    [entries, filter, hideDeltas],
  );
  const shown = visible.length > MAX_ROWS ? visible.slice(-MAX_ROWS) : visible;
  const start = entries[0]?.at ?? 0;

  return (
    <Stack gap="sm">
      <Group justify="space-between">
        <SegmentedControl size="xs" value={filter} onChange={(v) => setFilter(v as Filter)}
          data={["all", "lifecycle", "messages", "state", "custom", "http"]} />
        <Group gap={4}>
          <Tooltip label={clipboard.copied ? "Copied" : "Copy all events as JSON"}>
            <ActionIcon variant="subtle" aria-label="Copy events"
              // Serialised on click only: the log can hold megabytes.
              onClick={() => clipboard.copy(JSON.stringify(log.getSnapshot().map((e) => e.event), null, 2))}>
              {clipboard.copied ? <IconCheck size={16} /> : <IconCopy size={16} />}
            </ActionIcon>
          </Tooltip>
          <Tooltip label="Clear">
            <ActionIcon variant="subtle" color="gray" onClick={() => log.clear()} aria-label="Clear events">
              <IconTrash size={16} />
            </ActionIcon>
          </Tooltip>
        </Group>
      </Group>
      <Switch size="xs" label="Hide token stream (messages)" checked={hideDeltas} onChange={(e) => setHideDeltas(e.currentTarget.checked)} />
      <Text size="xs" c="dimmed">
        {visible.length} of {entries.length} events
        {shown.length < visible.length && ` · showing the latest ${shown.length}`}
      </Text>
      <Stack gap={0}>
        {shown.map((entry) => (
          <EventRow key={entry.seq} entry={entry} start={start} />
        ))}
      </Stack>
    </Stack>
  );
}

/** Raw Agent Server traffic (run stream events and requests), for debugging against the core team's server. */
export function EventInspector({ log, opened, onClose }: { log: EventLog; opened: boolean; onClose: () => void }) {
  return (
    <Drawer opened={opened} onClose={onClose} position="right" size="lg" title="Agent Server events" padding="md"
      scrollAreaComponent={ScrollArea.Autosize}>
      {opened && <EventList log={log} />}
    </Drawer>
  );
}
