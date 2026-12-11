import { theme } from "@staat-app/brand/theme";
import type { MermaidConfig } from "mermaid";
import { SERIES_COLORS } from "@/features/rich-content/chart/chartData";

/*
 * How a diagram looks: the app's own type and greys, with colour kept for what it means.
 * A step is a white card (it comes forward under the pointer), a decision is amber, and
 * the parties of a sequence are ink.
 * Mermaid's stock theme (lilac boxes, yellow notes) is not used.
 */
const INK = "#1c1c1c";
const TEXT_2 = "#5c5a54";
const LINE = "#73706a";
const BORDER = "#b0ada7";
const HAIRLINE = "#dddbd7";
const SOFT = "#f3f2f0";
const SOFTER = "#fafaf9";
const WHITE = "#ffffff";
const AMBER = "#f2a600";
const AMBER_SOFT = "#fff6dc";
const BLUE = "#257de0";
const BLUE_SOFT = "#e6f0fc";
const RED = "#e60000";

const font = theme.fontFamily ?? "system-ui, sans-serif";
const pie = Object.fromEntries(SERIES_COLORS.light.map((color, at) => [`pie${at + 1}`, color]));

const light = {
  fontFamily: font,
  fontSize: "14px",
  background: WHITE,
  textColor: INK,
  titleColor: INK,
  // Flowcharts, states, classes: a node is a white card with a grey edge.
  primaryColor: WHITE,
  primaryTextColor: INK,
  primaryBorderColor: BORDER,
  secondaryColor: SOFT,
  secondaryTextColor: INK,
  secondaryBorderColor: HAIRLINE,
  tertiaryColor: SOFTER,
  tertiaryTextColor: INK,
  tertiaryBorderColor: HAIRLINE,
  mainBkg: WHITE,
  nodeBorder: BORDER,
  nodeTextColor: INK,
  lineColor: LINE,
  defaultLinkColor: LINE,
  edgeLabelBackground: WHITE,
  clusterBkg: SOFT,
  clusterBorder: HAIRLINE,
  labelBackgroundColor: WHITE,
  // Sequence diagrams: the parties in ink, what passes between them in grey.
  actorBkg: INK,
  actorBorder: INK,
  actorTextColor: WHITE,
  actorLineColor: BORDER,
  signalColor: LINE,
  signalTextColor: INK,
  labelBoxBkgColor: SOFT,
  labelBoxBorderColor: HAIRLINE,
  labelTextColor: INK,
  loopTextColor: TEXT_2,
  noteBkgColor: AMBER_SOFT,
  noteBorderColor: AMBER,
  noteTextColor: INK,
  activationBkgColor: SOFT,
  activationBorderColor: BORDER,
  sequenceNumberColor: WHITE,
  // Gantt: a task is blue, a done one grey, a critical one red.
  sectionBkgColor: SOFTER,
  altSectionBkgColor: WHITE,
  sectionBkgColor2: SOFTER,
  gridColor: HAIRLINE,
  taskBkgColor: BLUE,
  taskBorderColor: BLUE,
  taskTextColor: WHITE,
  taskTextLightColor: WHITE,
  taskTextDarkColor: INK,
  taskTextOutsideColor: INK,
  activeTaskBkgColor: BLUE_SOFT,
  activeTaskBorderColor: BLUE,
  doneTaskBkgColor: HAIRLINE,
  doneTaskBorderColor: BORDER,
  critBkgColor: RED,
  critBorderColor: RED,
  todayLineColor: RED,
  // Entity-relationship: plain rows under a soft header.
  attributeBackgroundColorOdd: WHITE,
  attributeBackgroundColorEven: SOFTER,
  // An xychart that mermaid still draws (bars with a line over them) wears the chart colours too.
  xyChart: {
    backgroundColor: "transparent",
    titleColor: INK,
    xAxisTitleColor: TEXT_2,
    xAxisLabelColor: TEXT_2,
    xAxisTickColor: HAIRLINE,
    xAxisLineColor: BORDER,
    yAxisTitleColor: TEXT_2,
    yAxisLabelColor: TEXT_2,
    yAxisTickColor: HAIRLINE,
    yAxisLineColor: BORDER,
    plotColorPalette: SERIES_COLORS.light.join(","),
  },
  // Pies wear the chart colours.
  ...pie,
  pieStrokeColor: WHITE,
  pieStrokeWidth: "2px",
  pieOuterStrokeColor: HAIRLINE,
  pieOuterStrokeWidth: "1px",
  pieOpacity: "1",
  pieTitleTextColor: INK,
  pieSectionTextColor: WHITE,
  pieLegendTextColor: INK,
};

/* What the variables cannot say: corners, weights, a soft shadow under each card, and colour by shape. */
const css = `
  .node rect, .node polygon, .node circle, .node ellipse, .node path, .statediagram-state rect.basic, g.classGroup rect, .entityBox {
    stroke-width: 1.25px;
  }
  .node rect.label-container, .statediagram-state rect.basic { rx: 8px; ry: 8px; }
  .node .label-container, .statediagram-state .basic, rect.actor, .entityBox, g.classGroup rect {
    filter: drop-shadow(0 1px 2px rgba(28, 28, 28, 0.12));
  }
  .node polygon.label-container:not(.outer-path) { fill: ${AMBER_SOFT}; stroke: ${AMBER}; }
  .nodeLabel, .node .label text { font-weight: 500; }
  .node .label-container, .statediagram-state .basic, rect.actor, .entityBox, .task {
    transition: stroke 120ms ease, stroke-width 120ms ease, filter 120ms ease;
  }
  .node:hover .label-container, .statediagram-state:hover .basic, .entityBox:hover {
    stroke: ${INK};
    stroke-width: 2px;
    filter: drop-shadow(0 3px 8px rgba(28, 28, 28, 0.2));
  }
  .task:hover { filter: brightness(1.08) drop-shadow(0 2px 4px rgba(28, 28, 28, 0.25)); }
  .edgePaths path.flowchart-link, .transition, .relationshipLine { stroke-width: 1.5px; }
  .edgeLabel, .edgeLabel p, .edgeLabel text, .edgeLabel tspan { fill: ${TEXT_2}; color: ${TEXT_2}; font-size: 12px; }
  .cluster rect { rx: 10px; ry: 10px; stroke-dasharray: 4 3; }
  .cluster-label text, .cluster-label span, .cluster-label tspan { fill: ${TEXT_2}; color: ${TEXT_2}; font-size: 12px; font-weight: 700; }
  rect.actor { rx: 8px; ry: 8px; }
  text.actor > tspan { font-weight: 700; }
  .messageText { font-size: 13px; }
  .messageLine0, .messageLine1 { stroke-width: 1.5px; }
  .note { rx: 6px; ry: 6px; stroke-width: 1px; }
  .noteText, .noteText > tspan { font-size: 12px; }
  .task { rx: 4px; ry: 4px; }
  .sectionTitle, .titleText { font-weight: 700; }
  .grid .tick line { stroke: ${HAIRLINE}; }
  .grid .tick text { fill: ${TEXT_2}; }
  .entityBox { rx: 6px; ry: 6px; }
  .pieTitleText { font-weight: 700; font-size: 15px; }
`;

/** The mermaid settings of every diagram. "strict" escapes the text in the source and drops its click handlers: the source comes from a model or a tool. */
export function diagramConfig(dark: boolean): MermaidConfig {
  return {
    startOnLoad: false,
    securityLevel: "strict",
    suppressErrorRendering: true,
    fontFamily: font,
    // Labels as SVG text, not HTML: the picture can then be saved as PNG and opens in other tools.
    htmlLabels: false,
    flowchart: { htmlLabels: false, curve: "basis", nodeSpacing: 36, rankSpacing: 44, padding: 14, diagramPadding: 12 },
    sequence: { actorMargin: 56, messageMargin: 34, boxMargin: 8, noteMargin: 10, mirrorActors: false, useMaxWidth: true },
    gantt: { barHeight: 22, barGap: 6, topPadding: 44, fontSize: 12, sectionFontSize: 12 },
    er: { layoutDirection: "TB", entityPadding: 14 },
    // The dark scheme keeps mermaid's own dark theme, with the same type and spacing.
    ...(dark ? { theme: "dark", themeVariables: { fontFamily: font, fontSize: "14px" } } : { theme: "base", themeVariables: light, themeCSS: css }),
  };
}
