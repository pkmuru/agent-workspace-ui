import { ActionIcon, Badge, Box, Button, Divider, Group, Stack, Text, Title, Tooltip, UnstyledButton } from "@mantine/core";
import { useMediaQuery } from "@mantine/hooks";
import { IconArrowBackUp, IconExclamationMark, IconMailOpened, IconPaperclip, IconSparkles } from "@tabler/icons-react";
import { useState } from "react";
import { useChatActions } from "@/features/tool-ui/ChatActions";
import { PersonAvatar } from "@/features/tool-ui/PersonAvatar";
import { fullTime, mailTime } from "@/lib/format";
import type { EmailSummary } from "./emailSchema";
import classes from "./Inbox.module.css";

interface InboxProps {
  emails: EmailSummary[];
  total?: number;
  unreadCount?: number;
}

/** Outlook-style two-pane inbox: message list on the left, reading pane on the right. */
export function Inbox({ emails, total, unreadCount }: InboxProps) {
  const [selectedId, setSelectedId] = useState<string | undefined>(emails[0]?.id);
  const narrow = useMediaQuery("(max-width: 48em)");
  const selected = emails.find((e) => e.id === selectedId);

  if (emails.length === 0) {
    return (
      <Text c="dimmed" size="sm">
        No emails to show.
      </Text>
    );
  }

  return (
    <Box className={classes.frame}>
      <Group justify="space-between" px="sm" py={8} className={classes.toolbar}>
        <Text fw={600} size="sm">
          Inbox
        </Text>
        <Group gap={6}>
          {unreadCount !== undefined && (
            <Badge size="sm" variant="light">
              {unreadCount} unread
            </Badge>
          )}
          {total !== undefined && (
            <Text size="xs" c="dimmed">
              {emails.length} of {total}
            </Text>
          )}
        </Group>
      </Group>
      <Box className={classes.panes} data-narrow={narrow || undefined}>
        <Box className={classes.list} mah={narrow ? 260 : 420}>
          {emails.map((mail) => (
            <MailRow key={mail.id} mail={mail} active={mail.id === selectedId} onSelect={() => setSelectedId(mail.id)} />
          ))}
        </Box>
        {selected && <ReadingPane mail={selected} />}
      </Box>
    </Box>
  );
}

function MailRow({ mail, active, onSelect }: { mail: EmailSummary; active: boolean; onSelect: () => void }) {
  return (
    <UnstyledButton
      className={classes.row}
      data-active={active || undefined}
      data-unread={!mail.isRead || undefined}
      onClick={onSelect}
      aria-current={active}
    >
      <Group gap="sm" wrap="nowrap" align="flex-start">
        <PersonAvatar name={mail.from.name} size={32} />
        <Box style={{ minWidth: 0, flex: 1 }}>
          <Group justify="space-between" wrap="nowrap" gap={6}>
            <Text size="sm" fw={mail.isRead ? 500 : 700} truncate>
              {mail.from.name}
            </Text>
            <Group gap={4} wrap="nowrap">
              {mail.importance === "high" && <IconExclamationMark size={14} color="var(--mantine-color-red-6)" />}
              {mail.hasAttachments && <IconPaperclip size={14} color="var(--mantine-color-dimmed)" />}
              <Text size="xs" c={mail.isRead ? "dimmed" : "red.7"} fw={mail.isRead ? 400 : 600} style={{ whiteSpace: "nowrap" }}>
                {mailTime(mail.receivedAt)}
              </Text>
            </Group>
          </Group>
          <Text size="sm" c={mail.isRead ? undefined : "red.7"} fw={mail.isRead ? 400 : 600} truncate>
            {mail.subject}
          </Text>
          <Text size="xs" c="dimmed" lineClamp={1}>
            {mail.preview}
          </Text>
        </Box>
      </Group>
    </UnstyledButton>
  );
}

export function ReadingPane({ mail, compact = false }: { mail: EmailSummary; compact?: boolean }) {
  const { send, running } = useChatActions();
  const body = mail.body ?? mail.preview;
  return (
    <Stack gap="sm" p="md" className={compact ? undefined : classes.reading}>
      <Title order={5} lh={1.3}>
        {mail.subject}
      </Title>
      <Group gap="sm" wrap="nowrap" align="flex-start">
        <PersonAvatar name={mail.from.name} size={36} />
        <Box style={{ minWidth: 0 }}>
          <Text size="sm" fw={600}>
            {mail.from.name}{" "}
            <Text span size="xs" c="dimmed" fw={400}>
              &lt;{mail.from.email}&gt;
            </Text>
          </Text>
          <Text size="xs" c="dimmed">
            To: {mail.to.map((p) => p.name).join(", ") || "you"} · {fullTime(mail.receivedAt)}
          </Text>
        </Box>
      </Group>
      {mail.categories.length > 0 && (
        <Group gap={4}>
          {mail.categories.map((c) => (
            <Badge key={c} size="xs" variant="dot">
              {c}
            </Badge>
          ))}
        </Group>
      )}
      <Divider />
      <Text size="sm" style={{ whiteSpace: "pre-wrap" }}>
        {body}
        {!mail.body && "…"}
      </Text>
      <Group gap="xs" mt="xs">
        {!mail.body && (
          <Button size="xs" variant="light" leftSection={<IconMailOpened size={14} />} disabled={running}
            onClick={() => void send(`Open email ${mail.id}`)}>
            Open full email
          </Button>
        )}
        <Button size="xs" variant="light" leftSection={<IconSparkles size={14} />} disabled={running}
          onClick={() => void send(`Summarise the email "${mail.subject}" (id ${mail.id}) from ${mail.from.name}.`)}>
          Summarise
        </Button>
        <Tooltip label="Ask the assistant to draft a reply">
          <ActionIcon variant="light" size="md" disabled={running} aria-label="Draft reply"
            onClick={() => void send(`Draft a reply to ${mail.from.name} about "${mail.subject}".`)}>
            <IconArrowBackUp size={16} />
          </ActionIcon>
        </Tooltip>
      </Group>
    </Stack>
  );
}
