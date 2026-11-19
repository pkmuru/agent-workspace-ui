import { ActionIcon, Group, Paper, Text, Textarea, Tooltip } from "@mantine/core";
import { IconArrowUp, IconPlayerStopFilled } from "@tabler/icons-react";
import { useState } from "react";

interface ComposerProps {
  running: boolean;
  blocked: boolean;
  placeholder?: string;
  onSend: (text: string) => void;
  onStop: () => void;
}

export function Composer({ running, blocked, placeholder = "Ask the assistant…", onSend, onStop }: ComposerProps) {
  const [text, setText] = useState("");
  const canSend = text.trim().length > 0 && !running && !blocked;

  const submit = () => {
    if (!canSend) return;
    onSend(text);
    setText("");
  };

  return (
    <Paper withBorder radius="lg" p={6} shadow="xs">
      <Group align="flex-end" gap={6} wrap="nowrap">
        <Textarea
          value={text}
          onChange={(e) => setText(e.currentTarget.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
              e.preventDefault();
              submit();
            }
          }}
          placeholder={blocked ? "Answer the request above to continue" : placeholder}
          disabled={blocked}
          autosize
          minRows={1}
          maxRows={8}
          variant="unstyled"
          px="xs"
          style={{ flex: 1 }}
          aria-label="Message"
        />
        {running ? (
          <Tooltip label="Stop">
            <ActionIcon size="lg" radius="xl" variant="filled" color="gray" onClick={onStop} aria-label="Stop">
              <IconPlayerStopFilled size={16} />
            </ActionIcon>
          </Tooltip>
        ) : (
          <ActionIcon size="lg" radius="xl" variant="filled" onClick={submit} disabled={!canSend} aria-label="Send">
            <IconArrowUp size={18} />
          </ActionIcon>
        )}
      </Group>
      {!blocked && (
        <Text size="10px" c="dimmed" px="xs" pt={2}>
          Enter to send · Shift+Enter for a new line
        </Text>
      )}
    </Paper>
  );
}
