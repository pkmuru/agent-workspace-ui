import { Text } from "@mantine/core";
import { useClipboard } from "@mantine/hooks";
import { IconCheck, IconCopy, IconDownload } from "@tabler/icons-react";
import { DataTable, type DataTableColumn, type DataTableSortStatus } from "mantine-datatable";
import { type ReactNode, memo, useMemo, useState } from "react";
import { BlockAction, BlockFrame } from "@/features/rich-content/BlockFrame";
import type { Cell, Row } from "@/features/rich-content/blockSchema";
import { downloadText } from "@/features/rich-content/download";
import { fileBaseName, toCsv, toTsv } from "./csv";
import { type ColumnType, columnType, sortRows } from "./sortRows";

export interface TableColumn {
  key: string;
  label?: string;
  type?: ColumnType;
}

interface TableRecord {
  /** The row's place in the data as it came. */
  index: number;
  row: Row;
}

const PAGE_SIZE = 25;
const PAGE_SIZES = [10, 25, 50, 100];
/** No column: the rows are in the order they came. */
const UNSORTED: DataTableSortStatus<TableRecord> = { columnAccessor: "", direction: "asc" };

/** One column per key of the rows, in the order the keys first appear. */
function columnsFromRows(rows: readonly Row[]): TableColumn[] {
  const keys = new Set<string>();
  for (const row of rows) for (const key of Object.keys(row)) keys.add(key);
  return [...keys].map((key) => ({ key }));
}

const cellText = (value: Cell | undefined) => (value === null || value === undefined ? "" : String(value));

/**
 * A table the user can work with: click a header to sort, page through the rows, copy
 * them (pastes into Excel) or download them as CSV. Copy and download take every row,
 * in the order shown.
 */
export const DataTableBlock = memo(function DataTableBlock({ title, columns: given, rows, display, moreActions }: {
  title?: string;
  /** Left out: taken from the keys of the rows. */
  columns?: readonly TableColumn[];
  rows: readonly Row[];
  /** What a cell shows when it is more than its text (a markdown table keeps its links and bold). */
  display?: (rowIndex: number, key: string) => ReactNode;
  /** Actions shown before the table's own (a chart's "Show chart"). */
  moreActions?: ReactNode;
}) {
  const [sort, setSort] = useState(UNSORTED);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(PAGE_SIZE);
  const clipboard = useClipboard({ timeout: 1500 });

  const columns = useMemo(
    () =>
      (given ?? columnsFromRows(rows)).map((column) => ({
        key: column.key,
        label: column.label ?? column.key,
        type: column.type ?? columnType(rows, column.key),
      })),
    [given, rows],
  );

  const sorted = useMemo(() => {
    const column = columns[Number(sort.columnAccessor.slice(1))];
    return sort.columnAccessor && column ? sortRows(rows, column.key, column.type, sort.direction) : rows;
  }, [rows, columns, sort]);

  const paged = rows.length > PAGE_SIZE;
  const lastPage = Math.max(1, Math.ceil(rows.length / pageSize));
  const shownPage = Math.min(page, lastPage);

  const records = useMemo(() => {
    const indexOf = new Map(rows.map((row, index) => [row, index]));
    const visible = paged ? sorted.slice((shownPage - 1) * pageSize, shownPage * pageSize) : sorted;
    return visible.map((row): TableRecord => ({ index: indexOf.get(row) ?? 0, row }));
  }, [rows, sorted, paged, shownPage, pageSize]);

  const tableColumns = useMemo(
    () =>
      // The accessor is the column's place, not its key: the table reads a "." in an accessor as a path.
      columns.map((column, at): DataTableColumn<TableRecord> => ({
        accessor: `c${at}`,
        title: column.label,
        sortable: true,
        textAlign: column.type === "number" ? "right" : "left",
        render: (record) => display?.(record.index, column.key) ?? cellText(record.row[column.key]),
      })),
    [columns, display],
  );

  const paging = paged
    ? {
        page: shownPage,
        onPageChange: setPage,
        totalRecords: rows.length,
        recordsPerPage: pageSize,
        recordsPerPageOptions: PAGE_SIZES,
        onRecordsPerPageChange: (size: number) => {
          setPageSize(size);
          setPage(1);
        },
      }
    : {};

  return (
    <BlockFrame
      title={title}
      actions={
        <>
          <Text size="xs" c="dimmed" mr={4} style={{ whiteSpace: "nowrap" }}>
            {rows.length.toLocaleString()} {rows.length === 1 ? "row" : "rows"}
          </Text>
          {moreActions}
          <BlockAction
            label={clipboard.copied ? "Copied" : "Copy (pastes into Excel)"}
            icon={clipboard.copied ? IconCheck : IconCopy}
            onClick={() => clipboard.copy(toTsv(columns, sorted))}
          />
          <BlockAction
            label="Download CSV"
            icon={IconDownload}
            onClick={() => downloadText(`${fileBaseName(title, "table")}.csv`, toCsv(columns, sorted), "text/csv;charset=utf-8")}
          />
        </>
      }
    >
      <DataTable<TableRecord>
        idAccessor="index"
        records={records}
        columns={tableColumns}
        sortStatus={sort}
        onSortStatusChange={(next) => {
          setSort(next);
          setPage(1);
        }}
        withTableBorder
        borderRadius="sm"
        striped
        highlightOnHover
        fz="sm"
        verticalSpacing="xs"
        minHeight={rows.length === 0 ? 120 : undefined}
        noRecordsText="No rows"
        {...paging}
      />
    </BlockFrame>
  );
});
