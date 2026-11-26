import { z } from "zod";

/** search_knowledge_base result (agent-workspace-agents: app/tools.py). */
export const KnowledgeArticleSchema = z.object({
  id: z.string(),
  title: z.string(),
  category: z.string().optional(),
  summary: z.string(),
  url: z.string().optional(),
});

export const KnowledgeSearchResultSchema = z.object({
  query: z.string(),
  articles: z.array(KnowledgeArticleSchema),
});

export type KnowledgeArticle = z.infer<typeof KnowledgeArticleSchema>;
