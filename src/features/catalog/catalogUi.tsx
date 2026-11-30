import { ActionIcon, Badge, Box, Button, CopyButton, Group, Paper, Stack, Text, Textarea, Title, Tooltip, UnstyledButton } from "@mantine/core";
import { IconCheck, IconChevronDown, IconChevronRight, IconCopy } from "@tabler/icons-react";
import { type ReactNode, type RefObject, useEffect, useRef, useState } from "react";
import { useAuth } from "@/auth/AuthContext";
import type { CatalogState } from "@/features/catalog/spec/catalogSchema";
import { fieldDomId } from "@/features/catalog/spec/fields";
import { fullTime, relativeTime } from "@/lib/format";

const STATE: Record<CatalogState, { label: string; color: string; hint: string }> = {
  draft: { label: "Draft", color: "gray", hint: "Never published: the MCP server does not serve it." },
  published: { label: "Published", color: "teal", hint: "The MCP server serves exactly this draft." },
  changed: { label: "Changed", color: "orange", hint: "Published, and the draft has changes that are not published yet." },
};

export function StateBadge({ state, size = "sm" }: { state: CatalogState; size?: "xs" | "sm" | "md" }) {
  const s = STATE[state];
  return (
    <Tooltip label={s.hint} withArrow openDelay={300}>
      <Badge color={s.color} variant={state === "published" ? "light" : "outline"} size={size} radius="sm" style={{ flexShrink: 0 }}>
        {s.label}
      </Badge>
    </Tooltip>
  );
}

/**
 * Who changed something: the display name the API recorded at the time, else "you" for the
 * signed-in user, else the Entra object id, shortened.
 */
export function useWho() {
  const { user } = useAuth();
  return (oid: string | null | undefined, name?: string | null) => {
    if (name?.trim()) return name.trim();
    if (!oid) return "";
    if (user.id && oid === user.id) return "you";
    return oid.length > 12 ? `${oid.slice(0, 8)}…` : oid;
  };
}

/** The tooltip of a change: the exact time, the display name and the Entra object id. */
export function whoWhenDetail(by: string | null, name: string | null | undefined, at: string) {
  return `${fullTime(at)}${by ? ` · ${name?.trim() ? `${name.trim()}, ` : ""}object id ${by}` : ""}`;
}

export function WhoWhen({ by, name, at, verb }: { by: string | null; name?: string | null; at: string | null; verb?: string }) {
  const who = useWho();
  if (!at) return null;
  const person = who(by, name);
  return (
    <Tooltip label={whoWhenDetail(by, name, at)} withArrow openDelay={300}>
      <Text span size="xs" c="dimmed" style={{ whiteSpace: "nowrap" }}>
        {verb ? `${verb} ` : ""}
        {relativeTime(at)}
        {person ? ` by ${person}` : ""}
      </Text>
    </Tooltip>
  );
}

export function CopyIcon({ value, label = "Copy" }: { value: string; label?: string }) {
  return (
    <CopyButton value={value} timeout={1500}>
      {({ copied, copy }) => (
        <Tooltip label={copied ? "Copied" : label} withArrow>
          <ActionIcon variant="subtle" color={copied ? "teal" : "gray"} size="sm" onClick={copy} aria-label={label}>
            {copied ? <IconCheck size={14} /> : <IconCopy size={14} />}
          </ActionIcon>
        </Tooltip>
      )}
    </CopyButton>
  );
}

/** A titled block of the inspector column; collapsible. */
export function Panel({ title, right, children, defaultOpen = true, id }: { title: ReactNode; right?: ReactNode; children: ReactNode; defaultOpen?: boolean; id?: string }) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <Paper withBorder radius="sm" id={id}>
      <Group justify="space-between" wrap="nowrap" px="sm" py={8} gap="xs">
        <UnstyledButton onClick={() => setOpen((o) => !o)} aria-expanded={open} style={{ flex: 1, minWidth: 0 }}>
          <Group gap={6} wrap="nowrap">
            {open ? <IconChevronDown size={14} /> : <IconChevronRight size={14} />}
            <Title order={4} fz="sm" fw={700}>
              {title}
            </Title>
          </Group>
        </UnstyledButton>
        {right}
      </Group>
      {open && (
        <Box px="sm" pb="sm">
          {children}
        </Box>
      )}
    </Paper>
  );
}

/** Pretty JSON text of a value. */
/**
 * For inputs side by side in a row: the description goes under the input, so labels and inputs
 * line up whatever the descriptions' lengths. Inputs on their own keep it above (Mantine's default).
 */
export const besideOthers: { inputWrapperOrder: ("label" | "input" | "description" | "error")[] } = {
  inputWrapperOrder: ["label", "input", "description", "error"],
};

export const pretty = (value: unknown) => JSON.stringify(value, null, 2) ?? "null";

/**
 * Inserts text at the cursor of a textarea or input and returns the new value (React state
 * owns the value, so the caller sets it). The cursor ends after the inserted text.
 */
export function insertAtCursor(element: HTMLInputElement | HTMLTextAreaElement | null, current: string, text: string): string {
  const start = element?.selectionStart ?? current.length;
  const end = element?.selectionEnd ?? current.length;
  const next = current.slice(0, start) + text + current.slice(end);
  if (element) {
    requestAnimationFrame(() => {
      element.focus();
      element.setSelectionRange(start + text.length, start + text.length);
    });
  }
  return next;
}

/** Inside a JSON string at this position (an odd number of unescaped quotes before it). */
export function insideJsonString(text: string, position: number): boolean {
  let inside = false;
  for (let i = 0; i < position; i++) {
    if (text[i] === "\\") i++;
    else if (text[i] === '"') inside = !inside;
  }
  return inside;
}

/** Clickable argument names that insert a reference at the cursor of `target`. */
export function ArgChips({ names, label, onInsert, disabled }: { names: string[]; label: string; onInsert: (name: string) => void; disabled?: boolean }) {
  if (names.length === 0) return null;
  return (
    <Group gap={4} mt={4}>
      <Text size="xs" c="dimmed">
        {label}
      </Text>
      {names.map((name) => (
        <Button key={name} size="compact-xs" variant="light" color="gray" ff="monospace" fw={400} disabled={disabled}
          onMouseDown={(e) => e.preventDefault() /* keep the cursor in the field */} onClick={() => onInsert(name)}>
          {name}
        </Button>
      ))}
    </Group>
  );
}

export interface JsonFieldProps {
  field: string;
  label: string;
  description?: ReactNode;
  value: unknown;
  /** Called with the parsed value whenever the text is valid JSON. */
  onChange: (value: unknown) => void;
  /** Called with the parse error (or null) as the user types; invalid text never reaches onChange. */
  onJsonError: (field: string, message: string | null) => void;
  placeholder?: string;
  minRows?: number;
  maxRows?: number;
  error?: ReactNode;
  /** Argument names for the insert chips; inserts "${args.name}" (quoted outside a string). */
  args?: string[];
  readOnly?: boolean;
  /** Shown for null/undefined values instead of "null" (e.g. "" for an empty body). */
  emptyText?: string;
  /** The value an empty text means (default null). */
  emptyValue?: unknown;
  extra?: ReactNode;
}

/**
 * JSON in a textarea: validated while typing, with a Format button. The spec only changes when
 * the text is valid, so a half-typed object never overwrites the form.
 */
export function JsonField({ field, label, description, value, onChange, onJsonError, placeholder, minRows = 3, maxRows = 18, error, args, readOnly, emptyText, emptyValue = null, extra }: JsonFieldProps) {
  const toText = (v: unknown) => (v === null || v === undefined ? (emptyText ?? "null") : pretty(v));
  const [text, setText] = useState(() => toText(value));
  const [parseError, setParseError] = useState<string | null>(null);
  const emitted = useRef<unknown>(value);
  const ref = useRef<HTMLTextAreaElement>(null) as RefObject<HTMLTextAreaElement>;

  // A change from elsewhere (another tab, a restore) replaces the text.
  useEffect(() => {
    if (value !== emitted.current) {
      emitted.current = value;
      setText(toText(value));
      setParseError(null);
      onJsonError(field, null);
    }
  }, [value]);

  // Clear this field's error when the field goes away.
  useEffect(() => () => onJsonError(field, null), [field, onJsonError]);

  const update = (next: string) => {
    setText(next);
    if (next.trim() === "") {
      setParseError(null);
      onJsonError(field, null);
      emitted.current = emptyValue;
      onChange(emptyValue);
      return;
    }
    try {
      const parsed: unknown = JSON.parse(next);
      setParseError(null);
      onJsonError(field, null);
      emitted.current = parsed;
      onChange(parsed);
    } catch (e) {
      const message = e instanceof Error ? e.message : String(e);
      setParseError(message);
      onJsonError(field, message);
    }
  };

  const format = () => {
    try {
      setText(pretty(JSON.parse(text)));
    } catch {
      // Invalid: the error is shown already.
    }
  };

  const insert = (name: string) => {
    const element = ref.current;
    const at = element?.selectionStart ?? text.length;
    const reference = insideJsonString(text, at) ? `\${args.${name}}` : `"\${args.${name}}"`;
    update(insertAtCursor(element, text, reference));
  };

  return (
    <Stack gap={0}>
      <Textarea
        ref={ref}
        id={fieldDomId(field)}
        label={
          <Group gap="xs" component="span" wrap="nowrap">
            <span>{label}</span>
          </Group>
        }
        description={description}
        value={text}
        onChange={(e) => update(e.currentTarget.value)}
        placeholder={placeholder}
        autosize
        minRows={minRows}
        maxRows={maxRows}
        spellCheck={false}
        readOnly={readOnly}
        styles={{ input: { fontFamily: "var(--mantine-font-family-monospace)", fontSize: 12.5, lineHeight: 1.5 } }}
        error={parseError ? `Invalid JSON: ${parseError}` : error}
        rightSectionWidth={70}
        rightSection={
          !readOnly && (
            <Button size="compact-xs" variant="subtle" color="gray" onClick={format} disabled={!!parseError} style={{ alignSelf: "flex-start", marginTop: 6 }}>
              Format
            </Button>
          )
        }
        rightSectionProps={{ style: { alignItems: "flex-start" } }}
      />
      {args && !readOnly && <ArgChips names={args} label="Insert argument:" onInsert={insert} />}
      {extra}
    </Stack>
  );
}
