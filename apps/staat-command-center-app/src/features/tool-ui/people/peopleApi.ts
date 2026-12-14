import { apiFetch } from "@/api/http";
import { type Person, PeopleSearchResponseSchema } from "./personSchema";

export async function searchPeople(
  query: string,
  getAccessToken: () => Promise<string | undefined>,
  signal?: AbortSignal,
): Promise<Person[]> {
  const params = new URLSearchParams({ q: query, limit: "8" });
  const data = await apiFetch<unknown>(`/api/people?${params}`, getAccessToken, { signal });
  return PeopleSearchResponseSchema.parse(data).items;
}
