/**
 * The PostCSS plugins every app uses with Mantine: Mantine's preset (rem(), light-dark(), mixins)
 * and Mantine's breakpoints as $variables in CSS modules ($mantine-breakpoint-sm, ...).
 *
 * An app's postcss.config.cjs:
 *   module.exports = { plugins: require("@staat-app/brand/postcss") };
 */
const presetMantine = require("postcss-preset-mantine");
const simpleVars = require("postcss-simple-vars");

module.exports = [
  presetMantine(),
  simpleVars({
    variables: {
      "mantine-breakpoint-xs": "36em",
      "mantine-breakpoint-sm": "48em",
      "mantine-breakpoint-md": "62em",
      "mantine-breakpoint-lg": "75em",
      "mantine-breakpoint-xl": "88em",
    },
  }),
];
