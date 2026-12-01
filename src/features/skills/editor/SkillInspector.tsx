import { Badge, Box, Button, CopyButton, Group, Stack, Text, ThemeIcon, UnstyledButton } from "@mantine/core";
import { IconAlertTriangle, IconCircleCheck, IconCircleX } from "@tabler/icons-react";
import { fileOfField, type SkillCheck } from "@/features/skills/spec/skillChecks";
import { catalogueLine, estimateTokens, skillMarkdown } from "@/features/skills/spec/skillMarkdown";
import type { SkillSpec } from "@/features/skills/skillSchema";
import { CodePreview } from "@/ui/CodePreview";
import { Panel } from "@/ui/entryUi";
import classes from "@/features/skills/skills.module.css";

/** Where a problem is, for people: "SKILL.md › description" or the file's path. */
function placeOf(field: string): string {
  const file = fileOfField(field);
  if (file) return file;
  return field ? `SKILL.md › ${field}` : "SKILL.md";
}

/** Every problem, clickable: it opens the file or field it is about. */
function ChecksPanel({ items, onJump }: { items: SkillCheck[]; onJump: (field: string) => void }) {
  const errors = items.filter((i) => i.level === "error").length;
  const hints = items.length - errors;
  const summary = items.length === 0
    ? <Badge color="teal" variant="light" size="sm">No problems</Badge>
    : (
      <Group gap={4}>
        {errors > 0 && <Badge color="red" variant="light" size="sm">{errors} blocking</Badge>}
        {hints > 0 && <Badge color="yellow" variant="light" size="sm">{hints} {hints === 1 ? "hint" : "hints"}</Badge>}
      </Group>
    );
  return (
    <Panel title="Checks" right={summary}>
      {items.length === 0 ? (
        <Group gap={6} wrap="nowrap">
          <ThemeIcon size="sm" color="teal" variant="transparent"><IconCircleCheck size={16} /></ThemeIcon>
          <Text size="sm" c="dimmed">Ready to publish. Publishing runs the server's checks too.</Text>
        </Group>
      ) : (
        <Stack gap={2}>
          {items.map((item) => (
            <UnstyledButton key={item.id} onClick={() => onJump(item.field)} px={4} py={3} className={classes.problem} style={{ borderRadius: 4 }}
              aria-label={`Go to ${placeOf(item.field)}: ${item.message}`}>
              <Group gap={6} wrap="nowrap" align="flex-start">
                <Box mt={2} c={item.level === "error" ? "red.7" : "yellow.7"} style={{ flexShrink: 0 }}>
                  {item.level === "error" ? <IconCircleX size={15} /> : <IconAlertTriangle size={15} />}
                </Box>
                <Box style={{ minWidth: 0 }}>
                  <Text size="sm" style={{ overflowWrap: "anywhere" }}>{item.message}</Text>
                  <Text size="xs" c="dimmed" style={{ overflowWrap: "anywhere" }}>
                    {placeOf(item.field)}
                  </Text>
                </Box>
              </Group>
            </UnstyledButton>
          ))}
        </Stack>
      )}
    </Panel>
  );
}

/** What an agent gets: the catalogue line in every conversation, and SKILL.md when it uses the skill. */
function AgentView({ spec }: { spec: SkillSpec }) {
  const line = catalogueLine(spec);
  const markdown = skillMarkdown(spec);
  const files = Object.keys(spec.files).length;
  return (
    <Panel title="What the agent sees">
      <Stack gap="xs">
        <Text size="xs" c="dimmed">In every conversation, in the list of skills:</Text>
        <Text size="sm" ff="monospace" style={{ overflowWrap: "anywhere" }}>{line}</Text>
        <Text size="xs" c="dimmed">When it uses the skill, SKILL.md{files ? `, and the ${files === 1 ? "file" : `${files} files`} when it reads them` : ""}:</Text>
        <CodePreview text={markdown} maxLines={16} />
        <Group justify="space-between" wrap="nowrap">
          <Text size="xs" c="dimmed">≈ {estimateTokens(markdown).toLocaleString()} tokens loaded (estimate)</Text>
          <CopyButton value={markdown} timeout={1500}>
            {({ copied, copy }) => <Button size="compact-xs" variant="light" color={copied ? "teal" : undefined} onClick={copy}>{copied ? "Copied" : "Copy SKILL.md"}</Button>}
          </CopyButton>
        </Group>
      </Stack>
    </Panel>
  );
}

/** The editor's right column: Checks (the local checks and what the server refused), then what the agent sees. */
export function SkillInspector({ spec, items, onJump }: { spec: SkillSpec; items: SkillCheck[]; onJump: (field: string) => void }) {
  return (
    <Stack gap="sm">
      <ChecksPanel items={items} onJump={onJump} />
      <AgentView spec={spec} />
    </Stack>
  );
}
