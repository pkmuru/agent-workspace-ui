import { ActionIcon, Badge, Box, Code, CopyButton, Drawer, Group, ScrollArea, SegmentedControl, Stack, Switch, Text, Tooltip, UnstyledButton } from "@mantine/core";
import { IconCheck, IconCopy, IconTrash } from "@tabler/icons-react";
import { useMemo, useState } from "react";
import { type EventLog, type LoggedEvent, type WireEvent, useEventLog } from "@/agent/eventLog";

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
  messages: "blue",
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

function EventRow({ entry, start }: { entry: LoggedEvent; start: number }) {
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
      {open && (
        <Code block fz={11} my={4} style={{ whiteSpace: "pre-wrap", wordBreak: "break-all" }}>
          {JSON.stringify(entry.event, null, 2)}
        </Code>
      )}
    </Box>
  );
}

/** Raw Agent Server traffic (run stream events and requests), for debugging against the core team's server. */
export function EventInspector({ log, opened, onClose }: { log: EventLog; opened: boolean; onClose: () => void }) {
  const entries = useEventLog(log);
  const [filter, setFilter] = useState<Filter>("all");
  const [hideDeltas, setHideDeltas] = useState(true);

  const visible = useMemo(
    () =>
      entries.filter((e) => {
        if (hideDeltas && isDelta(e.event.event)) return false;
        return filter === "all" || category(e.event.event) === filter;
      }),
    [entries, filter, hideDeltas],
  );
  const start = entries[0]?.at ?? 0;

  return (
    <Drawer opened={opened} onClose={onClose} position="right" size="lg" title="Agent Server events" padding="md"
      scrollAreaComponent={ScrollArea.Autosize}>
      <Stack gap="sm">
        <Group justify="space-between">
          <SegmentedControl size="xs" value={filter} onChange={(v) => setFilter(v as Filter)}
            data={["all", "lifecycle", "messages", "state", "custom", "http"]} />
          <Group gap={4}>
            <CopyButton value={JSON.stringify(entries.map((e) => e.event), null, 2)}>
              {({ copied, copy }) => (
                <Tooltip label={copied ? "Copied" : "Copy all events as JSON"}>
                  <ActionIcon variant="subtle" onClick={copy} aria-label="Copy events">
                    {copied ? <IconCheck size={16} /> : <IconCopy size={16} />}
                  </ActionIcon>
                </Tooltip>
              )}
            </CopyButton>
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
        </Text>
        <Stack gap={0}>
          {visible.map((entry) => (
            <EventRow key={entry.seq} entry={entry} start={start} />
          ))}
        </Stack>
      </Stack>
    </Drawer>
  );
}
