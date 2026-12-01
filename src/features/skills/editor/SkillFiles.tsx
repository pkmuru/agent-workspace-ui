import { ActionIcon, Box, Button, FileButton, Group, Menu, Modal, Stack, Text, TextInput, UnstyledButton } from "@mantine/core";
import { IconDots, IconFile, IconFileText, IconPencil, IconPlus, IconTrash, IconUpload } from "@tabler/icons-react";
import { type ReactNode, useState } from "react";
import { ConfirmDialog } from "@/features/skills/skillsUi";
import { LIMITS, pathProblem, TEXT_FILE } from "@/features/skills/spec/skillChecks";
import { toast } from "@/ui/toast";
import { SKILL_MD } from "./useSkillEditor";
import classes from "@/features/skills/skills.module.css";

const TEXT_TYPES = ["application/json", "application/xml", "application/yaml", "application/x-yaml", "application/x-sh", "application/sql"];

/** Whether an uploaded file is text: its type says so, or (no type) its extension does. */
export function isTextFile(file: File): boolean {
  if (file.type.startsWith("text/") || TEXT_TYPES.includes(file.type)) return true;
  return file.type === "" && TEXT_FILE.test(file.name);
}

/** The folder of a path ("references/api.md" -> "references/"), or "" at the top. */
const folderOf = (path: string) => (path.includes("/") ? path.slice(0, path.lastIndexOf("/") + 1) : "");

function FileRow({ label, path, depth, active, dirty, onOpen, menu }: {
  label: string;
  path: string;
  depth: number;
  active: boolean;
  dirty: boolean;
  onOpen: () => void;
  menu?: ReactNode;
}) {
  return (
    <Group gap={2} wrap="nowrap" pl={depth * 14}>
      <UnstyledButton className={classes.file} data-active={active || undefined} onClick={onOpen} aria-current={active ? "true" : undefined}
        aria-label={`${path}${dirty ? " (unsaved changes)" : ""}`}>
        {path === SKILL_MD ? <IconFileText size={14} style={{ flexShrink: 0 }} /> : <IconFile size={14} style={{ flexShrink: 0 }} />}
        <Text span size="xs" ff="monospace" truncate="end" style={{ flex: 1, minWidth: 0 }}>{label}</Text>
        {dirty && <span className={classes.dirtyDot} title="Unsaved changes" />}
      </UnstyledButton>
      {menu}
    </Group>
  );
}

/** Asks for a path (add or rename), checked with the API's rule and against the other files. */
function PathDialog({ title, initial, taken, submitLabel, onSubmit, onClose }: {
  title: string;
  initial: string;
  taken: string[];
  submitLabel: string;
  onSubmit: (path: string) => void;
  onClose: () => void;
}) {
  const [path, setPath] = useState(initial);
  const problem = path ? (pathProblem(path) ?? (taken.includes(path) && path !== initial ? `${path} exists already.` : null)) : null;
  const ok = !!path && !problem && path !== initial;
  const submit = () => ok && onSubmit(path);
  return (
    <Modal opened onClose={onClose} title={title}>
      <Stack gap="md">
        <TextInput label="Path" placeholder="references/api.md" value={path} ff="monospace" data-autofocus
          description="Relative, folders separated by /." error={problem}
          onChange={(e) => setPath(e.currentTarget.value.trim())} onKeyDown={(e) => e.key === "Enter" && submit()} />
        <Group justify="flex-end">
          <Button variant="default" onClick={onClose}>Cancel</Button>
          <Button onClick={submit} disabled={!ok}>{submitLabel}</Button>
        </Group>
      </Stack>
    </Modal>
  );
}

type Dialog = { kind: "add" } | { kind: "rename"; path: string } | { kind: "delete"; path: string } | null;

/**
 * The files column: SKILL.md first, then the supporting files sorted by path and indented by
 * folder. Add, upload, rename and delete; a dot marks a file with unsaved changes.
 */
export function SkillFiles({ files, active, dirtyFiles, canEdit, onOpen, onAdd, onRename, onDelete }: {
  files: Record<string, string>;
  /** The open file's path; SKILL_MD for SKILL.md. */
  active: string;
  dirtyFiles: ReadonlySet<string>;
  canEdit: boolean;
  onOpen: (path: string) => void;
  onAdd: (path: string, text: string) => void;
  onRename: (from: string, to: string) => void;
  onDelete: (path: string) => void;
}) {
  const [dialog, setDialog] = useState<Dialog>(null);
  const paths = Object.keys(files).sort();
  const full = paths.length >= LIMITS.files;

  const upload = async (picked: File[]) => {
    let taken = [...paths];
    for (const file of picked) {
      const path = file.name;
      const refuse = (why: string) => toast.error(`${path} not added`, why);
      if (!isTextFile(file)) { refuse("Only text files can be added."); continue; }
      const problem = pathProblem(path);
      if (problem) { refuse(problem); continue; }
      if (taken.includes(path)) { refuse("A file with that path exists already: rename or delete it first."); continue; }
      if (taken.length >= LIMITS.files) { refuse(`A skill has at most ${LIMITS.files} files.`); continue; }
      const text = await file.text();
      if (text.length > LIMITS.text) { refuse(`It has ${text.length.toLocaleString()} characters; at most ${LIMITS.text.toLocaleString()}.`); continue; }
      onAdd(path, text);
      taken = [...taken, path];
    }
  };

  let lastFolder = "";
  return (
    <Stack gap={2}>
      <Text size="xs" fw={700} c="dimmed" tt="uppercase" px={6} mb={4}>Files</Text>
      <FileRow label={SKILL_MD} path={SKILL_MD} depth={0} active={active === SKILL_MD} dirty={dirtyFiles.has(SKILL_MD)} onOpen={() => onOpen(SKILL_MD)} />
      {paths.map((path) => {
        const folder = folderOf(path);
        const header = folder && folder !== lastFolder ? (
          <Text key={`${path}:folder`} size="xs" ff="monospace" c="dimmed" px={6} pt={4} truncate="end">{folder}</Text>
        ) : null;
        lastFolder = folder;
        const menu = canEdit ? (
          <Menu position="bottom-end" withinPortal>
            <Menu.Target>
              <ActionIcon variant="subtle" color="gray" size="sm" aria-label={`Actions for ${path}`}><IconDots size={14} /></ActionIcon>
            </Menu.Target>
            <Menu.Dropdown>
              <Menu.Item leftSection={<IconPencil size={14} />} onClick={() => setDialog({ kind: "rename", path })}>Rename…</Menu.Item>
              <Menu.Item color="red" leftSection={<IconTrash size={14} />} onClick={() => setDialog({ kind: "delete", path })}>Delete…</Menu.Item>
            </Menu.Dropdown>
          </Menu>
        ) : undefined;
        return (
          <Box key={path}>
            {header}
            <FileRow label={folder ? path.slice(folder.length) : path} path={path} depth={folder ? 1 : 0} active={active === path}
              dirty={dirtyFiles.has(path)} onOpen={() => onOpen(path)} menu={menu} />
          </Box>
        );
      })}
      {canEdit && (
        <Stack gap={4} mt="sm">
          <Button size="xs" variant="light" leftSection={<IconPlus size={14} />} onClick={() => setDialog({ kind: "add" })} disabled={full}>Add file</Button>
          <FileButton onChange={(picked) => void upload(picked)} multiple>
            {(props) => <Button {...props} size="xs" variant="subtle" leftSection={<IconUpload size={14} />} disabled={full}>Upload</Button>}
          </FileButton>
          {full && <Text size="xs" c="dimmed">At most {LIMITS.files} files.</Text>}
        </Stack>
      )}

      {dialog?.kind === "add" && (
        <PathDialog title="Add a file" initial="" taken={paths} submitLabel="Add" onClose={() => setDialog(null)}
          onSubmit={(path) => {
            setDialog(null);
            onAdd(path, "");
          }} />
      )}
      {dialog?.kind === "rename" && (
        <PathDialog title={`Rename ${dialog.path}`} initial={dialog.path} taken={paths} submitLabel="Rename" onClose={() => setDialog(null)}
          onSubmit={(path) => {
            setDialog(null);
            onRename(dialog.path, path);
          }} />
      )}
      <ConfirmDialog opened={dialog?.kind === "delete"} title={dialog?.kind === "delete" ? `Delete ${dialog.path}?` : ""} confirmLabel="Delete" danger
        onCancel={() => setDialog(null)}
        onConfirm={() => {
          if (dialog?.kind !== "delete") return;
          setDialog(null);
          onDelete(dialog.path);
        }}>
        The file leaves the draft. Published revisions keep their copy until you publish.
      </ConfirmDialog>
    </Stack>
  );
}
