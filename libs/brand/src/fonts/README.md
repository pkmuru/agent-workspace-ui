# Fonts

Declared in `libs/brand/src/brand.css`; the font stacks are in `libs/brand/src/theme.ts`. Every app
that imports `@staat-app/brand/brand.css` bundles these files, so replacing them here changes them
everywhere.

**"Frutiger"** (all text):

| File                                   | CSS `font-style` | CSS `font-weight` |
| -------------------------------------- | ---------------- | ----------------- |
| `FrutigerforUBSWeb-Light.woff2`        | normal           | 300               |
| `FrutigerforUBSWeb-Light-italic.woff2` | italic           | 300               |
| `FrutigerforUBSWeb-Roman.woff2`        | normal           | 400 (normal)      |
| `FrutigerforUBSWeb-Roman-italic.woff2` | italic           | 400 (normal)      |
| `FrutigerforUBSWeb-Medium.woff2`       | normal           | 700 (bold)        |
| `FrutigerforUBSWeb-Bold.woff2`         | normal           | 800               |

Medium is the "bold" weight, so bold text and headings use Medium.

**"Noto Mono"** (code only): `NotoMono-Regular.ttf`, normal, 400.

## The files here are stand-ins

Until the licensed files are copied in, these are look-alikes saved under the real names:

- The Frutiger files are **Hind** (Indian Type Foundry, SIL Open Font License 1.1, see
  `STAND-IN-FONT-LICENSE.txt`). Hind has no italics, so the two `-italic` files are upright.
- `NotoMono-Regular.ttf` is **DejaVu Sans Mono** (see `STAND-IN-MONO-FONT-LICENSE.txt`).

## Adding the real fonts

1. Copy the `.woff2` files and `NotoMono-Regular.ttf` over the files above, with exactly these
   names. No code change is needed. The `.woff` files aren't needed: every supported browser
   loads WOFF2.
2. Delete `STAND-IN-FONT-LICENSE.txt` and `STAND-IN-MONO-FONT-LICENSE.txt`.
