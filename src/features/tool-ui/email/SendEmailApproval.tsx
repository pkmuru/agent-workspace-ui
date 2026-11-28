import { Alert, Box, Button, Divider, Group, Pill, Stack, TagsInput, Text, TextInput, Textarea } from "@mantine/core";
import { IconCheck, IconPencil, IconSend, IconX } from "@tabler/icons-react";
import { useState } from "react";
import { allowedDecisions, decisionPayload, proposedArgs } from "@/features/tool-ui/decisions";
import { JsonFallback } from "@/features/tool-ui/JsonFallback";
import type { ApprovalRenderProps } from "@/features/tool-ui/toolUiTypes";
import { SendEmailArgsSchema, type SendEmailArgs } from "./emailSchema";
import classes from "./SendEmailApproval.module.css";

type Mode = "review" | "edit" | "reject";

/** Compose-style preview of the email the agent wants to send, with send / edit / don't send. */
export function SendEmailApproval({ call, interrupt, answer, onAnswer, disabled }: ApprovalRenderProps) {
  const parsed = SendEmailArgsSchema.safeParse(proposedArgs(interrupt.value, call.args));
  const allowed = allowedDecisions(interrupt.value, call.name);
  const [mode, setMode] = useState<Mode>("review");
  const [draft, setDraft] = useState<SendEmailArgs | undefined>(parsed.success ? parsed.data : undefined);
  const [reason, setReason] = useState("");

  if (!parsed.success || !draft) {
    return (
      <Stack gap="xs">
        <Alert color="yellow" variant="light">
          The agent wants to send an email, but its details could not be read.
        </Alert>
        <JsonFallback value={interrupt.value} />
        <Group justify="flex-end">
          <Button size="xs" variant="default" disabled={disabled}
            onClick={() => onAnswer(decisionPayload(interrupt.value, { type: "reject", message: "Details were unreadable." }))}>
            Don't send
          </Button>
        </Group>
      </Stack>
    );
  }

  if (answer) {
    return (
      <Group gap={6}>
        <IconCheck size={16} />
        <Text size="sm" c="dimmed">
          Answer recorded. Waiting for the agent…
        </Text>
      </Group>
    );
  }

  const editing = mode === "edit";
  const send = () =>
    onAnswer(
      editing
        ? decisionPayload(interrupt.value, { type: "edit", edited_action: { name: call.name, args: { ...draft } } })
        : decisionPayload(interrupt.value, { type: "approve" }),
    );

  return (
    <Stack gap="sm">
      <Text size="sm" c="dimmed">
        Review the email before it is sent.
      </Text>

      <Box className={classes.compose}>
        {editing ? (
          <Stack gap="xs" p="sm">
            <TagsInput label="To" value={draft.to} onChange={(to) => setDraft({ ...draft, to })} size="xs" />
            <TagsInput label="Cc" value={draft.cc ?? []} onChange={(cc) => setDraft({ ...draft, cc })} size="xs" />
            <TextInput label="Subject" value={draft.subject} size="xs"
              onChange={(e) => setDraft({ ...draft, subject: e.currentTarget.value })} />
            <Textarea label="Message" value={draft.body} autosize minRows={4} maxRows={14} size="xs"
              onChange={(e) => setDraft({ ...draft, body: e.currentTarget.value })} />
          </Stack>
        ) : (
          <>
            <FieldRow label="To">
              {draft.to.map((addr) => (
                <Pill key={addr}>{addr}</Pill>
              ))}
            </FieldRow>
            {draft.cc && draft.cc.length > 0 && (
              <FieldRow label="Cc">
                {draft.cc.map((addr) => (
                  <Pill key={addr}>{addr}</Pill>
                ))}
              </FieldRow>
            )}
            <FieldRow label="Subject">
              <Text size="sm" fw={600}>
                {draft.subject}
              </Text>
            </FieldRow>
            <Divider />
            <Text size="sm" p="sm" style={{ whiteSpace: "pre-wrap" }}>
              {draft.body}
            </Text>
          </>
        )}
      </Box>

      {mode === "reject" && (
        <Textarea label="Tell the assistant why (optional)" value={reason} autosize minRows={2} size="xs"
          onChange={(e) => setReason(e.currentTarget.value)} data-autofocus />
      )}

      <Group justify="flex-end" gap="xs">
        {mode === "reject" ? (
          <>
            <Button size="xs" variant="default" onClick={() => setMode("review")} disabled={disabled}>
              Back
            </Button>
            <Button size="xs" color="red" leftSection={<IconX size={14} />} disabled={disabled}
              onClick={() => onAnswer(decisionPayload(interrupt.value, { type: "reject", message: reason || undefined }))}>
              Don't send
            </Button>
          </>
        ) : (
          <>
            {allowed.has("reject") && (
              <Button size="xs" variant="subtle" color="red" onClick={() => setMode("reject")} disabled={disabled}>
                Don't send
              </Button>
            )}
            {allowed.has("edit") &&
              (editing ? (
                <Button size="xs" variant="default" disabled={disabled}
                  onClick={() => { setDraft(parsed.data); setMode("review"); }}>
                  Discard edits
                </Button>
              ) : (
                <Button size="xs" variant="default" leftSection={<IconPencil size={14} />} onClick={() => setMode("edit")} disabled={disabled}>
                  Edit
                </Button>
              ))}
            {allowed.has(editing ? "edit" : "approve") && (
              <Button size="xs" leftSection={<IconSend size={14} />} onClick={send}
                disabled={disabled || draft.to.length === 0}>
                {editing ? "Send edited email" : "Send"}
              </Button>
            )}
          </>
        )}
      </Group>
    </Stack>
  );
}

function FieldRow({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <Group gap="xs" px="sm" py={6} wrap="nowrap" className={classes.field}>
      <Text size="xs" c="dimmed" w={52}>
        {label}
      </Text>
      <Group gap={4}>{children}</Group>
    </Group>
  );
}
