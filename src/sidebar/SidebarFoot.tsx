import { ActionIcon, Avatar, Group, Menu, Text, Tooltip, UnstyledButton, useComputedColorScheme, useMantineColorScheme } from "@mantine/core";
import { IconActivity, IconLogout, IconMoon, IconSelector, IconSun } from "@tabler/icons-react";
import { initials } from "@/lib/format";

interface SidebarFootProps {
  user: { name: string; username?: string };
  onSignOut: () => void;
  /** Opens the Agent Server event inspector; absent when debugTools is off. */
  onOpenInspector?: () => void;
}

/** The signed-in user (with Sign out) and the app-wide switches, at the bottom of the sidebar. */
export function SidebarFoot({ user, onSignOut, onOpenInspector }: SidebarFootProps) {
  const { setColorScheme } = useMantineColorScheme();
  const scheme = useComputedColorScheme("light");
  return (
    <Group gap={4} wrap="nowrap">
      <Menu position="top-start" withArrow>
        <Menu.Target>
          <UnstyledButton aria-label={`Account: ${user.name}`} style={{ flex: 1, minWidth: 0, borderRadius: "var(--mantine-radius-md)" }} p={4}>
            <Group gap="sm" wrap="nowrap">
              <Avatar size={30} radius="xl" color="red">{initials(user.name)}</Avatar>
              <Text size="sm" fw={500} truncate style={{ flex: 1 }}>{user.name}</Text>
              <IconSelector size={14} style={{ opacity: 0.5, flexShrink: 0 }} />
            </Group>
          </UnstyledButton>
        </Menu.Target>
        <Menu.Dropdown>
          <Menu.Label>
            <Text size="sm" fw={600} c="var(--mantine-color-text)">{user.name}</Text>
            {user.username && <Text size="xs">{user.username}</Text>}
          </Menu.Label>
          <Menu.Item leftSection={<IconLogout size={16} />} onClick={onSignOut}>Sign out</Menu.Item>
        </Menu.Dropdown>
      </Menu>
      {onOpenInspector && (
        <Tooltip label="Agent Server event inspector">
          <ActionIcon variant="subtle" color="gray" onClick={onOpenInspector} aria-label="Open event inspector">
            <IconActivity size={18} />
          </ActionIcon>
        </Tooltip>
      )}
      <Tooltip label={scheme === "dark" ? "Light mode" : "Dark mode"}>
        <ActionIcon variant="subtle" color="gray" aria-label="Toggle color scheme" onClick={() => setColorScheme(scheme === "dark" ? "light" : "dark")}>
          {scheme === "dark" ? <IconSun size={18} /> : <IconMoon size={18} />}
        </ActionIcon>
      </Tooltip>
    </Group>
  );
}
