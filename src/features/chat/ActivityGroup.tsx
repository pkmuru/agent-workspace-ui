import { Group, Loader, Text, UnstyledButton } from "@mantine/core";
import { useDisclosure } from "@mantine/hooks";
import { IconBan, IconBulb, IconChevronRight, IconCircleCheck, IconCircleX, IconHandStop, IconPlayerStop } from "@tabler/icons-react";
import { type ReactNode, memo, useId } from "react";
import { toolPresentation } from "@/features/tool-ui/presentation";
import type { ActivityStep, PendingInterrupt, ToolCallView } from "@/lib/agent-server/agentTypes";
import { Markdown } from "@/ui/Markdown";
import { ToolCallDetails } from "./ToolCallDetails";
import classes from "./ActivityGroup.module.css";

/** "30s", "2m 05s". */
export function formatDuration(seconds: number): string {
  const total = Math.max(1, Math.round(seconds));
  if (total < 60) return `${total}s`;
  return `${Math.floor(total / 60)}m ${String(total % 60).padStart(2, "0")}s`;
}

const isWaiting = (call: ToolCallView) => call.status === "awaiting_input" || call.status === "awaiting_approval";

function StepStatus({ call }: { call: ToolCallView }) {
  let icon: ReactNode;
  let label: string;
  let color = "dimmed";
  switch (call.status) {
    case "running":
      icon = <Loader size={12} color="gray" />;
      label = "Working";
      break;
    case "awaiting_input":
    case "awaiting_approval":
      icon = <IconHandStop size={14} />;
      label = "Needs you";
      color = "orange";
      break;
    case "complete":
      icon = <IconCircleCheck size={14} />;
      label = "Completed";
      break;
    case "error":
      icon = call.declined ? <IconBan size={14} /> : <IconCircleX size={14} />;
      label = call.declined ? "Declined" : "Failed";
      if (!call.declined) color = "red";
      break;
    case "incomplete":
      icon = <IconPlayerStop size={14} />;
      label = "Stopped";
      break;
  }
  return (
    <Group gap={4} wrap="nowrap" className={classes.status} c={color} fz="xs">
      {icon}
      <span>{label}</span>
    </Group>
  );
}

function Chevron({ open, size = 16 }: { open: boolean; size?: number }) {
  return <IconChevronRight size={size} className={classes.chevron} data-open={open || undefined} aria-hidden />;
}

const ToolStep = memo(function ToolStep({ call, interrupt }: { call: ToolCallView; interrupt?: PendingInterrupt }) {
  const [open, { toggle }] = useDisclosure(false);
  const detailsId = useId();
  const { icon: Icon, stepTitle } = toolPresentation(call);
  return (
    <li className={classes.step} data-testid={`step-${call.name}`}>
      <UnstyledButton className={classes.stepButton} onClick={toggle} aria-expanded={open} aria-controls={detailsId}>
        <Icon size={16} className={classes.stepIcon} aria-hidden />
        <Text span size="sm" className={classes.stepTitle}>
          {stepTitle}
        </Text>
        <StepStatus call={call} />
        <Chevron open={open} />
      </UnstyledButton>
      {open && (
        <div className={classes.stepBody}>
          <ToolCallDetails id={detailsId} call={call} interrupt={interrupt} />
        </div>
      )}
    </li>
  );
});

const ReasoningStep = memo(function ReasoningStep({ text }: { text: string }) {
  const [open, { toggle }] = useDisclosure(false);
  const bodyId = useId();
  return (
    <li className={classes.step}>
      <UnstyledButton className={classes.stepButton} onClick={toggle} aria-expanded={open} aria-controls={bodyId}>
        <IconBulb size={16} className={classes.stepIcon} aria-hidden />
        <Text span size="sm" className={classes.stepTitle}>
          Reasoning
        </Text>
        <Chevron open={open} />
      </UnstyledButton>
      {open && (
        <div id={bodyId} className={`${classes.stepBody} ${classes.reasoning}`}>
          <Markdown text={text} />
        </div>
      )}
    </li>
  );
});

export interface ActivityGroupProps {
  steps: readonly ActivityStep[];
  /** The agent is working on this turn now. */
  running: boolean;
  /** How long the agent worked on this turn; unknown for conversations loaded from the server. */
  durationSeconds?: number;
  interrupts: readonly PendingInterrupt[];
}

/**
 * One turn's reasoning and tool calls, collapsed into a single line. While the agent
 * works the line is the progress indicator ("Working on your request…"). Expanding it
 * lists the steps; each tool step opens its raw call (arguments, interrupt, result).
 * What the user must see or answer is not in here: see ToolOutput.
 */
export const ActivityGroup = memo(function ActivityGroup({ steps, running, durationSeconds, interrupts }: ActivityGroupProps) {
  const [open, { toggle }] = useDisclosure(false);
  const listId = useId();
  if (!running && steps.length === 0) return null;

  const waiting = !running && steps.some((s) => s.kind === "tool" && isWaiting(s.call));
  const label = running ? "Working on your request…" : waiting ? "Waiting for you" : "Reasoning and tool calls";
  const showDuration = !running && !waiting && durationSeconds !== undefined;

  const header = (
    <>
      {running && <Loader size={14} color="gray" />}
      <span aria-live="polite">
        {label}
        {showDuration && ` · ${formatDuration(durationSeconds)}`}
      </span>
    </>
  );

  return (
    <div className={classes.group} data-testid="activity-group">
      {steps.length === 0 ? (
        <div className={classes.header}>{header}</div>
      ) : (
        <UnstyledButton className={classes.header} onClick={toggle} aria-expanded={open} aria-controls={listId}>
          {header}
          <Chevron open={open} size={14} />
        </UnstyledButton>
      )}
      {open && steps.length > 0 && (
        <ul id={listId} className={classes.steps}>
          {steps.map((step) =>
            step.kind === "reasoning" ? (
              <ReasoningStep key={step.id} text={step.text} />
            ) : (
              <ToolStep key={step.id} call={step.call} interrupt={interrupts.find((i) => i.toolCallId === step.call.id)} />
            ),
          )}
        </ul>
      )}
    </div>
  );
});
