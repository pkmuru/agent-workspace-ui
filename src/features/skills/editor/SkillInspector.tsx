import { Badge, Box, Button, CopyButton, Group, Stack, Text, ThemeIcon, UnstyledButton } from "@mantine/core";
import { IconAlertTriangle, IconCircleCheck, IconCircleX } from "@tabler/icons-react";
import { agentDescription } from "@/features/skills/spec/agentDescription";
import { fileOfField, type SkillCheck } from "@/features/skills/spec/skillChecks";
import { catalogueLine, estimateTokens, skillMarkdown } from "@/features/skills/spec/skillMarkdown";
import type { CatalogTool, SkillSpec } from "@/features/skills/skillSchema";
import { CodePreview } from "@/ui/CodePreview";
import { Panel } from "@/ui/entryUi";
import classes from "@/features/skills/skills.module.css";

/** Where a problem is, for people: "SKILL.md › description" or the file's path. */
function placeOf(field: string): string {
  return fileOfField(field) ?? `SKILL.md › ${field}`;
}

/** Every problem, clickable: it opens the file or field it is about. A hint may offer "Link it". */
function ChecksPanel({ items, canEdit, onJump, onLink }: { items: SkillCheck[]; canEdit: boolean; onJump: (field: string) => void; onLink: (tool: string) => void }) {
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
          {items.map((item) => {
            const row = (
              <Group gap={6} wrap="nowrap" align="flex-start">
                <Box mt={2} c={item.level === "error" ? "red.7" : "yellow.7"} style={{ flexShrink: 0 }}>
                  {item.level === "error" ? <IconCircleX size={15} /> : <IconAlertTriangle size={15} />}
                </Box>
                <Box style={{ minWidth: 0 }}>
                  <Text size="sm" style={{ overflowWrap: "anywhere" }}>{item.message}</Text>
                  {item.field && <Text size="xs" c="dimmed" style={{ overflowWrap: "anywhere" }}>{placeOf(item.field)}</Text>}
                </Box>
              </Group>
            );
            return (
              <Group key={item.id} gap={4} wrap="nowrap" align="flex-start">
                {/* A problem the API found with the whole skill has no field and names the place itself: it jumps nowhere. */}
                {item.field ? (
                  <UnstyledButton onClick={() => onJump(item.field)} px={4} py={3} className={classes.problem} style={{ borderRadius: 4, flex: 1 }}
                    aria-label={`Go to ${placeOf(item.field)}: ${item.message}`}>
                    {row}
                  </UnstyledButton>
                ) : <Box px={4} py={3} style={{ flex: 1 }}>{row}</Box>}
                {item.link && canEdit && <Button size="compact-xs" variant="light" mt={3} onClick={() => onLink(item.link!)}>Link it</Button>}
              </Group>
            );
          })}
        </Stack>
      )}
    </Panel>
  );
}

/** What an agent gets: the catalogue line in every conversation, the tools linked, and SKILL.md when it uses the skill. */
function AgentView({ spec, catalogTools }: { spec: SkillSpec; catalogTools: CatalogTool[] | undefined }) {
  const line = catalogueLine(spec);
  const markdown = skillMarkdown(spec);
  const files = Object.keys(spec.files).length;
  return (
    <Panel title="What the agent sees">
      <Stack gap="xs">
        <Text size="xs" c="dimmed">In every conversation, in the list of skills:</Text>
        <Text size="sm" ff="monospace" style={{ overflowWrap: "anywhere" }}>{line}</Text>
        {spec.tools.length > 0 && (
          <>
            <Text size="xs" c="dimmed">The tools it uses, as the agent reads them:</Text>
            <Stack gap={2}>
              {spec.tools.map((tool) => {
                const entry = catalogTools?.find((t) => t.name === tool);
                return (
                  <Text key={tool} size="xs" style={{ overflowWrap: "anywhere" }}>
                    <Text span ff="monospace" size="xs" fw={600}>{tool}</Text>{" "}
                    <Text span c="dimmed" size="xs" style={{ whiteSpace: "pre-wrap" }}>{entry ? agentDescription(entry) : catalogTools ? "not in the tool catalog" : ""}</Text>
                  </Text>
                );
              })}
            </Stack>
          </>
        )}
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
export function SkillInspector({ spec, items, catalogTools, canEdit, onJump, onLink }: {
  spec: SkillSpec;
  items: SkillCheck[];
  /** The tool catalog's tools; undefined until loaded. */
  catalogTools: CatalogTool[] | undefined;
  canEdit: boolean;
  onJump: (field: string) => void;
  /** Links a tool the instructions mention ("Link it"). */
  onLink: (tool: string) => void;
}) {
  return (
    <Stack gap="sm">
      <ChecksPanel items={items} canEdit={canEdit} onJump={onJump} onLink={onLink} />
      <AgentView spec={spec} catalogTools={catalogTools} />
    </Stack>
  );
}
