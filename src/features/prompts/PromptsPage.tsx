import { Box, Group, Text } from "@mantine/core";
import { IconMessage2Cog } from "@tabler/icons-react";
import { PromptEditor } from "./PromptEditor";
import { PromptsList } from "./PromptsList";
import type { PromptPageProps } from "./promptsUi";
import classes from "./prompts.module.css";

/** The Agent prompts pages: the list of agents, or one template's editor, as the URL says. */
export function PromptsPage(props: PromptPageProps) {
  return (
    <Box className={classes.page}>
      <Group gap={6} px="lg" py={8} wrap="nowrap" style={{ borderBottom: "1px solid var(--mantine-color-default-border)" }}>
        <IconMessage2Cog size={18} />
        <Text fw={700}>Agent prompts</Text>
      </Group>
      <Box style={{ flex: 1, minHeight: 0, display: "flex", flexDirection: "column" }}>
        {props.route.name ? <PromptEditor {...props} /> : <Box className={classes.scroll}><PromptsList {...props} /></Box>}
      </Box>
    </Box>
  );
}
