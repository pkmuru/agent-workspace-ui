/*
 * Logging for every app: each line names its app. Records go to the console and to the sinks an
 * app adds at start (for example Application Insights).
 *
 * Never log tokens or personal data: a record may leave the browser.
 */

export type LogLevel = "debug" | "info" | "warn" | "error";

export interface LogRecord {
  /** Who wrote it, e.g. "staat-command-center-app". */
  app: string;
  level: LogLevel;
  message: string;
  /** What helps to understand it: an error, ids. */
  data?: unknown;
}

export type LogSink = (record: LogRecord) => void;

export interface Logger {
  debug(message: string, data?: unknown): void;
  info(message: string, data?: unknown): void;
  warn(message: string, data?: unknown): void;
  error(message: string, data?: unknown): void;
}

const sinks: LogSink[] = [];

/** Sends every logger's records to `sink` too, besides the console. Call it once, at start. */
export function addLogSink(sink: LogSink): void {
  sinks.push(sink);
}

/** A logger whose lines start with `[app]`. */
export function createLogger(app: string): Logger {
  const write = (level: LogLevel) => (message: string, data?: unknown) => {
    const line = `[${app}] ${message}`;
    if (data === undefined) console[level](line);
    else console[level](line, data);
    for (const sink of sinks) sink({ app, level, message, data });
  };
  return { debug: write("debug"), info: write("info"), warn: write("warn"), error: write("error") };
}
