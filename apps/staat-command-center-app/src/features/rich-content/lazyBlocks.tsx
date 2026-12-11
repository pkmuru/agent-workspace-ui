import { Skeleton } from "@mantine/core";
import { lazy } from "react";

/**
 * The blocks that bring a library with them (mantine-datatable, Recharts). Loaded when
 * the first result needs one, so the chat itself stays small. Render them in a
 * `Suspense`; `BlockFallback` holds the place meanwhile.
 */
export const LazyDataTable = lazy(() => import("@/features/rich-content/table/DataTableBlock").then((m) => ({ default: m.DataTableBlock })));
export const LazyChart = lazy(() => import("@/features/rich-content/chart/ChartBlock").then((m) => ({ default: m.ChartBlock })));

export function BlockFallback({ height = 160 }: { height?: number }) {
  return <Skeleton height={height} radius="sm" />;
}
