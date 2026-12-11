import { Badge, Button, Group, Stack, Text, Textarea } from "@mantine/core";
import { useState } from "react";
import type { InterruptResponse, PendingInterrupt } from "@/lib/agent-server/agentTypes";
import { decisionPayload, isToolApproval } from "./decisions";
import { JsonFallback } from "./JsonFallback";

function describe(interrupt: PendingInterrupt): string {
  const v = interrupt.value;
  if (typeof v === "string") return v;
  if (isToolApproval(v)) return `The assistant wants to run "${v.name}".`;
  if (v && typeof v === "object" && "message" in v && typeof v.message === "string") return v.message;
  return "The assistant needs your input to continue.";
}

/** Fallback for interrupts without a dedicated renderer. */
export function GenericApproval({
  interrupt,
  answer,
  onAnswer,
  disabled,
}: {
  interrupt: PendingInterrupt;
  answer?: InterruptResponse;
  onAnswer: (response: InterruptResponse) => void;
  disabled: boolean;
}) {
  const [note, setNote] = useState("");
  if (answer) {
    return (
      <Text size="sm" c="dimmed">
        Answer recorded. Waiting for the agent…
      </Text>
    );
  }
  return (
    <Stack gap="sm">
      <Group gap={6}>
        <Badge color="orange" variant="light">
          Input needed
        </Badge>
        <Text size="sm">{describe(interrupt)}</Text>
      </Group>
      <JsonFallback title="Details" value={interrupt.value} />
      <Textarea placeholder="Optional note or answer" value={note} autosize minRows={1} size="xs"
        onChange={(e) => setNote(e.currentTarget.value)} />
      <Group justify="flex-end" gap="xs">
        <Button size="xs" variant="subtle" color="red" disabled={disabled}
          onClick={() => onAnswer(decisionPayload(interrupt.value, { type: "reject", message: note || undefined }))}>
          Reject
        </Button>
        {note && !isToolApproval(interrupt.value) && (
          <Button size="xs" variant="default" disabled={disabled}
            onClick={() => onAnswer(decisionPayload(interrupt.value, { type: "respond", message: note }))}>
            Reply
          </Button>
        )}
        <Button size="xs" disabled={disabled} onClick={() => onAnswer(decisionPayload(interrupt.value, { type: "approve" }))}>
          Approve
        </Button>
      </Group>
    </Stack>
  );
}
