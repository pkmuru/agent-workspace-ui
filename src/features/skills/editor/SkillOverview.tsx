import { Alert, Anchor, Divider, Group, Pill, SegmentedControl, Splitter, Stack, Text, Tooltip } from "@mantine/core";
import { IconArrowLeft } from "@tabler/icons-react";
import { type ReactNode, useState } from "react";
import { sameBundle } from "@/features/skills/spec/skillDiff";
import type { CatalogTool, Classification, SkillEntry, SkillSpec } from "@/features/skills/skillSchema";
import { CodePreview } from "@/ui/CodePreview";
import { Markdown } from "@/ui/Markdown";
import { SplitColumns } from "@/ui/SplitColumns";
import type { FileNav } from "./EditTab";
import { SkillFiles } from "./SkillFiles";
import { AgentView, ClassificationPanel } from "./SkillInspector";
import { SKILL_MD } from "./useSkillEditor";
import classes from "@/features/skills/skills.module.css";

type Version = "draft" | "published";

const NO_FILES: ReadonlySet<string> = new Set();
const sameTools = (a: string[], b: string[]) => a.length === b.length && [...a].sort().join() === [...b].sort().join();
const ignore = () => {};

/** A labelled line of the facts under the description. */
function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <Group gap="sm" wrap="nowrap" align="flex-start">
      <Text size="xs" c="dimmed" fw={700} tt="uppercase" w={96} pt={3} style={{ flexShrink: 0 }}>{label}</Text>
      <Group gap={6} style={{ minWidth: 0 }}>{children}</Group>
    </Group>
  );
}

/** SKILL.md to read: the description, the linked tools, the agents that start with the skill, and the instructions rendered. */
function SkillMdView({ spec, catalogTools, agentIds }: { spec: SkillSpec; catalogTools: CatalogTool[] | undefined; agentIds: string[] }) {
  return (
    <Stack gap="md">
      {spec.description.trim()
        ? <Text fz="md" style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>{spec.description}</Text>
        : <Text c="dimmed">No description yet.</Text>}
      <Stack gap={6}>
        <Fact label="Tools">
          {spec.tools.length === 0 && <Text size="sm" c="dimmed">No tools linked.</Text>}
          {spec.tools.map((tool) => {
            const entry = catalogTools?.find((t) => t.name === tool);
            const hint = entry ? entry.agentDescription : catalogTools ? "Not in the tool catalog." : "";
            return (
              <Tooltip key={tool} label={hint} disabled={!hint} multiline maw={360} withArrow openDelay={300} style={{ whiteSpace: "pre-wrap" }}>
                <Pill ff="monospace">{tool}</Pill>
              </Tooltip>
            );
          })}
        </Fact>
        <Fact label="Default for">
          {agentIds.length === 0 && <Text size="sm" c="dimmed">No agent starts with it.</Text>}
          {agentIds.map((id) => <Pill key={id} ff="monospace">{id}</Pill>)}
        </Fact>
      </Stack>
      <Divider label="Instructions" labelPosition="left" />
      {spec.instructions.trim() ? <Markdown text={spec.instructions} /> : <Text size="sm" c="dimmed">No instructions yet.</Text>}
    </Stack>
  );
}

/** A supporting file to read: markdown rendered, anything else as text. */
function FileView({ path, text, onBack }: { path: string; text: string; onBack: () => void }) {
  const markdown = /\.(md|markdown)$/i.test(path);
  return (
    <Stack gap="sm">
      <Anchor component="button" type="button" size="sm" onClick={onBack} style={{ alignSelf: "flex-start" }}>
        <Group gap={4} wrap="nowrap"><IconArrowLeft size={14} />{SKILL_MD}</Group>
      </Anchor>
      <Text ff="monospace" fw={700} style={{ overflowWrap: "anywhere" }}>{path}</Text>
      {!text.trim() ? <Text size="sm" c="dimmed">This file is empty.</Text>
        : markdown ? <Markdown text={text} />
        : <CodePreview text={text} maxLines={80} maxChars={20000} />}
    </Stack>
  );
}

/**
 * The Overview: a skill to read, nothing to type in. The draft as it stands (unsaved edits
 * included), or what is published when the two differ and the reader asks for it; beside it the
 * files and what the agent sees.
 */
export function SkillOverview({ entry, spec, dirtyFiles, nav, catalogTools, classification, agentIds, onChanges }: {
  entry: SkillEntry;
  /** The draft, with the edits not saved yet. */
  spec: SkillSpec;
  dirtyFiles: ReadonlySet<string>;
  nav: FileNav;
  /** The tool catalog's tools; undefined until loaded. */
  catalogTools: CatalogTool[] | undefined;
  /** How the draft's tools classify the skill; undefined until the API answered. */
  classification?: Classification;
  /** The agents whose new conversations start with this skill. */
  agentIds: string[];
  /** Opens the Changes tab. */
  onChanges: () => void;
}) {
  const [version, setVersion] = useState<Version>("draft");
  const { published } = entry;
  const differs = !!published && !sameBundle(published, spec);
  const showPublished = differs && version === "published";
  const shown = showPublished && published ? published : spec;
  const revision = entry.publishedRevision ? `v${entry.publishedRevision}` : "the published revision";
  const file = nav.openFile !== SKILL_MD && nav.openFile in shown.files ? nav.openFile : SKILL_MD;

  return (
    <SplitColumns storageKey="skills.overview" stackBelow="wide" className={classes.overview}>
      {/* The CSS minimum holds where a kept width is too much for a narrower window. */}
      <Splitter.Pane defaultSize={100} min={40} miw="40%" className={classes.main}>
        <Stack gap="md" maw={820}>
          {differs && (
            <Alert color="orange" variant="light" py="xs">
              <Group justify="space-between" gap="sm">
                <Text size="sm">
                  {showPublished
                    ? `This is ${revision}, what new conversations get. The draft has changes that are not published.`
                    : `This draft is not published: new conversations still get ${revision}.`}
                  {" "}
                  <Anchor component="button" type="button" size="sm" onClick={onChanges}>See the changes</Anchor>
                </Text>
                <SegmentedControl size="xs" value={showPublished ? "published" : "draft"} onChange={(v) => setVersion(v as Version)} aria-label="Version shown"
                  data={[{ label: "Draft", value: "draft" }, { label: entry.publishedRevision ? `Published v${entry.publishedRevision}` : "Published", value: "published" }]} />
              </Group>
            </Alert>
          )}
          {file === SKILL_MD
            ? <SkillMdView spec={shown} catalogTools={catalogTools} agentIds={agentIds} />
            : <FileView path={file} text={shown.files[file]} onBack={() => nav.openPath(SKILL_MD)} />}
        </Stack>
      </Splitter.Pane>
      <Splitter.Pane defaultSize="340px" min="280px" max="720px" className={classes.inspector}>
        <Stack gap="sm">
          {Object.keys(shown.files).length > 0 && (
            <SkillFiles files={shown.files} active={file} dirtyFiles={showPublished ? NO_FILES : dirtyFiles} canEdit={false}
              onOpen={nav.openPath} onAdd={ignore} onRename={ignore} onDelete={ignore} />
          )}
          <AgentView spec={shown} catalogTools={catalogTools} />
          {/* The classification is the draft's: it is left out while the published version shows other tools. */}
          {sameTools(shown.tools, spec.tools) && <ClassificationPanel tools={spec.tools} classification={classification} />}
        </Stack>
      </Splitter.Pane>
    </SplitColumns>
  );
}
