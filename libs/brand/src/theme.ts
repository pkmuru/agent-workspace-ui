import { Anchor, type MantineColorsTuple, type VariantColorsResolver, createTheme, defaultVariantColorsResolver, parseThemeColor } from "@mantine/core";

/*
 * UBS look. All brand colours are defined here; hex values are a close approximation of
 * the UBS palette, not taken from the brand guide. Correct them in this file only.
 */

/** UBS red (shade 6 = #E60000). Also replaces Mantine's red, so errors use it too. */
const ubsRed: MantineColorsTuple = [
  "#fff0f0", "#ffdcdc", "#ffb3b3", "#ff8585", "#fb5a5a", "#f52f2f", "#e60000", "#c50000", "#a30000", "#7f0000",
];

/**
 * Warm neutral greys in place of Mantine's cool grey (borders, dimmed text, fills). Shades 0-4
 * (hover and code fills, soft fills, borders) are kept light so the pages read as white, not grey.
 */
const ubsGray: MantineColorsTuple = [
  "#fafaf9", "#f3f2f0", "#e9e8e5", "#dddbd7", "#cdcac5", "#9d9a93", "#73706a", "#5c5a54", "#45433f", "#2e2d2a",
];

/**
 * Near-black primary: buttons, the send / stop control and active items are dark, as in
 * UBS applications; red stays an accent. Shade 6 is the light-scheme fill, shade 1 the dark one.
 */
const ink: MantineColorsTuple = [
  "#f6f6f5", "#e8e7e5", "#cfcdc9", "#b0ada7", "#8e8b84", "#6e6b65", "#1c1c1c", "#3a3936", "#2a2a28", "#121212",
];

/**
 * The primary fill is near-black in the light scheme and near-white in the dark one.
 * Mantine picks filled text colour once, from the light shade; use the per-scheme
 * contrast colour instead so dark-scheme buttons get dark text.
 */
const variantColorResolver: VariantColorsResolver = (input) => {
  const colors = defaultVariantColorsResolver(input);
  const { color } = parseThemeColor({ color: input.color || input.theme.primaryColor, theme: input.theme });
  if (color === "ink" && (input.variant ?? "filled") === "filled") {
    return { ...colors, color: "var(--mantine-primary-color-contrast)" };
  }
  return colors;
};

const fontStack = "Frutiger, 'Segoe UI', system-ui, -apple-system, Roboto, Arial, sans-serif";
const monoStack = "'Noto Mono', ui-monospace, SFMono-Regular, Menlo, Consolas, monospace";

export const theme = createTheme({
  colors: { red: ubsRed, gray: ubsGray, ink },
  primaryColor: "ink",
  primaryShade: { light: 6, dark: 1 },
  // Text on filled buttons follows the fill (dark fill: white text, light fill: dark text).
  autoContrast: true,
  variantColorResolver,
  black: "#1c1c1c",
  defaultRadius: "sm",
  fontFamily: fontStack,
  fontFamilyMonospace: monoStack,
  headings: { fontFamily: fontStack, fontWeight: "700" },
  components: {
    Anchor: Anchor.extend({
      defaultProps: { underline: "always" },
      styles: { root: { color: "var(--app-link-color)" } },
    }),
  },
});
