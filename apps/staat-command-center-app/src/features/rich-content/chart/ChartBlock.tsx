import { Text, useComputedColorScheme } from "@mantine/core";
import { IconChartAreaLine, IconChartBar, IconChartLine, IconTable } from "@tabler/icons-react";
import { Suspense, memo, useMemo, useState } from "react";
import { BlockAction, BlockFrame } from "@/features/rich-content/BlockFrame";
import type { ChartBlock as ChartBlockData } from "@/features/rich-content/blockSchema";
import { BlockFallback, LazyDataTable } from "@/features/rich-content/lazyBlocks";
import { CartesianChart, type CartesianKind } from "./CartesianChart";
import classes from "./chart.module.css";
import { SERIES_COLORS, pointsOf, seriesOf, slicesOf } from "./chartData";
import { ChartLegend } from "./ChartLegend";
import { ShareChart } from "./ShareChart";

const HEIGHT = 280;

/** The ways to draw the same rows over an axis; the reader may switch between them. */
const KINDS = [
  { kind: "bar", label: "Bars", icon: IconChartBar },
  { kind: "line", label: "Lines", icon: IconChartLine },
  { kind: "area", label: "Areas", icon: IconChartAreaLine },
] as const;

/**
 * A chart from rows: bars, lines or areas over the categories of `x`, or the shares of
 * a pie. The reader can switch between bars, lines and areas, point at the chart for the
 * values, and pick out or hide a series in the legend. "Show data" swaps the chart for
 * the same rows as a table (to read exact values, copy or download them).
 */
export const ChartBlock = memo(function ChartBlock({ block }: { block: ChartBlockData }) {
  const [showData, setShowData] = useState(false);
  const pie = block.kind === "pie" || block.kind === "donut";
  const [kind, setKind] = useState<CartesianKind>(pie ? "bar" : (block.kind as CartesianKind));
  const [hidden, setHidden] = useState<ReadonlySet<string>>(() => new Set());
  const [focus, setFocus] = useState<string | null>(null);
  const colors = SERIES_COLORS[useComputedColorScheme("light")];
  const { series: named, dropped } = useMemo(() => seriesOf(block), [block]);
  // A series keeps its colour whichever others are hidden.
  const series = useMemo(() => named.map((s, at) => ({ ...s, color: colors[at] })), [named, colors]);
  const visible = useMemo(() => series.filter((s) => !hidden.has(s.key)), [series, hidden]);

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
  const points = useMemo(() => (pie ? [] : pointsOf(block.data, block.x, named)), [block, pie, named]);
  const slices = useMemo(
    () => (pie ? slicesOf(block.data, block.x, named[0].key).map((slice, at) => ({ ...slice, color: colors[at] })) : []),
    [block, pie, named, colors],
  );

  if (showData) {
    return (
      <Suspense fallback={<BlockFallback height={HEIGHT} />}>
        <LazyDataTable title={block.title} columns={tableColumns} rows={block.data} moreActions={toggle} />
      </Suspense>
    );
  }

  const empty = pie ? slices.length === 0 : points.length === 0;
  const toggleSeries = (key: string) => {
    setFocus(null);
    setHidden((current) => {
      const next = new Set(current);
      if (!next.delete(key)) next.add(key);
      // The last series stays: a chart of nothing answers nothing.
      return next.size < series.length ? next : current;
    });
  };

  const actions = (
    <>
      {!pie && !empty && KINDS.map((k) => <BlockAction key={k.kind} label={k.label} icon={k.icon} onClick={() => setKind(k.kind)} active={kind === k.kind} />)}
      {toggle}
    </>
  );

  return (
    <BlockFrame title={block.title} actions={actions}>
      {empty ? (
        <Text size="sm" c="dimmed">
          No data to draw.
        </Text>
      ) : (
        <div className={classes.chart}>
          {pie ? (
            <ShareChart slices={slices} donut={block.kind === "donut"} />
          ) : (
            <>
              {/* One series is named by the title; more need the legend to tell them apart. */}
              {series.length > 1 && (
                <ChartLegend series={series} shape={kind === "line" ? "line" : "block"} hidden={hidden} focus={focus} onFocus={setFocus} onToggle={toggleSeries} />
              )}
              <CartesianChart kind={kind} stacked={block.stacked ?? false} height={HEIGHT} x={block.x} points={points} series={visible} focus={focus} onFocus={setFocus} />
            </>
          )}
        </div>
      )}
      {dropped > 0 && (
        <Text size="xs" c="dimmed">
          Showing the first {series.length} of {series.length + dropped} series. "Show data" has them all.
        </Text>
      )}
    </BlockFrame>
  );
});
