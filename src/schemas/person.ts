import { z } from "zod";

export const PersonSchema = z.object({
  id: z.string(),
  displayName: z.string(),
  email: z.string(),
  jobTitle: z.string().optional(),
  department: z.string().optional(),
  officeLocation: z.string().optional(),
  phone: z.string().optional(),
});
export type Person = z.infer<typeof PersonSchema>;

export const PeopleSearchResponseSchema = z.object({ items: z.array(PersonSchema) });

/** Arguments the agent passes to the select_person client tool. */
export const SelectPersonArgsSchema = z.object({
  query: z.string().default(""),
  purpose: z.string().optional(),
  multiple: z.boolean().optional(),
});
export type SelectPersonArgs = z.infer<typeof SelectPersonArgsSchema>;

/** What the browser returns to the agent for select_person. */
export const SelectPersonResultSchema = z.union([
  z.object({ selected: z.array(PersonSchema) }),
  z.object({ cancelled: z.literal(true), reason: z.string().optional() }),
]);
export type SelectPersonResult = z.infer<typeof SelectPersonResultSchema>;
