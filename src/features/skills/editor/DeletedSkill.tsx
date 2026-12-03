import { Badge, Box, Button, Group, Text } from "@mantine/core";
import { IconArrowLeft } from "@tabler/icons-react";
import { emptySkillsRoute } from "@/features/skills/skillsRoute";
import type { SkillPageProps } from "@/features/skills/skillsUi";
import { errorText, ReadOnlyNote } from "@/ui/entryUi";
import { useSkillActions } from "@/features/skills/useSkills";
import { toast } from "@/ui/toast";
import { SkillHistory } from "./SkillHistory";
import classes from "@/features/skills/skills.module.css";

/** A skill that is gone: its revisions outlive it, and restoring one brings it back as a draft. */
export function DeletedSkill({ route, go, canEdit, readOnlyReason }: SkillPageProps) {
  const actions = useSkillActions();
  const name = route.name!;
  const restore = async (version: number) => {
    try {
      await actions.restore({ name, version });
      toast.success("Restored", `${name} is back as a draft with revision ${version}. Publish it to offer it again.`);
      go({ ...emptySkillsRoute(), name });
    } catch (error) {
      toast.error("Not restored", errorText(error));
    }
  };
  return (
    <Box className={classes.page}>
      <Box className={classes.pageHeader} pb="sm">
        <Group gap="sm" wrap="nowrap">
          <Button variant="subtle" color="gray" size="compact-sm" px={4} onClick={() => go(emptySkillsRoute())} aria-label="Back to all skills"><IconArrowLeft size={18} /></Button>
          <Text fw={700} fz="lg" ff="monospace">{name}</Text>
          <Badge size="sm" color="gray" variant="outline" radius="sm">Deleted</Badge>
        </Group>
        <Text size="sm" c="dimmed" mt={4}>There is no skill {name}. Its published revisions are kept: restore one to bring it back as a draft.</Text>
        {!canEdit && <Box mt={6}><ReadOnlyNote reason={readOnlyReason} /></Box>}
      </Box>
      <SkillHistory name={name} draft={null} publishedRevision={null} revision={route.revision} canEdit={canEdit} readOnlyReason={readOnlyReason}
        onSelect={(version) => go({ ...route, tab: "history", revision: version }, "replace")} onRestore={(version) => void restore(version)} />
    </Box>
  );
}
