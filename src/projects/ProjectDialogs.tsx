import { Button, Group, Modal, Stack, Text, TextInput } from "@mantine/core";
import { type FormEvent, useState } from "react";
import type { Project } from "@/schemas/project";

const MAX_NAME = 80;

interface ProjectNameModalProps {
  opened: boolean;
  title: string;
  submitLabel: string;
  initialName?: string;
  onClose: () => void;
  /** Rejects with the server's message (e.g. a duplicate name), which the dialog shows. */
  onSubmit: (name: string) => Promise<void>;
}

/** Create or rename a project. */
export function ProjectNameModal({ opened, title, submitLabel, initialName = "", onClose, onSubmit }: ProjectNameModalProps) {
  return (
    <Modal opened={opened} onClose={onClose} title={title} centered>
      {/* Remounted on open, so the field starts from initialName each time. */}
      {opened && <NameForm submitLabel={submitLabel} initialName={initialName} onCancel={onClose} onSubmit={onSubmit} />}
    </Modal>
  );
}

function NameForm({ submitLabel, initialName, onCancel, onSubmit }: {
  submitLabel: string;
  initialName: string;
  onCancel: () => void;
  onSubmit: (name: string) => Promise<void>;
}) {
  const [name, setName] = useState(initialName);
  const [error, setError] = useState<string>();
  const [saving, setSaving] = useState(false);
  const trimmed = name.trim();

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!trimmed) {
      setError("Enter a name.");
      return;
    }
    setSaving(true);
    try {
      await onSubmit(trimmed);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
      setSaving(false);
    }
  };

  return (
    <form onSubmit={(e) => void submit(e)}>
      <Stack gap="md">
        <TextInput
          label="Project name"
          placeholder="e.g. Retail expansion"
          value={name}
          onChange={(e) => {
            setName(e.currentTarget.value);
            setError(undefined);
          }}
          maxLength={MAX_NAME}
          error={error}
          data-autofocus
        />
        <Group justify="flex-end" gap="xs">
          <Button variant="default" onClick={onCancel}>
            Cancel
          </Button>
          <Button type="submit" loading={saving} disabled={!trimmed || trimmed === initialName}>
            {submitLabel}
          </Button>
        </Group>
      </Stack>
    </form>
  );
}

/** Confirms deleting a project; its chats are kept and go back to Recent. */
export function DeleteProjectModal({ project, chatCount, onClose, onConfirm }: {
  project: Project | null;
  chatCount: number;
  onClose: () => void;
  onConfirm: () => void;
}) {
  const chats = chatCount === 1 ? "Its chat moves" : `Its ${chatCount} chats move`;
  return (
    <Modal opened={!!project} onClose={onClose} title="Delete project" centered>
      <Stack gap="md">
        <Text size="sm">
          Delete “{project?.name}”? {chatCount > 0 ? `${chats} back to Recent; no chat is deleted.` : "It has no chats."}
        </Text>
        <Group justify="flex-end" gap="xs">
          <Button variant="default" onClick={onClose}>
            Cancel
          </Button>
          <Button color="red" onClick={onConfirm}>
            Delete project
          </Button>
        </Group>
      </Stack>
    </Modal>
  );
}
