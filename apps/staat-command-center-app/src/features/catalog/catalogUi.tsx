import { Button, Group, Stack, Text, Textarea } from "@mantine/core";
import { type ReactNode, type RefObject, useEffect, useRef, useState } from "react";
import type { ContextVariable } from "@/features/catalog/spec/catalogSchema";
import { fieldDomId } from "@/features/catalog/spec/fields";
import type { StateHints } from "@/ui/entryUi";

/** The catalog's state badge hints: what the MCP server serves. */
export const CATALOG_STATE_HINTS: StateHints = {
  draft: "Never published: the MCP server does not serve it.",
  published: "The MCP server serves exactly this draft.",
  changed: "Published, and the draft has changes that are not published yet.",
};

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
export function ArgChips({ names, label, onInsert, disabled, titles }: { names: string[]; label: string; onInsert: (name: string) => void; disabled?: boolean; titles?: Record<string, string> }) {
  if (names.length === 0) return null;
  return (
    <Group gap={4} mt={4}>
      <Text size="xs" c="dimmed">
        {label}
      </Text>
      {names.map((name) => (
        <Button key={name} size="compact-xs" variant="light" color="gray" ff="monospace" fw={400} disabled={disabled} title={titles?.[name]}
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
  /** Context variables for a second row of chips; inserts "${context.name}", which the MCP server fills in from the user's token. */
  context?: readonly ContextVariable[];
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
export function JsonField({ field, label, description, value, onChange, onJsonError, placeholder, minRows = 3, maxRows = 18, error, args, context, readOnly, emptyText, emptyValue = null, extra }: JsonFieldProps) {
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

  const insert = (namespace: "args" | "context") => (name: string) => {
    const element = ref.current;
    const at = element?.selectionStart ?? text.length;
    const reference = `\${${namespace}.${name}}`;
    update(insertAtCursor(element, text, insideJsonString(text, at) ? reference : `"${reference}"`));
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
      {args && !readOnly && <ArgChips names={args} label="Insert argument:" onInsert={insert("args")} />}
      {context && !readOnly && (
        <ArgChips names={context.map((c) => c.name)} titles={Object.fromEntries(context.map((c) => [c.name, c.description]))}
          label="Insert context:" onInsert={insert("context")} />
      )}
      {extra}
    </Stack>
  );
}
