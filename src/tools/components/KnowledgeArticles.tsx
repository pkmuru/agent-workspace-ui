import { Anchor, Badge, Group, Paper, Stack, Text } from "@mantine/core";
import { IconBook2 } from "@tabler/icons-react";
import type { KnowledgeArticle } from "@/schemas/knowledge";

/** Knowledge base hits as article cards. */
export function KnowledgeArticles({ articles }: { articles: KnowledgeArticle[] }) {
  if (articles.length === 0) {
    return (
      <Text size="sm" c="dimmed">
        No matching articles.
      </Text>
    );
  }
  return (
    <Stack gap="xs">
      {articles.map((article, index) => (
        <Paper key={article.id} withBorder radius="sm" p="sm" bg={index === 0 ? "var(--mantine-primary-color-light)" : undefined}>
          <Group gap="xs" wrap="nowrap" mb={4}>
            <IconBook2 size={16} style={{ flexShrink: 0 }} />
            {article.url ? (
              <Anchor href={article.url} target="_blank" rel="noreferrer" size="sm" fw={600}>
                {article.title}
              </Anchor>
            ) : (
              <Text size="sm" fw={600}>
                {article.title}
              </Text>
            )}
            {article.category && (
              <Badge size="xs" variant="light" color="gray">
                {article.category}
              </Badge>
            )}
            {index === 0 && (
              <Badge size="xs" variant="light">
                Best match
              </Badge>
            )}
          </Group>
          <Text size="sm" c="dimmed">
            {article.summary}
          </Text>
        </Paper>
      ))}
    </Stack>
  );
}
