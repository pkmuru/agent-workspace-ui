/** The app mark (same file as the favicon: web/public/favicon.svg). */
const src = `${import.meta.env.BASE_URL}favicon.svg`;

export function BrandMark({ size = 28 }: { size?: number }) {
  // Decorative: always shown next to the app name.
  return <img src={src} width={size} height={size} alt="" style={{ display: "block", flexShrink: 0 }} />;
}
