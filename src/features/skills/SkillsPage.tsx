import { Box, Group, Tabs, Text } from "@mantine/core";
import { IconSparkles } from "@tabler/icons-react";
import { SkillEditor } from "@/features/skills/editor/SkillEditor";
import { AgentDefaults } from "./AgentDefaults";
import { SkillsList } from "./SkillsList";
import { emptySkillsRoute, type SkillsRoute } from "./skillsRoute";
import type { Go } from "./skillsUi";
import { useAgentDefaults, useSkillList } from "./useSkills";
import classes from "./skills.module.css";

/** The Skills pages: the list, a skill's editor, or the Agent defaults, as the URL says. */
export function SkillsPage({ route, go, canEdit, readOnlyReason }: { route: SkillsRoute; go: Go; canEdit: boolean; readOnlyReason: string }) {
  const skills = useSkillList();
  const agents = useAgentDefaults();
  const count = (n: number | undefined) => (n === undefined ? "" : ` (${n})`);

  let body;
  if (route.view === "agents") body = <Box className={classes.scroll}><AgentDefaults canEdit={canEdit} readOnlyReason={readOnlyReason} /></Box>;
  else if (route.name) body = <SkillEditor route={route} go={go} canEdit={canEdit} readOnlyReason={readOnlyReason} />;
  else body = <Box className={classes.scroll}><SkillsList route={route} go={go} canEdit={canEdit} readOnlyReason={readOnlyReason} /></Box>;

  return (
    <Box className={classes.page}>
      <Group gap="lg" wrap="nowrap" align="flex-end" px="lg" pt={8} style={{ borderBottom: "1px solid var(--mantine-color-default-border)" }}>
        <Group gap={6} pb={8} wrap="nowrap">
          <IconSparkles size={18} />
          <Text fw={700}>Skills Catalogue</Text>
        </Group>
        <Tabs value={route.view} onChange={(v) => v && go({ ...emptySkillsRoute(), view: v as SkillsRoute["view"] })}>
          <Tabs.List style={{ borderBottom: 0 }}>
            <Tabs.Tab value="skills">Skills{count(skills.data?.length)}</Tabs.Tab>
            <Tabs.Tab value="agents">Agent defaults{count(agents.data?.length)}</Tabs.Tab>
          </Tabs.List>
        </Tabs>
      </Group>
      <Box style={{ flex: 1, minHeight: 0, display: "flex", flexDirection: "column" }}>{body}</Box>
    </Box>
  );
}
