/** The width and height a mermaid SVG is drawn for (its `viewBox`), or null. */
export function svgSize(svg: string): { width: number; height: number } | null {
  const box = /viewBox="\s*[-\d.]+[\s,]+[-\d.]+[\s,]+([\d.]+)[\s,]+([\d.]+)\s*"/.exec(svg);
  if (!box) return null;
  const width = Number(box[1]);
  const height = Number(box[2]);
  return width > 0 && height > 0 ? { width, height } : null;
}

/** The SVG with a size of its own: mermaid's is "100%" of what it sits in, and a picture has nothing to sit in. */
export function sizedSvg(svg: string, width: number, height: number): string {
  return svg.replace(/<svg\b([^>]*)>/, (_, attributes: string) => {
    const rest = attributes.replace(/\s(?:width|height)="[^"]*"/g, "");
    return `<svg${rest} width="${width}" height="${height}">`;
  });
}

/**
 * The diagram as a PNG, on a background (a PNG without one is unreadable when pasted on
 * a dark slide). Drawn at `scale` times its size, so it stays sharp when enlarged.
 */
export async function svgToPng(svg: string, background: string, scale = 2): Promise<Blob> {
  const size = svgSize(svg);
  if (!size) throw new Error("The diagram has no size.");
  const image = new Image();
  image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(sizedSvg(svg, size.width, size.height))}`;
  await image.decode();
  const canvas = document.createElement("canvas");
  canvas.width = Math.ceil(size.width * scale);
  canvas.height = Math.ceil(size.height * scale);
  const context = canvas.getContext("2d");
  if (!context) throw new Error("No canvas to draw on.");
  context.fillStyle = background;
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(image, 0, 0, canvas.width, canvas.height);
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("The picture could not be made."))), "image/png");
  });
}
