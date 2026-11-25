import { ActionIcon, Group, Text, Textarea, Tooltip } from "@mantine/core";
import { IconArrowUp, IconPlayerStopFilled } from "@tabler/icons-react";
import { memo, useRef, useState } from "react";
import classes from "./Composer.module.css";

/** Shown under the message box. */
export const AI_DISCLAIMER =
  "AI-generated content may be incorrect. Please check for mistakes. Do not enter Strictly Confidential Data.";

interface ComposerProps {
  running: boolean;
  blocked: boolean;
  placeholder?: string;
  onSend: (text: string) => void;
  onStop: () => void;
}

/**
 * Message box: a field that grows with the text, the send / stop button under it on the
 * right, and the AI disclaimer below the box. Enter sends, Shift+Enter adds a line.
 * Memoised so streamed tokens do not re-render it: the autosizing textarea measures
 * itself on every render, which forces a layout of the page.
 */
export const Composer = memo(function Composer({ running, blocked, placeholder = "Send a Message", onSend, onStop }: ComposerProps) {
  const [text, setText] = useState("");
  const input = useRef<HTMLTextAreaElement>(null);
  const canSend = text.trim().length > 0 && !running && !blocked;

  const submit = () => {
    if (!canSend) return;
    onSend(text);
    setText("");
  };

  return (
    <div className={classes.root}>
      <div
        className={classes.composer}
        data-blocked={blocked || undefined}
        // Clicking the padding or the toolbar background puts the cursor in the field.
        onMouseDown={(e) => {
          const target = e.target as HTMLElement;
          if (!blocked && (target === e.currentTarget || target.dataset.toolbar !== undefined)) {
            e.preventDefault();
            input.current?.focus();
          }
        }}
      >
        <Textarea
          ref={input}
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
          maxRows={12}
          variant="unstyled"
          classNames={{ input: classes.input }}
          aria-label="Message"
        />
        <Group className={classes.toolbar} justify="flex-end" wrap="nowrap" data-toolbar="">
          {running ? (
            <Tooltip label="Stop">
              <ActionIcon size={32} radius="xl" variant="filled" onClick={onStop} aria-label="Stop">
                <IconPlayerStopFilled size={14} />
              </ActionIcon>
            </Tooltip>
          ) : (
            <ActionIcon className={classes.send} size={32} radius="sm" variant="filled" onClick={submit} disabled={!canSend}
              aria-label="Send">
              <IconArrowUp size={18} stroke={2} />
            </ActionIcon>
          )}
        </Group>
      </div>
      <Text className={classes.disclaimer} size="xs" c="dimmed" ta="center">
        {AI_DISCLAIMER}
      </Text>
    </div>
  );
});
