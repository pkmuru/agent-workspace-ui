import { ActionIcon, Badge, Box, Button, CopyButton, Group, Modal, Paper, Stack, Text, Title, Tooltip, UnstyledButton } from "@mantine/core";
import { IconCheck, IconChevronDown, IconChevronRight, IconCopy, IconLock } from "@tabler/icons-react";
import { type ReactNode, useState } from "react";
import { useAuth } from "@/auth/AuthContext";
import { fullTime, relativeTime } from "@/lib/format";

/** Where a draft-and-publish entry (a tool, a backend, a skill) stands. */
export type EntryState = "draft" | "published" | "changed";

/** What each state's badge says on hover; a page passes its own wording. */
export type StateHints = Record<EntryState, string>;

const STATE: Record<EntryState, { label: string; color: string }> = {
  draft: { label: "Draft", color: "gray" },
  published: { label: "Published", color: "teal" },
  changed: { label: "Changed", color: "orange" },
};

const DEFAULT_HINTS: StateHints = {
  draft: "Never published.",
  published: "Published: the draft is what is published.",
  changed: "Published, and the draft has changes that are not published yet.",
};

/** The Draft / Published / Changed badge, with a hint on hover. */
export function StateBadge({ state, size = "sm", hints = DEFAULT_HINTS }: { state: EntryState; size?: "xs" | "sm" | "md"; hints?: StateHints }) {
  const s = STATE[state];
  return (
    <Tooltip label={hints[state]} withArrow openDelay={300}>
      <Badge color={s.color} variant={state === "published" ? "light" : "outline"} size={size} radius="sm" style={{ flexShrink: 0 }}>
        {s.label}
      </Badge>
    </Tooltip>
  );
}

/**
 * Who changed something: the display name the API recorded at the time, else "you" for the
 * signed-in user, else the Entra object id, shortened.
 */
export function useWho() {
  const { user } = useAuth();
  return (oid: string | null | undefined, name?: string | null) => {
    if (name?.trim()) return name.trim();
    if (!oid) return "";
    if (user.id && oid === user.id) return "you";
    return oid.length > 12 ? `${oid.slice(0, 8)}…` : oid;
  };
}

/** The tooltip of a change: the exact time, the display name and the Entra object id. */
export function whoWhenDetail(by: string | null, name: string | null | undefined, at: string) {
  return `${fullTime(at)}${by ? ` · ${name?.trim() ? `${name.trim()}, ` : ""}object id ${by}` : ""}`;
}

/** "saved 2h ago by Anna", with the exact time and object id on hover. */
export function WhoWhen({ by, name, at, verb }: { by: string | null; name?: string | null; at: string | null; verb?: string }) {
  const who = useWho();
  if (!at) return null;
  const person = who(by, name);
  return (
    <Tooltip label={whoWhenDetail(by, name, at)} withArrow openDelay={300}>
      <Text span size="xs" c="dimmed" style={{ whiteSpace: "nowrap" }}>
        {verb ? `${verb} ` : ""}
        {relativeTime(at)}
        {person ? ` by ${person}` : ""}
      </Text>
    </Tooltip>
  );
}

/** A small copy-to-clipboard button that says "Copied" for a moment. */
export function CopyIcon({ value, label = "Copy" }: { value: string; label?: string }) {
  return (
    <CopyButton value={value} timeout={1500}>
      {({ copied, copy }) => (
        <Tooltip label={copied ? "Copied" : label} withArrow>
          <ActionIcon variant="subtle" color={copied ? "teal" : "gray"} size="sm" onClick={copy} aria-label={label}>
            {copied ? <IconCheck size={14} /> : <IconCopy size={14} />}
          </ActionIcon>
        </Tooltip>
      )}
    </CopyButton>
  );
}

/** A titled block of the inspector column; collapsible. */
export function Panel({ title, right, children, defaultOpen = true, id }: { title: ReactNode; right?: ReactNode; children: ReactNode; defaultOpen?: boolean; id?: string }) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <Paper withBorder radius="sm" id={id}>
      <Group justify="space-between" wrap="nowrap" px="sm" py={8} gap="xs">
        <UnstyledButton onClick={() => setOpen((o) => !o)} aria-expanded={open} style={{ flex: 1, minWidth: 0 }}>
          <Group gap={6} wrap="nowrap">
            {open ? <IconChevronDown size={14} /> : <IconChevronRight size={14} />}
            <Title order={4} fz="sm" fw={700}>
              {title}
            </Title>
          </Group>
        </UnstyledButton>
        {right}
      </Group>
      {open && (
        <Box px="sm" pb="sm">
          {children}
        </Box>
      )}
    </Paper>
  );
}

/** An error's message, for a toast. */
export const errorText = (error: unknown) => (error instanceof Error ? error.message : String(error));

/** "Read-only: <the API's reason>", with a lock. */
export function ReadOnlyNote({ reason }: { reason: string }) {
  return (
    <Group gap={6} c="dimmed" wrap="nowrap">
      <IconLock size={14} style={{ flexShrink: 0 }} />
      <Text size="xs">Read-only: {reason}</Text>
    </Group>
  );
}

/** "Are you sure?" with Cancel (focused) and one action button. */
export function ConfirmDialog({ opened, title, confirmLabel, danger = false, busy = false, onCancel, onConfirm, children }: {
  opened: boolean;
  title: string;
  confirmLabel: string;
  /** A red action button, for deleting. */
  danger?: boolean;
  /** The action is running: its button spins. */
  busy?: boolean;
  onCancel: () => void;
  onConfirm: () => void;
  children: ReactNode;
}) {
  return (
    <Modal opened={opened} onClose={onCancel} title={title}>
      <Stack gap="sm">
        <Text size="sm">{children}</Text>
        <Group justify="flex-end">
          <Button variant="default" onClick={onCancel} data-autofocus>Cancel</Button>
          <Button color={danger ? "red" : undefined} onClick={onConfirm} loading={busy}>{confirmLabel}</Button>
        </Group>
      </Stack>
    </Modal>
  );
}
