import { describe, expect, it } from "vitest";
import { insertSlash, openedSlash, replaceSlashQuery, slashQueryAt } from "./slashQuery";

describe("slashQueryAt", () => {
  it("finds a / at the start of the text and after a space", () => {
    expect(slashQueryAt("/", 1)).toEqual({ start: 0, end: 1, query: "" });
    expect(slashQueryAt("/cont", 5)).toEqual({ start: 0, end: 5, query: "cont" });
    expect(slashQueryAt("Email /jan", 10)).toEqual({ start: 6, end: 10, query: "jan" });
    expect(slashQueryAt("Line one\n/jan", 13)).toEqual({ start: 9, end: 13, query: "jan" });
  });

  it("ignores a / inside a word, a URL, or one followed by a space", () => {
    expect(slashQueryAt("and/or", 6)).toBeNull();
    expect(slashQueryAt("see https://example.com/a", 25)).toBeNull();
    expect(slashQueryAt("/jan meier", 10)).toBeNull();
    expect(slashQueryAt("no slash", 8)).toBeNull();
  });

  it("reads only up to the caret in the middle of the text", () => {
    const text = "Email /jan the Q3 summary";
    expect(slashQueryAt(text, 10)).toEqual({ start: 6, end: 10, query: "jan" });
    expect(slashQueryAt(text, 8)).toEqual({ start: 6, end: 8, query: "j" });
    expect(slashQueryAt(text, 14)).toBeNull();
  });
});

describe("openedSlash", () => {
  it("opens for one typed /, not for and/or or a paste", () => {
    expect(openedSlash("Email ", "Email /", 7, false)).toEqual({ start: 6, end: 7, query: "" });
    expect(openedSlash("", "/", 1, false)).toEqual({ start: 0, end: 1, query: "" });
    expect(openedSlash("and", "and/", 4, false)).toBeNull();
    expect(openedSlash("", "/", 1, true)).toBeNull();
    expect(openedSlash("", "/x", 2, false)).toBeNull();
  });
});

describe('"@"', () => {
  it("follows the same rules, so an email address doesn't open it", () => {
    expect(slashQueryAt("Ask @hr", 7, "@")).toEqual({ start: 4, end: 7, query: "hr" });
    expect(slashQueryAt("mail jane@example.com", 21, "@")).toBeNull();
    expect(slashQueryAt("Ask /hr", 7, "@")).toBeNull();
    expect(openedSlash("Ask ", "Ask @", 5, false, "@")).toEqual({ start: 4, end: 5, query: "" });
    expect(openedSlash("jane", "jane@", 5, false, "@")).toBeNull();
    expect(openedSlash("Ask ", "Ask /", 5, false, "@")).toBeNull();
    expect(insertSlash("Ask", 3, "@")).toEqual({ text: "Ask @", caret: 5 });
  });
});

describe("replaceSlashQuery", () => {
  it("puts a name in place of the query, with a space, and the caret after it", () => {
    const query = slashQueryAt("Email /jan", 10)!;
    expect(replaceSlashQuery("Email /jan", query, "Jane Smith")).toEqual({ text: "Email Jane Smith ", caret: 17 });
    const middle = slashQueryAt("Email /jan the Q3 summary", 10)!;
    expect(replaceSlashQuery("Email /jan the Q3 summary", middle, "Jane Smith")).toEqual({ text: "Email Jane Smith the Q3 summary", caret: 16 });
  });

  it("removes the query and closes up the space it leaves", () => {
    expect(replaceSlashQuery("/cont", slashQueryAt("/cont", 5)!, "")).toEqual({ text: "", caret: 0 });
    const text = "Please /cont check this";
    expect(replaceSlashQuery(text, slashQueryAt(text, 12)!, "")).toEqual({ text: "Please check this", caret: 7 });
  });
});

describe("insertSlash", () => {
  it("adds a / at the caret, after a space if needed", () => {
    expect(insertSlash("", 0)).toEqual({ text: "/", caret: 1 });
    expect(insertSlash("Email ", 6)).toEqual({ text: "Email /", caret: 7 });
    expect(insertSlash("Email", 5)).toEqual({ text: "Email /", caret: 7 });
  });
});
