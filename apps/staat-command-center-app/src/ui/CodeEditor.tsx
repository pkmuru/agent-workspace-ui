import type { CompletionSource } from "@codemirror/autocomplete";
import { markdown } from "@codemirror/lang-markdown";
import { Compartment, EditorState } from "@codemirror/state";
import { EditorView } from "@codemirror/view";
import { basicSetup } from "codemirror";
import { type Ref, useEffect, useImperativeHandle, useRef } from "react";

/** What a parent can do with the editor through its ref. */
export interface CodeEditorHandle {
  /**
   * Inserts text at the selection (CodeMirror keeps it while the editor is not focused) and
   * focuses the editor. Never focused yet: at the end of the text.
   */
  insertText: (text: string) => void;
}

/** Colours and font from Mantine's CSS variables, so light and dark both work without a theme package. */
const mantineTheme = EditorView.theme({
  "&": {
    fontSize: "13px",
    color: "var(--mantine-color-text)",
    backgroundColor: "var(--mantine-color-default)",
    border: "1px solid var(--mantine-color-default-border)",
    borderRadius: "var(--mantine-radius-sm)",
  },
  "&.cm-focused": { outline: "2px solid var(--mantine-primary-color-filled)", outlineOffset: "-1px" },
  ".cm-scroller": { fontFamily: "var(--mantine-font-family-monospace)", lineHeight: "1.55" },
  ".cm-content": { caretColor: "var(--mantine-color-text)" },
  ".cm-gutters": {
    backgroundColor: "var(--mantine-color-default)",
    color: "var(--mantine-color-dimmed)",
    borderRight: "1px solid var(--mantine-color-default-border)",
  },
  ".cm-activeLine, .cm-activeLineGutter": { backgroundColor: "var(--mantine-color-default-hover)" },
});

/** A markdown editor (CodeMirror 6). The parent owns the text; `onChange` gets every edit. */
export function CodeEditor({ value, onChange, readOnly = false, minHeight = 240, ariaLabel, completions, ref }: {
  value: string;
  onChange: (value: string) => void;
  readOnly?: boolean;
  minHeight?: number;
  ariaLabel: string;
  /** Suggestions while typing, shown by basicSetup's autocompletion. */
  completions?: CompletionSource;
  ref?: Ref<CodeEditorHandle>;
}) {
  const host = useRef<HTMLDivElement>(null);
  const view = useRef<EditorView | null>(null);
  const editable = useRef(new Compartment());
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;
  const valueRef = useRef(value);
  valueRef.current = value;
  const completionsRef = useRef(completions);
  completionsRef.current = completions;
  const focusedOnce = useRef(false);
  /** Asks the latest `completions` prop, so a parent can pass a new one on every render. */
  const completionSource: CompletionSource = (context) => completionsRef.current?.(context) ?? null;

  useImperativeHandle(ref, () => ({
    insertText(text: string) {
      const current = view.current;
      if (!current) return;
      const end = current.state.doc.length;
      const { from, to } = focusedOnce.current ? current.state.selection.main : { from: end, to: end };
      current.dispatch({ changes: { from, to, insert: text }, selection: { anchor: from + text.length }, scrollIntoView: true, userEvent: "input" });
      current.focus();
    },
  }), []);

  // Created once; later changes come in through the effects below.
  useEffect(() => {
    const created = new EditorView({
      parent: host.current!,
      state: EditorState.create({
        doc: value,
        extensions: [
          basicSetup,
          markdown(),
          EditorView.lineWrapping,
          mantineTheme,
          EditorView.theme({ ".cm-content, .cm-gutter": { minHeight: `${minHeight}px` } }),
          EditorView.contentAttributes.of({ "aria-label": ariaLabel }),
          editable.current.of([EditorState.readOnly.of(readOnly), EditorView.editable.of(!readOnly)]),
          // As language data, basicSetup's autocompletion asks this source along with markdown's own.
          EditorState.languageData.of(() => [{ autocomplete: completionSource }]),
          EditorView.updateListener.of((update) => {
            if (update.focusChanged && update.view.hasFocus) focusedOnce.current = true;
            if (!update.docChanged) return;
            // Only the user's edits: text the parent put in is its value already.
            const text = update.state.doc.toString();
            if (text !== valueRef.current) onChangeRef.current(text);
          }),
        ],
      }),
    });
    view.current = created;
    return () => {
      created.destroy();
      view.current = null;
    };
  }, []);

  // A change from outside (another file, a restore): replace the text only if it differs.
  useEffect(() => {
    const current = view.current;
    if (current && current.state.doc.toString() !== value) {
      current.dispatch({ changes: { from: 0, to: current.state.doc.length, insert: value } });
    }
  }, [value]);

  useEffect(() => {
    view.current?.dispatch({
      effects: editable.current.reconfigure([EditorState.readOnly.of(readOnly), EditorView.editable.of(!readOnly)]),
    });
  }, [readOnly]);

  return <div ref={host} />;
}
