import * as jmespath from "jmespath";

/*
 * JMESPath in the browser (jmespath.js, the reference implementation; the API and the MCP
 * server use the Python one). Used to check `select` while typing and for "Try select".
 */

const lib = jmespath as unknown as {
  compile: (expression: string) => unknown;
  search: (data: unknown, expression: string) => unknown;
};

/** null when the expression compiles, else the parser's message. */
export function compileJmesPath(expression: string): string | null {
  try {
    lib.compile(expression);
    return null;
  } catch (error) {
    return error instanceof Error ? error.message : String(error);
  }
}

export type SelectResult = { ok: true; value: unknown } | { ok: false; error: string };

/** The expression applied to data, as the MCP server does after a call (`jmespath.search`). */
export function searchJmesPath(data: unknown, expression: string): SelectResult {
  try {
    return { ok: true, value: lib.search(data, expression) ?? null };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : String(error) };
  }
}
