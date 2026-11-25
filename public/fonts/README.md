# Fonts

The app uses the font family **"UBS Frutiger"**, declared in `web/src/brand/brand.css`.

| File                        | Weight | CSS `font-weight` |
| --------------------------- | ------ | ----------------- |
| `UBSFrutiger-Light.woff2`   | Light  | 300               |
| `UBSFrutiger-Regular.woff2` | Roman  | 400               |
| `UBSFrutiger-Medium.woff2`  | Medium | 500               |
| `UBSFrutiger-Bold.woff2`    | Bold   | 700               |

## The files here are stand-ins

Until the licensed UBS Frutiger files are added, these four files are **Hind** (Indian Type
Foundry, SIL Open Font License 1.1, see `STAND-IN-FONT-LICENSE.txt`), saved under the
UBS Frutiger names. They are not UBS Frutiger.

## Adding the real font

1. Overwrite the four files above with the UBS Frutiger files for the same weights, in
   WOFF2 format and with exactly these names. No code change is needed.
2. Delete `STAND-IN-FONT-LICENSE.txt` (it covers Hind only).
3. If you only have `.woff`, `.otf` or `.ttf` files, convert them to WOFF2, or change the
   `src:` lines and `format()` hints in `web/src/brand/brand.css` to match.
4. If you have more weights (e.g. Black 900), add another `@font-face` block in `brand.css`.
