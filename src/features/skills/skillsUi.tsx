import { Button, Group, Modal, Stack, Text } from "@mantine/core";
import { IconLock } from "@tabler/icons-react";
import type { ReactNode } from "react";
import type { StateHints } from "@/ui/entryUi";
import type { SkillsRoute } from "./skillsRoute";

/** Moves to a Skills page; "replace" for filters and a skill just created. */
export type Go = (route: SkillsRoute, mode?: "push" | "replace") => void;

/** What every Skills page gets from App: where it is, how to move, and the edit rights. */
export interface SkillPageProps {
  route: SkillsRoute;
  go: Go;
  canEdit: boolean;
  /** Why the user may not edit (the API's words), shown with a lock. */
  readOnlyReason: string;
}

/** An error's message, for a toast. */
export const errorText = (error: unknown) => (error instanceof Error ? error.message : String(error));

/** What each state means for a skill. */
export const SKILL_STATE_HINTS: StateHints = {
  draft: "Never published: no agent can load it.",
  published: "New conversations get exactly this draft.",
  changed: "Published, and the draft has changes that are not published yet.",
};

const isMac = typeof navigator !== "undefined" && /Mac|iPhone|iPad/.test(navigator.platform);
/** The modifier key's name for shortcuts: ⌘ on a Mac, else Ctrl. */
export const MOD_KEY = isMac ? "⌘" : "Ctrl";

/** "Read-only: <the API's reason>", with a lock, as in the tool catalog editor. */
export function ReadOnlyNote({ reason }: { reason: string }) {
  return (
    <Group gap={6} c="dimmed" wrap="nowrap">
      <IconLock size={14} style={{ flexShrink: 0 }} />
      <Text size="xs">Read-only: {reason}</Text>
    </Group>
  );
}

/** "Are you sure?" with Cancel (focused) and one action button. */
export function ConfirmDialog({ opened, title, confirmLabel, danger = false, onCancel, onConfirm, children }: {
  opened: boolean;
  title: string;
  confirmLabel: string;
  /** A red action button, for deleting. */
  danger?: boolean;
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
          <Button color={danger ? "red" : undefined} onClick={onConfirm}>{confirmLabel}</Button>
        </Group>
      </Stack>
    </Modal>
  );
}
