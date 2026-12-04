import { Box, Button, Group, Kbd, Pill, SegmentedControl, Stack, Text, Textarea, TextInput } from "@mantine/core";
import { useMediaQuery } from "@mantine/hooks";
import type { CompletionSource } from "@codemirror/autocomplete";
import { IconBooks } from "@tabler/icons-react";
import { type Ref, useEffect, useImperativeHandle, useRef, useState } from "react";
import { LIMITS } from "@/features/skills/spec/skillChecks";
import type { SkillSpec } from "@/features/skills/skillSchema";
import { MOD_KEY } from "@/features/skills/skillsUi";
import { CodeEditor, type CodeEditorHandle } from "@/ui/CodeEditor";
import { RichMarkdown } from "@/features/rich-content/RichMarkdown";
import classes from "@/features/skills/skills.module.css";

/** The DOM id of a SKILL.md field, to jump to it from a check. */
export const fieldDomId = (field: "description" | "tools" | "instructions") => `skill-field-${field}`;

type Mode = "write" | "split" | "preview";

/** What SKILL.md's pane and a file's pane share: the handle the References drawer inserts through, and the "/" suggestions. */
interface ReferenceProps {
  textRef?: Ref<CodeEditorHandle>;
  completions?: CompletionSource;
}

/**
 * Markdown text in CodeMirror, with Write / Split / Preview (Split on wide screens, Write below ~1,100px).
 * The preview draws tables, charts, diagrams and follow-ups as the chat does, so an author sees
 * what an example in the skill will look like to the user.
 */
function MarkdownText({ value, onChange, readOnly, ariaLabel, label, preview = true, textRef, completions }: ReferenceProps & {
  value: string;
  onChange: (value: string) => void;
  readOnly: boolean;
  ariaLabel: string;
  label?: string;
  /** False for files that are not markdown: no Preview. */
  preview?: boolean;
}) {
  const wide = useMediaQuery("(min-width: 1100px)", true);
  const [chosen, setChosen] = useState<Mode | null>(null);
  const mode: Mode = !preview ? "write" : (chosen ?? (wide ? "split" : "write"));
  const codeEditor = useRef<CodeEditorHandle>(null);
  const pending = useRef<string | null>(null);

  // Inserting in Preview mode shows the editor first (Split, or Write when narrow), then inserts.
  useImperativeHandle(textRef, () => ({
    insertText(text: string) {
      if (codeEditor.current) codeEditor.current.insertText(text);
      else {
        pending.current = text;
        setChosen(wide ? "split" : "write");
      }
    },
  }), [wide]);
  useEffect(() => {
    if (pending.current === null || !codeEditor.current) return;
    codeEditor.current.insertText(pending.current);
    pending.current = null;
  });

  const editor = <CodeEditor ref={codeEditor} value={value} onChange={onChange} readOnly={readOnly} ariaLabel={ariaLabel} minHeight={320} completions={completions} />;
  const rendered = <Box className={classes.preview}>{value.trim() ? <RichMarkdown text={value} /> : <Text size="sm" c="dimmed">Nothing to preview.</Text>}</Box>;
  return (
    <Stack gap={6}>
      <Group justify="space-between" wrap="nowrap">
        {label ? <Text size="sm" fw={500}>{label}</Text> : <span />}
        {preview && (
          <SegmentedControl size="xs" value={mode} onChange={(v) => setChosen(v as Mode)} aria-label="View"
            data={[{ label: "Write", value: "write" }, { label: "Split", value: "split" }, { label: "Preview", value: "preview" }]} />
        )}
      </Group>
      {mode === "write" ? editor : mode === "preview" ? rendered : <Box className={classes.split}>{editor}{rendered}</Box>}
    </Stack>
  );
}

/** The linked tools as chips (× unlinks), and the References button that opens the drawer. */
function ToolsRow({ tools, canEdit, error, onTools, onReferences }: {
  tools: string[];
  canEdit: boolean;
  error?: string;
  onTools: (tools: string[]) => void;
  onReferences: () => void;
}) {
  return (
    <Stack id={fieldDomId("tools")} gap={6}>
      <Text size="sm" fw={500}>Tools</Text>
      <Group gap={6}>
        {tools.length === 0 && <Text size="sm" c="dimmed">No tools linked.</Text>}
        {tools.map((tool) => (
          <Pill key={tool} ff="monospace" withRemoveButton={canEdit} onRemove={() => onTools(tools.filter((t) => t !== tool))}
            // Mantine hides the × from keyboards and screen readers; it is the only way to unlink here.
            removeButtonProps={{ "aria-label": `Unlink ${tool}`, "aria-hidden": false, tabIndex: 0 }}>
            {tool}
          </Pill>
        ))}
      </Group>
      <Group gap="xs">
        <Button size="compact-sm" variant="default" leftSection={<IconBooks size={14} />} onClick={onReferences}
          rightSection={<Kbd size="xs">{MOD_KEY}+K</Kbd>}>
          References
        </Button>
      </Group>
      {error && <Text size="xs" c="red">{error}</Text>}
    </Stack>
  );
}

/** SKILL.md: the name (fixed), the description with its counter, the linked tools, and the instructions. */
export function SkillMdPane({ spec, canEdit, errorOf, onDescription, onInstructions, onTools, onReferences, textRef, completions }: ReferenceProps & {
  spec: SkillSpec;
  canEdit: boolean;
  errorOf: (field: string) => string | undefined;
  onDescription: (value: string) => void;
  onInstructions: (value: string) => void;
  onTools: (tools: string[]) => void;
  /** Opens the References drawer. */
  onReferences: () => void;
}) {
  const length = spec.description.length;
  return (
    <Stack gap="md">
      <TextInput label="Name" value={spec.name} readOnly ff="monospace" description="Fixed once the skill exists." />
      <Textarea id={fieldDomId("description")} label="Description" value={spec.description} readOnly={!canEdit}
        onChange={(e) => onDescription(e.currentTarget.value)} autosize minRows={2} maxRows={8} error={errorOf("description")}
        description="What the skill does and when to use it. Every conversation sees this line; the agent chooses the skill by it."
        inputWrapperOrder={["label", "description", "input", "error"]} />
      <Text size="xs" c={length > LIMITS.description ? "red" : "dimmed"} mt={-12} ta="right">
        {length.toLocaleString()} / {LIMITS.description.toLocaleString()}
      </Text>
      <ToolsRow tools={spec.tools} canEdit={canEdit} error={errorOf("tools")} onTools={onTools} onReferences={onReferences} />
      <Box id={fieldDomId("instructions")}>
        <MarkdownText label="Instructions" value={spec.instructions} onChange={onInstructions} readOnly={!canEdit} ariaLabel="Instructions"
          textRef={textRef} completions={completions} />
        {errorOf("instructions") && <Text size="xs" c="red" mt={4}>{errorOf("instructions")}</Text>}
      </Box>
    </Stack>
  );
}

/** A supporting file: its path, then its text (with Preview and the "/" suggestions when it is markdown). */
export function FilePane({ path, text, canEdit, error, onChange, textRef, completions }: ReferenceProps & {
  path: string;
  text: string;
  canEdit: boolean;
  error?: string;
  onChange: (text: string) => void;
}) {
  const markdown = /\.(md|markdown)$/i.test(path);
  return (
    <Stack gap="sm">
      <Text ff="monospace" fw={700} style={{ overflowWrap: "anywhere" }}>{path}</Text>
      <Text size="xs" c="dimmed">{text.length.toLocaleString()} / {LIMITS.text.toLocaleString()} characters</Text>
      <MarkdownText value={text} onChange={onChange} readOnly={!canEdit} ariaLabel={`Text of ${path}`} preview={markdown}
        textRef={textRef} completions={markdown ? completions : undefined} />
      {error && <Text size="xs" c="red">{error}</Text>}
    </Stack>
  );
}
