import logo from "@/assets/logo.svg";

/** The app logo (web/src/assets/logo.svg). Fixed height, natural width, so a wide logo fits too. */
export function BrandMark({ size = 28 }: { size?: number }) {
  // Decorative: always shown next to the app name.
  return <img src={logo} height={size} alt="" style={{ display: "block", flexShrink: 0, width: "auto" }} />;
}
