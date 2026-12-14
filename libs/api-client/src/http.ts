/*
 * Calls to our own APIs (FastAPI services such as agent-workspace-api): a bearer token per call,
 * JSON in and out, and the servers' error shapes turned into one ApiError.
 */

/** One problem with one field of a request body, e.g. `{field: "path", message: "must start with /"}`. */
export interface FieldProblem {
  /** Dotted path in the body ("errors.0.status"); "" when the problem is about the whole body. */
  field: string;
  message: string;
}

export class ApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
    /**
     * Problems per field, when the server listed them: the catalog's publish check
     * (`{detail: [{field, message}]}`) or FastAPI's own body validation (`{detail: [{loc, msg}]}`).
     * Empty for other errors.
     */
    readonly problems: FieldProblem[] = [],
  ) {
    super(message);
    this.name = "ApiError";
  }
}

/** Where FastAPI found the problem: `["body", "errors", 0, "status"]` -> "errors.0.status". */
function fieldOf(loc: unknown[]): string {
  const parts = loc.map(String);
  if (["body", "path", "query", "header"].includes(parts[0])) parts.shift();
  return parts.join(".");
}

/** Pydantic starts a validator's message with this; users read the rest. */
const VALUE_ERROR = "Value error, ";

function problemsOf(detail: unknown): FieldProblem[] {
  if (!Array.isArray(detail)) return [];
  const problems: FieldProblem[] = [];
  for (const item of detail) {
    if (!item || typeof item !== "object") continue;
    const { field, message, loc, msg } = item as Record<string, unknown>;
    if (typeof message === "string") problems.push({ field: typeof field === "string" ? field : "", message });
    else if (typeof msg === "string") {
      // A problem with the whole body (loc ["body"]) has no field: its message names the place itself.
      problems.push({ field: Array.isArray(loc) ? fieldOf(loc) : "", message: msg.startsWith(VALUE_ERROR) ? msg.slice(VALUE_ERROR.length) : msg });
    }
  }
  return problems;
}

function summary(problems: FieldProblem[]): string {
  const [first] = problems;
  const text = first.field ? `${first.field}: ${first.message}` : first.message;
  return problems.length === 1 ? text : `${text} (and ${problems.length - 1} more)`;
}

/**
 * The server's error: `detail` when it is a string (FastAPI errors), a list of problems when it is
 * one of the two list shapes, else the status line.
 */
export async function errorFromResponse(response: Response): Promise<ApiError> {
  try {
    const body = (await response.json()) as { detail?: unknown };
    if (typeof body.detail === "string" && body.detail) return new ApiError(response.status, body.detail);
    const problems = problemsOf(body.detail);
    if (problems.length > 0) return new ApiError(response.status, summary(problems), problems);
  } catch {
    // Not JSON.
  }
  return new ApiError(response.status, `${response.status} ${response.statusText}`.trim());
}

/**
 * Calls `url` with the bearer token from `getAccessToken` (none when it gives undefined) and reads
 * the JSON answer. 204 resolves to undefined; an error status throws an ApiError.
 */
export async function apiFetch<T>(
  url: string,
  getAccessToken: () => Promise<string | undefined>,
  init: RequestInit = {},
): Promise<T> {
  const token = await getAccessToken();
  const headers = new Headers(init.headers);
  headers.set("Accept", "application/json");
  if (token) headers.set("Authorization", `Bearer ${token}`);
  const response = await fetch(url, { ...init, headers });
  if (!response.ok) throw await errorFromResponse(response);
  if (response.status === 204) return undefined as T;
  return (await response.json()) as T;
}
