import { ActionIcon, Group, Kbd, Textarea, Tooltip } from "@mantine/core";
import { IconArrowUp, IconPlayerStopFilled } from "@tabler/icons-react";
import { memo, useRef, useState } from "react";
import classes from "./Composer.module.css";

interface ComposerProps {
  running: boolean;
  blocked: boolean;
  placeholder?: string;
  onSend: (text: string) => void;
  onStop: () => void;
}

/**
 * Message box: a two-line field that grows with the text, and a toolbar with the
 * keyboard hint and the send / stop button.
 * Memoised so streamed tokens do not re-render it: the autosizing textarea measures
 * itself on every render, which forces a layout of the page.
 */
export const Composer = memo(function Composer({ running, blocked, placeholder = "Ask the assistant…", onSend, onStop }: ComposerProps) {
  const [text, setText] = useState("");
  const input = useRef<HTMLTextAreaElement>(null);
  const canSend = text.trim().length > 0 && !running && !blocked;

  const submit = () => {
    if (!canSend) return;
    onSend(text);
    setText("");
  };

  return (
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
        minRows={2}
        maxRows={12}
        variant="unstyled"
        classNames={{ input: classes.input }}
        aria-label="Message"
      />
      <Group className={classes.toolbar} justify="space-between" wrap="nowrap" gap="sm" data-toolbar="">
        {blocked ? (
          <span data-toolbar="" />
        ) : (
          <span className={classes.hint} data-toolbar="">
            <Kbd size="xs">Enter</Kbd> to send, <Kbd size="xs">Shift</Kbd> + <Kbd size="xs">Enter</Kbd> for a new line
          </span>
        )}
        {running ? (
          <Tooltip label="Stop">
            <ActionIcon size={40} radius="xl" variant="filled" ml="auto" onClick={onStop} aria-label="Stop">
              <IconPlayerStopFilled size={16} />
            </ActionIcon>
          </Tooltip>
        ) : (
          <ActionIcon size={40} radius="xl" variant="filled" ml="auto" onClick={submit} disabled={!canSend} aria-label="Send">
            <IconArrowUp size={20} stroke={2.25} />
          </ActionIcon>
        )}
      </Group>
    </div>
  );
});
