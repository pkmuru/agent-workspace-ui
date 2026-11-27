import { Box, Center, Group, Stack, Text, ThemeIcon, Title } from "@mantine/core";
import { IconSparkles } from "@tabler/icons-react";

/** Placeholder until skills exist in the API: says plainly that there is nothing here yet. */
export function SkillsPage() {
  return (
    <Box style={{ height: "100%", display: "flex", flexDirection: "column" }}>
      <Group gap={6} px="lg" py={12} wrap="nowrap" style={{ borderBottom: "1px solid var(--mantine-color-default-border)" }}>
        <IconSparkles size={18} />
        <Text fw={700}>Skills</Text>
      </Group>
      <Center style={{ flex: 1 }} p="lg">
        <Stack align="center" gap="sm" maw={420} ta="center">
          <ThemeIcon size={48} radius="xl" variant="light" color="gray">
            <IconSparkles size={24} />
          </ThemeIcon>
          <Title order={2} fz="lg">Skills are not available yet</Title>
          <Text size="sm" c="dimmed">
            Skills will let agents use reusable instructions and files. When they are ready, you will find and manage them here.
          </Text>
        </Stack>
      </Center>
    </Box>
  );
}
