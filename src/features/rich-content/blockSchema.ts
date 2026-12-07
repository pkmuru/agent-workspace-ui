import { z } from "zod";

/**
 * A "block": something richer than text that an agent shows the user. The model writes one
 * in its answer (a markdown table, a ```mermaid or ```chart fence) or a tool returns
 * `{"ui": <block> | [<block>, ...]}` (agent-workspace-agents: `ui_result` in app/tools.py).
 */
const CellSchema = z.union([z.string(), z.number(), z.boolean(), z.null()]);
const RowSchema = z.record(z.string(), CellSchema);

export const TableBlockSchema = z.object({
  type: z.literal("table"),
  title: z.string().optional(),
  /** Left out: one column per key of the rows, in the order they first appear. */
  columns: z
    .array(z.object({ key: z.string(), label: z.string().optional(), type: z.enum(["text", "number", "date"]).optional() }))
    .optional(),
  rows: z.array(RowSchema),
});

export const ChartBlockSchema = z.object({
  type: z.literal("chart"),
  title: z.string().optional(),
  kind: z.enum(["bar", "line", "area", "pie", "donut"]),
  data: z.array(RowSchema),
  /** The key of the categories (the x axis; the slice names of a pie). */
  x: z.string(),
  /** The keys of the values. A pie or donut shows the first one. */
  series: z.array(z.object({ key: z.string(), label: z.string().optional() })).min(1),
  stacked: z.boolean().optional(),
});

export const DiagramBlockSchema = z.object({
  type: z.literal("diagram"),
  title: z.string().optional(),
  syntax: z.literal("mermaid").optional(),
  code: z.string().min(1),
});

export const IMAGE_TYPES = ["image/png", "image/jpeg", "image/webp", "image/gif"] as const;

export const ImageBlockSchema = z.object({
  type: z.literal("image"),
  title: z.string().optional(),
  mime: z.enum(IMAGE_TYPES),
  /** The image itself, base64. Never a URL: the chat does not load remote images. */
  data: z.string().min(1),
  alt: z.string().optional(),
});

/** The Office files a tool may offer: PowerPoint, Excel, Word. */
export const OFFICE_FILE_TYPES = [
  "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
] as const;

export const FileBlockSchema = z.object({
  type: z.literal("file"),
  /**
   * The file's id in our API, which keeps it for the user (GET /api/files/{id}). Never a URL:
   * the download carries the user's token, so it goes to our API and nowhere else.
   */
  id: z.string().regex(/^[A-Za-z0-9_-]{1,64}$/),
  name: z.string().min(1).max(200),
  mime: z.enum(OFFICE_FILE_TYPES),
  /** In bytes. */
  size: z.number().int().nonnegative().optional(),
  /** What it holds, in a few words: "7 slides". */
  summary: z.string().max(200).optional(),
});

export const BlockSchema = z.discriminatedUnion("type", [TableBlockSchema, ChartBlockSchema, DiagramBlockSchema, ImageBlockSchema, FileBlockSchema]);

export type Cell = z.infer<typeof CellSchema>;
export type Row = z.infer<typeof RowSchema>;
export type TableBlock = z.infer<typeof TableBlockSchema>;
export type ChartBlock = z.infer<typeof ChartBlockSchema>;
export type DiagramBlock = z.infer<typeof DiagramBlockSchema>;
export type ImageBlock = z.infer<typeof ImageBlockSchema>;
export type FileBlock = z.infer<typeof FileBlockSchema>;
export type Block = z.infer<typeof BlockSchema>;

/** The valid blocks of a `ui` value (one block or a list); what does not fit the schema is left out. */
export function parseBlocks(value: unknown): Block[] {
  const candidates = Array.isArray(value) ? value : [value];
  return candidates.flatMap((candidate) => {
    const parsed = BlockSchema.safeParse(candidate);
    return parsed.success ? [parsed.data] : [];
  });
}
