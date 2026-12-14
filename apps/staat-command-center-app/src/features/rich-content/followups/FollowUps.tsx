import { Button, Group } from "@mantine/core";
import { createContext, useContext, useMemo } from "react";
import { followUpLines } from "./followUpLines";

/** What a follow-up button does, given by the chat for the answer it belongs to. */
export interface FollowUpActions {
  /** Sends the text as the user's next message. */
  send: (text: string) => void;
  /** Not now: the agent is working, or waits for an answer. */
  disabled: boolean;
}

/**
 * The chat gives the actions to its last turn and `null` to the turns before it: only
 * the newest answer offers follow-ups. Without a chat (a skill's preview) the buttons
 * show but do nothing.
 */
export const FollowUpContext = createContext<FollowUpActions | null | undefined>(undefined);

// Created once. A follow-up is a sentence: let it wrap instead of cutting it.
const BUTTON_STYLES = {
  root: { height: "auto", paddingBlock: 4 },
  label: { whiteSpace: "normal", textAlign: "left" },
} as const;

/** A ```followups fence in an answer: what the user might ask next, as buttons that send it. */
export function FollowUpsFence({ body }: { body: string }) {
  const actions = useContext(FollowUpContext);
  const lines = useMemo(() => followUpLines(body), [body]);
  if (actions === null || lines.length === 0) return null;
  return (
    <Group gap="xs" mt="xs" role="group" aria-label="Suggested follow-ups" data-testid="follow-ups">
      {lines.map((line) => (
        <Button key={line} size="compact-sm" variant="default" radius="xl" fw={400} styles={BUTTON_STYLES}
          disabled={!actions || actions.disabled} onClick={() => actions?.send(line)}>
          {line}
        </Button>
      ))}
    </Group>
  );
}
