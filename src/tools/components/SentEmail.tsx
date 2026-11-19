import { Group, Stack, Text, ThemeIcon } from "@mantine/core";
import { IconMailCheck } from "@tabler/icons-react";
import type { z } from "zod";
import { fullTime } from "@/lib/format";
import type { SendEmailResultSchema } from "@/schemas/email";

export function SentEmail({ sent }: { sent: z.infer<typeof SendEmailResultSchema> }) {
  return (
    <Group gap="sm" wrap="nowrap" align="flex-start">
      <ThemeIcon color="green" variant="light" radius="xl" size="lg">
        <IconMailCheck size={18} />
      </ThemeIcon>
      <Stack gap={0} style={{ minWidth: 0 }}>
        <Text size="sm" fw={600} truncate>
          {sent.subject}
        </Text>
        <Text size="xs" c="dimmed">
          Sent to {sent.to.join(", ")}
          {sent.cc.length > 0 && `, cc ${sent.cc.join(", ")}`} · {fullTime(sent.sentAt)}
        </Text>
      </Stack>
    </Group>
  );
}
