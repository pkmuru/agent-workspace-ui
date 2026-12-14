import { errorFromResponse } from "@staat-app/api-client/http";
import { config } from "@/config";

type GetToken = () => Promise<string | undefined>;

/**
 * A file our API keeps for the user (a deck an agent's tool made), fetched as the user.
 * Not `apiFetch`: that one reads JSON, and this is the file itself.
 */
export async function downloadFile(id: string, getToken: GetToken, signal?: AbortSignal): Promise<Blob> {
  const token = await getToken();
  const response = await fetch(`${config.apiBaseUrl}/api/files/${encodeURIComponent(id)}`, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
    signal,
  });
  if (!response.ok) throw await errorFromResponse(response);
  return response.blob();
}
