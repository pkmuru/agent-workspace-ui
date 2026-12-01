import { Badge, Box, Button, Drawer, Group, Stack, Tabs, Text, TextInput, Tooltip } from "@mantine/core";
import { IconPlus, IconSearch } from "@tabler/icons-react";
import { type KeyboardEvent, type ReactNode, useRef, useState } from "react";
import { LIMITS } from "@/features/skills/spec/skillChecks";
import { linkProblem, type ReferenceData, type ReferenceKind, type ReferenceRow, referenceRows } from "@/features/skills/spec/skillReferences";
import classes from "@/features/skills/skills.module.css";

/*
 * The References drawer: tools, skills and this skill's files, to insert into the text being
 * written. Non-modal, like the catalog's preview: the editor stays usable while it is open, and it
 * covers the inspector column until it closes.
 */

const BADGE_COLOR: Record<string, string> = { Draft: "gray", Disabled: "orange", "not in the tool catalog": "yellow" };

/** Props every list of the drawer gets. */
interface ListProps {
  data: ReferenceData;
  canEdit: boolean;
  readOnlyReason: string;
  /** Inserts a reference at the editor's cursor; a tool is linked too. */
  onInsert: (kind: ReferenceKind, name: string) => void;
  /** Replaces the linked tools. */
  onTools: (tools: string[]) => void;
}

/** A button that is disabled with the reason as its tooltip. */
function ActionButton({ label, disabledReason, onClick, variant = "default" }: {
  label: string;
  disabledReason: string | null;
  onClick: () => void;
  variant?: "default" | "light" | "subtle";
}) {
  return (
    <Tooltip label={disabledReason} disabled={!disabledReason}>
      <Button size="compact-xs" variant={variant} disabled={!!disabledReason} onClick={onClick}>{label}</Button>
    </Tooltip>
  );
}

/** One reference: its name, badge, description and a tool's "Not for" (two lines each; all of it on hover), and its actions. */
function Row({ row, active, onHover, children }: { row: ReferenceRow; active: boolean; onHover: () => void; children: ReactNode }) {
  return (
    <Box className={classes.refRow} data-active={active || undefined} onMouseEnter={onHover} role="group" aria-label={row.name}
      style={row.kind === "skills" && row.badge === "Draft" ? { opacity: 0.65 } : undefined}>
      <Group gap={6} wrap="nowrap" justify="space-between" align="flex-start">
        <Box style={{ minWidth: 0 }}>
          <Group gap={6} wrap="wrap">
            <Text size="sm" ff="monospace" fw={600} style={{ overflowWrap: "anywhere" }}>{row.name}</Text>
            {row.badge && <Badge size="xs" variant="light" color={BADGE_COLOR[row.badge]}>{row.badge}</Badge>}
          </Group>
          {row.description && <Text size="xs" c="dimmed" lineClamp={2} title={row.description}>{row.description}</Text>}
          {row.notFor && <Text size="xs" c="dimmed" lineClamp={2} title={row.notFor} style={{ opacity: 0.8 }}>Not for: {row.notFor}</Text>}
        </Box>
        <Group gap={4} wrap="nowrap" style={{ flexShrink: 0 }}>{children}</Group>
      </Group>
    </Box>
  );
}

/** "Add a tool by name", for the MCP server's own tools, which the catalog does not list. */
function AddTool({ linked, disabledReason, onAdd }: { linked: string[]; disabledReason: string | null; onAdd: (name: string) => void }) {
  const [adding, setAdding] = useState(false);
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const close = () => {
    setAdding(false);
    setName("");
    setError(null);
  };
  const add = () => {
    const problem = linkProblem(name.trim(), linked);
    if (problem) setError(problem);
    else {
      onAdd(name.trim());
      close();
    }
  };
  if (!adding) {
    return (
      <Tooltip label={disabledReason} disabled={!disabledReason}>
        <Button size="compact-sm" variant="subtle" leftSection={<IconPlus size={14} />} disabled={!!disabledReason} onClick={() => setAdding(true)} style={{ alignSelf: "flex-start" }}>
          Add a tool by name
        </Button>
      </Tooltip>
    );
  }
  return (
    <Stack gap={4}>
      <Text size="xs" c="dimmed">One of the MCP server's own tools, by the name the agent sees.</Text>
      <Group gap="xs" align="flex-start" wrap="nowrap">
        <TextInput size="xs" ff="monospace" placeholder="tool_name" aria-label="Tool name" value={name} error={error} style={{ flex: 1 }} autoFocus
          onChange={(e) => {
            setName(e.currentTarget.value);
            setError(null);
          }}
          onKeyDown={(e) => e.key === "Enter" && add()} />
        <Button size="xs" onClick={add}>Add</Button>
        <Button size="xs" variant="subtle" color="gray" onClick={close}>Cancel</Button>
      </Group>
    </Stack>
  );
}

/** One tab: a search box, the rows (↑ ↓ move, Enter inserts) and, for tools, Link, Unlink and Add. */
function ReferenceList({ kind, data, canEdit, readOnlyReason, onInsert, onTools, toolsError }: ListProps & { kind: ReferenceKind; toolsError?: string }) {
  const [search, setSearch] = useState("");
  const [active, setActive] = useState(0);
  const rows = referenceRows(kind, data, search);
  const linked = data.spec.tools;
  const readOnly = canEdit ? null : readOnlyReason;
  const full = linked.length >= LIMITS.tools ? `At most ${LIMITS.tools} tools.` : null;

  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      const step = event.key === "ArrowDown" ? 1 : -1;
      setActive((i) => Math.min(Math.max(i + step, 0), rows.length - 1));
    } else if (event.key === "Enter" && canEdit && rows[active]) {
      event.preventDefault();
      onInsert(kind, rows[active].name);
    }
  };

  const row = (r: ReferenceRow) => {
    const index = rows.indexOf(r);
    return (
      <Row key={r.name} row={r} active={index === active} onHover={() => setActive(index)}>
        <ActionButton label="Insert" variant="light" disabledReason={readOnly} onClick={() => onInsert(kind, r.name)} />
        {kind === "tools" && (r.linked
          ? <ActionButton label="Unlink" disabledReason={readOnly} onClick={() => onTools(linked.filter((t) => t !== r.name))} />
          : <ActionButton label="Link" disabledReason={readOnly ?? full} onClick={() => onTools([...linked, r.name])} />)}
      </Row>
    );
  };
  const heading = (text: string) => <Text size="xs" fw={700} c="dimmed" tt="uppercase" mt={4}>{text}</Text>;
  const none = (text: string) => <Text size="sm" c="dimmed">{search.trim() ? "Nothing matches." : text}</Text>;

  let body: ReactNode;
  if (kind === "tools") {
    const linkedRows = rows.filter((r) => r.linked);
    const catalogRows = rows.filter((r) => !r.linked);
    body = (
      <>
        {heading("Linked to this skill")}
        {linkedRows.length ? linkedRows.map(row) : none("No tools linked.")}
        {heading("Tool catalog")}
        {toolsError ? <Text size="sm" c="red">Couldn't load the tool catalog: {toolsError}</Text>
          : !data.tools ? <Text size="sm" c="dimmed">Loading the tool catalog…</Text>
          : catalogRows.length ? catalogRows.map(row) : none("Every catalog tool is linked.")}
        <AddTool linked={linked} disabledReason={readOnly} onAdd={(name) => onTools([...linked, name])} />
      </>
    );
  } else if (kind === "skills") {
    body = rows.length ? rows.map(row) : none(data.skills ? "No other skills yet." : "Loading the skills…");
  } else {
    body = rows.length ? rows.map(row) : none("No files yet: add one in the Files column.");
  }

  return (
    <Stack gap={6} mt="sm">
      <TextInput placeholder={`Search ${kind}…`} aria-label={`Search ${kind}`} leftSection={<IconSearch size={14} />} value={search} onKeyDown={onKeyDown}
        onChange={(e) => {
          setSearch(e.currentTarget.value);
          setActive(0);
        }} />
      {body}
    </Stack>
  );
}

/** The References drawer, open on `tab` (null: closed). × or Esc (with focus in it) closes it. */
export function ReferencesDrawer({ tab, onTab, onClose, toolsError, ...list }: ListProps & {
  tab: ReferenceKind | null;
  onTab: (tab: ReferenceKind) => void;
  onClose: () => void;
  /** Why the tool catalog didn't load, if it failed. */
  toolsError?: string;
}) {
  // While it slides out, it keeps showing the tab it had.
  const shown = useRef<ReferenceKind>("tools");
  if (tab) shown.current = tab;
  const count = (n: number) => (n ? <Badge size="xs" variant="light" color="gray">{n}</Badge> : undefined);

  return (
    <Drawer opened={!!tab} onClose={onClose} title="References" position="right" size={380} padding="md" shadow="xl"
      withOverlay={false} trapFocus={false} lockScroll={false} closeOnClickOutside={false} returnFocus={false}
      // Mantine's Escape listens on the whole window: it would close the drawer while typing in the editor.
      closeOnEscape={false}>
      <Box onKeyDown={(e) => e.key === "Escape" && onClose()}>
        <Tabs value={shown.current} onChange={(value) => value && onTab(value as ReferenceKind)}>
          <Tabs.List>
            <Tabs.Tab value="tools" rightSection={count(list.data.spec.tools.length)}>Tools</Tabs.Tab>
            <Tabs.Tab value="skills">Skills</Tabs.Tab>
            <Tabs.Tab value="files" rightSection={count(Object.keys(list.data.spec.files).length)}>Files</Tabs.Tab>
          </Tabs.List>
        </Tabs>
        <ReferenceList key={shown.current} kind={shown.current} toolsError={toolsError} {...list} />
      </Box>
    </Drawer>
  );
}
