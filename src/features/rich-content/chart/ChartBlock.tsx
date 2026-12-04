import { AreaChart, BarChart, DonutChart, LineChart, PieChart } from "@mantine/charts";
import { ColorSwatch, Group, Stack, Text, useComputedColorScheme } from "@mantine/core";
import { IconChartBar, IconTable } from "@tabler/icons-react";
import { Suspense, memo, useMemo, useState } from "react";
import { BlockAction, BlockFrame } from "@/features/rich-content/BlockFrame";
import type { ChartBlock as ChartBlockData } from "@/features/rich-content/blockSchema";
import { BlockFallback, LazyDataTable } from "@/features/rich-content/lazyBlocks";
import { SERIES_COLORS, pointsOf, seriesOf, slicesOf } from "./chartData";

const HEIGHT = 280;
const PIE_SIZE = 220;
const formatValue = (value: number) => value.toLocaleString();

/** The slices of a pie by name, since a pie has no axis to read them from. */
function SliceLegend({ slices }: { slices: { name: string; value: number; color: string }[] }) {
  const total = slices.reduce((sum, slice) => sum + slice.value, 0);
  return (
    <Stack gap={4}>
      {slices.map((slice) => (
        <Group key={slice.name} gap={6} wrap="nowrap">
          <ColorSwatch color={slice.color} size={10} withShadow={false} />
          <Text size="xs">{slice.name}</Text>
          <Text size="xs" c="dimmed">
            {formatValue(slice.value)} ({total > 0 ? Math.round((slice.value / total) * 100) : 0}%)
          </Text>
        </Group>
      ))}
    </Stack>
  );
}

/**
 * A chart from rows: bars, lines or areas over the categories of `x`, or the shares of
 * a pie. "Show data" swaps it for the same rows as a table (to read exact values, copy
 * or download them).
 */
export const ChartBlock = memo(function ChartBlock({ block }: { block: ChartBlockData }) {
  const [showData, setShowData] = useState(false);
  const colors = SERIES_COLORS[useComputedColorScheme("light")];
  const { series, dropped } = useMemo(() => seriesOf(block), [block]);
  const pie = block.kind === "pie" || block.kind === "donut";

  const toggle = (
    <BlockAction
      label={showData ? "Show chart" : "Show data"}
      icon={showData ? IconChartBar : IconTable}
      onClick={() => setShowData((shown) => !shown)}
      active={showData}
    />
  );

  const tableColumns = useMemo(
    () => [{ key: block.x }, ...block.series.map((s) => ({ key: s.key, label: s.label, type: "number" as const }))],
    [block],
  );
  const points = useMemo(() => (pie ? [] : pointsOf(block.data, block.x, series)), [block, pie, series]);
  const slices = useMemo(
    () => (pie ? slicesOf(block.data, block.x, series[0].key).map((slice, at) => ({ ...slice, color: colors[at] })) : []),
    [block, pie, series, colors],
  );

  if (showData) {
    return (
      <Suspense fallback={<BlockFallback height={HEIGHT} />}>
        <LazyDataTable title={block.title} columns={tableColumns} rows={block.data} moreActions={toggle} />
      </Suspense>
    );
  }

  const chartSeries = series.map((s, at) => ({ name: s.key, label: s.label, color: colors[at] }));
  const common = {
    h: HEIGHT,
    data: points,
    dataKey: block.x,
    series: chartSeries,
    // One series is named by the title; more need the legend to tell them apart.
    withLegend: series.length > 1,
    valueFormatter: formatValue,
  };
  const empty = pie ? slices.length === 0 : points.length === 0;

  return (
    <BlockFrame title={block.title} actions={toggle}>
      {empty ? (
        <Text size="sm" c="dimmed">
          No data to draw.
        </Text>
      ) : pie ? (
        <Group gap="lg" align="center">
          {block.kind === "pie" ? (
            <PieChart data={slices} size={PIE_SIZE} strokeWidth={2} withTooltip tooltipDataSource="segment" valueFormatter={formatValue} />
          ) : (
            <DonutChart data={slices} size={PIE_SIZE} thickness={28} strokeWidth={2} withTooltip tooltipDataSource="segment" valueFormatter={formatValue} />
          )}
          <SliceLegend slices={slices} />
        </Group>
      ) : block.kind === "bar" ? (
        <BarChart {...common} type={block.stacked ? "stacked" : "default"} barProps={block.stacked ? undefined : { radius: [4, 4, 0, 0] }} />
      ) : block.kind === "line" ? (
        <LineChart {...common} curveType="linear" strokeWidth={2} />
      ) : (
        <AreaChart {...common} type={block.stacked ? "stacked" : "default"} curveType="linear" strokeWidth={2} />
      )}
      {dropped > 0 && (
        <Text size="xs" c="dimmed">
          Showing the first {series.length} of {series.length + dropped} series. "Show data" has them all.
        </Text>
      )}
    </BlockFrame>
  );
});
