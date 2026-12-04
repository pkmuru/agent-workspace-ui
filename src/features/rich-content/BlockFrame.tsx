import { ActionIcon, Group, Paper, Stack, Text, Tooltip } from "@mantine/core";
import type { Icon } from "@tabler/icons-react";
import type { ReactNode } from "react";
import classes from "./BlockFrame.module.css";

/** The frame every block shares: a border, the title and the block's actions on the right. */
export function BlockFrame({ title, actions, children }: { title?: string; actions?: ReactNode; children: ReactNode }) {
  return (
    <Paper withBorder radius="sm" p="xs" className={classes.frame} data-testid="rich-block">
      <Stack gap="xs">
        {(title || actions) && (
          <Group gap="xs" justify="space-between" wrap="nowrap" style={{ minWidth: 0 }}>
            <Text size="sm" fw={600} truncate>
              {title}
            </Text>
            {actions && (
              <Group gap={2} wrap="nowrap">
                {actions}
              </Group>
            )}
          </Group>
        )}
        {children}
      </Stack>
    </Paper>
  );
}

/** One action of a block's frame: a small icon button with a tooltip. */
export function BlockAction({ label, icon: IconComponent, onClick, active = false }: {
  label: string;
  icon: Icon;
  onClick: () => void;
  active?: boolean;
}) {
  return (
    <Tooltip label={label} withArrow>
      <ActionIcon variant={active ? "light" : "subtle"} color={active ? undefined : "gray"} size="sm" onClick={onClick} aria-label={label}>
        <IconComponent size={14} />
      </ActionIcon>
    </Tooltip>
  );
}
