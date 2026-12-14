import { Children, type ReactElement, type ReactNode, Suspense, isValidElement, useCallback, useMemo } from "react";
import type { Components } from "react-markdown";
import type { Row } from "@/features/rich-content/blockSchema";
import { LazyDataTable } from "@/features/rich-content/lazyBlocks";
import { textContent } from "@/ui/Markdown";

/** A node of the markdown syntax tree (hast), as far as a table needs it. */
interface TreeNode {
  type?: string;
  tagName?: string;
  children?: TreeNode[];
}

const elementsOf = (node: TreeNode | undefined, tag: string) =>
  (node?.children ?? []).filter((child) => child.type === "element" && child.tagName === tag);

/** The table's text: the header labels, and each body row keyed by its column's place ("c0", "c1", ...). */
export function readMarkdownTable(node: TreeNode | undefined): { columns: { key: string; label: string }[]; rows: Row[] } {
  const header = elementsOf(elementsOf(node, "thead")[0], "tr")[0];
  const columns = elementsOf(header, "th").map((th, at) => ({ key: `c${at}`, label: textContent(th).trim() }));
  const rows = elementsOf(elementsOf(node, "tbody")[0], "tr").map((tr): Row => {
    const cells = elementsOf(tr, "td");
    return Object.fromEntries(columns.map((column, at) => [column.key, cells[at] ? textContent(cells[at]).trim() : ""]));
  });
  return { columns, rows };
}

type WithChildren = ReactElement<{ children?: ReactNode }>;

const childrenOfType = (node: ReactNode, type: string) =>
  Children.toArray(node).filter((child): child is WithChildren => isValidElement(child) && child.type === type);

/**
 * A markdown table in an answer, as a table the user can sort, copy and download.
 * Sorting and export use each cell's text; the cells show what the markdown rendered
 * (links, bold). The plain table shows until the table code has loaded.
 */
export const MarkdownTable: NonNullable<Components["table"]> = ({ node, children }) => {
  const { columns, rows } = useMemo(() => readMarkdownTable(node as TreeNode | undefined), [node]);
  const cells = useMemo(
    () => childrenOfType(childrenOfType(children, "tbody")[0]?.props.children, "tr").map((tr) => childrenOfType(tr.props.children, "td").map((td) => td.props.children)),
    [children],
  );
  const display = useCallback((rowIndex: number, key: string) => cells[rowIndex]?.[Number(key.slice(1))], [cells]);

  const plain = <table>{children}</table>;
  if (columns.length === 0) return plain;
  return (
    <Suspense fallback={plain}>
      <LazyDataTable columns={columns} rows={rows} display={display} />
    </Suspense>
  );
};
