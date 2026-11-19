import { Alert, Box, Button, Checkbox, Group, Loader, Radio, Stack, Text, TextInput, UnstyledButton } from "@mantine/core";
import { useDebouncedValue } from "@mantine/hooks";
import { IconSearch, IconUserCheck, IconUserX } from "@tabler/icons-react";
import { useEffect, useState } from "react";
import { searchPeople } from "@/api/people";
import { useChatActions } from "@/chat/ChatActions";
import { type Person, SelectPersonArgsSchema, SelectPersonResultSchema } from "@/schemas/person";
import type { InputToolRenderProps } from "../types";
import { PersonAvatar } from "./PersonAvatar";
import classes from "./PeoplePicker.module.css";

/** UI for the `select_person` tool: search our directory API and return the pick. */
export function PeoplePicker({ call, respond, disabled }: InputToolRenderProps) {
  if (call.status !== "awaiting_input") return <PeoplePickerSummary resultText={call.resultText} status={call.status} />;
  return <PeoplePickerForm call={call} respond={respond} disabled={disabled} />;
}

function PeoplePickerForm({ call, respond, disabled }: InputToolRenderProps) {
  const args = SelectPersonArgsSchema.safeParse(call.args ?? {});
  const { query: initialQuery, purpose, multiple } = args.success ? args.data : { query: "", purpose: undefined, multiple: false };
  const { getAccessToken } = useChatActions();

  const [query, setQuery] = useState(initialQuery);
  const [debounced] = useDebouncedValue(query, 250);
  const [results, setResults] = useState<Person[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string>();
  const [selected, setSelected] = useState<Person[]>([]);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError(undefined);
    searchPeople(debounced, getAccessToken, controller.signal)
      .then((people) => {
        setResults(people);
        // A single exact-ish match is pre-selected; the user still confirms.
        if (!multiple && people.length === 1) setSelected(people);
      })
      .catch((err: unknown) => {
        if (!controller.signal.aborted) setError(err instanceof Error ? err.message : String(err));
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [debounced, getAccessToken, multiple]);

  const isSelected = (p: Person) => selected.some((s) => s.id === p.id);
  const toggle = (p: Person) =>
    setSelected((prev) => (multiple ? (isSelected(p) ? prev.filter((s) => s.id !== p.id) : [...prev, p]) : [p]));

  return (
    <Stack gap="sm">
      {purpose && (
        <Text size="sm" fw={500}>
          {purpose}
        </Text>
      )}
      <TextInput
        value={query}
        onChange={(e) => setQuery(e.currentTarget.value)}
        placeholder="Search by name, team or office"
        leftSection={<IconSearch size={16} />}
        rightSection={loading ? <Loader size={14} /> : null}
        disabled={disabled}
        aria-label="Search people"
        data-autofocus
      />
      {error && (
        <Alert color="red" variant="light" title="Directory search failed">
          {error}
        </Alert>
      )}
      <Stack gap={4} role={multiple ? "group" : "radiogroup"} aria-label="People">
        {results.map((person) => (
          <UnstyledButton
            key={person.id}
            className={classes.option}
            data-selected={isSelected(person) || undefined}
            onClick={() => toggle(person)}
            disabled={disabled}
            role={multiple ? "checkbox" : "radio"}
            aria-checked={isSelected(person)}
          >
            <Group wrap="nowrap" gap="sm">
              {multiple ? (
                <Checkbox checked={isSelected(person)} readOnly tabIndex={-1} aria-hidden />
              ) : (
                <Radio checked={isSelected(person)} readOnly tabIndex={-1} aria-hidden />
              )}
              <PersonAvatar name={person.displayName} size={34} />
              <PersonLines person={person} />
            </Group>
          </UnstyledButton>
        ))}
        {!loading && !error && results.length === 0 && (
          <Text size="sm" c="dimmed" py="xs">
            No one matches "{debounced}".
          </Text>
        )}
      </Stack>
      <Group justify="flex-end" gap="xs">
        <Button variant="default" size="xs" disabled={disabled}
          onClick={() => respond({ cancelled: true, reason: "The user closed the people picker." })}>
          Cancel
        </Button>
        <Button size="xs" leftSection={<IconUserCheck size={14} />} disabled={disabled || selected.length === 0}
          onClick={() => respond({ selected })}>
          {multiple && selected.length > 1 ? `Use ${selected.length} people` : "Confirm"}
        </Button>
      </Group>
    </Stack>
  );
}

function PersonLines({ person }: { person: Person }) {
  const meta = [person.jobTitle, person.department, person.officeLocation].filter(Boolean).join(" · ");
  return (
    <Box style={{ minWidth: 0 }}>
      <Text size="sm" fw={600} truncate>
        {person.displayName}
      </Text>
      {meta && (
        <Text size="xs" c="dimmed" truncate>
          {meta}
        </Text>
      )}
      <Text size="xs" c="dimmed" truncate>
        {person.email}
      </Text>
    </Box>
  );
}

function PeoplePickerSummary({ resultText, status }: { resultText?: string; status: string }) {
  let parsed: unknown;
  try {
    parsed = resultText ? JSON.parse(resultText) : undefined;
  } catch {
    parsed = undefined;
  }
  const result = SelectPersonResultSchema.safeParse(parsed);
  if (!result.success) {
    return (
      <Text size="sm" c="dimmed">
        {status === "running" ? "Waiting for the agent…" : "No selection was made."}
      </Text>
    );
  }
  if ("cancelled" in result.data) {
    return (
      <Group gap={6}>
        <IconUserX size={16} color="var(--mantine-color-dimmed)" />
        <Text size="sm" c="dimmed">
          Cancelled{result.data.reason ? `: ${result.data.reason}` : ""}
        </Text>
      </Group>
    );
  }
  return (
    <Stack gap={6}>
      {result.data.selected.map((person) => (
        <Group key={person.id} wrap="nowrap" gap="sm">
          <PersonAvatar name={person.displayName} size={30} />
          <PersonLines person={person} />
        </Group>
      ))}
    </Stack>
  );
}
