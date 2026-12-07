import { createContext } from "react";

/** An HTML document of an answer, as its card opens it. */
export interface HtmlDocument {
  source: string;
  title: string;
}

/** The chat's preview panel, as a document's card sees it. */
export interface DocumentPreview {
  /** Shows the document beside the conversation (or over it, where there is no room). */
  open: (doc: HtmlDocument) => void;
  /** The source of the document open in the panel, or null: its card is marked. */
  shown: string | null;
  /** The agent is answering: a document without its closing fence is still being written. */
  writing: boolean;
}

/**
 * Given by the chat. Without it (a skill's preview) a card opens its document in a dialog.
 * Keep the value's identity while nothing changes: every card in the transcript reads it.
 */
export const DocumentPreviewContext = createContext<DocumentPreview | null>(null);
