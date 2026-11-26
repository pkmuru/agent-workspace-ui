import { z } from "zod";

/** A user's group of chats (server/app/projects.py). Chats are referenced by thread id. */
export const ProjectSchema = z.object({
  id: z.string(),
  name: z.string(),
  createdAt: z.string(),
  updatedAt: z.string(),
  threadIds: z.array(z.string()),
});
export type Project = z.infer<typeof ProjectSchema>;

export const ProjectListSchema = z.object({ items: z.array(ProjectSchema) });
