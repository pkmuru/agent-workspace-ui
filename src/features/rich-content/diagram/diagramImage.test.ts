import { describe, expect, it } from "vitest";
import { sizedSvg, svgSize } from "./diagramImage";

const SVG = '<svg id="d" width="100%" xmlns="http://www.w3.org/2000/svg" style="max-width: 420.5px;" viewBox="0 0 420.5 180"><rect width="10" height="10"/></svg>';

describe("svgSize", () => {
  it("reads the size a diagram is drawn for from its viewBox", () => {
    expect(svgSize(SVG)).toEqual({ width: 420.5, height: 180 });
    expect(svgSize('<svg viewBox="-8 -8 100 50"></svg>')).toEqual({ width: 100, height: 50 });
  });

  it("is null without a viewBox or with an empty one", () => {
    expect(svgSize("<svg></svg>")).toBeNull();
    expect(svgSize('<svg viewBox="0 0 0 0"></svg>')).toBeNull();
  });
});

describe("sizedSvg", () => {
  it("gives the picture a size of its own and leaves what is inside alone", () => {
    const sized = sizedSvg(SVG, 420.5, 180);
    expect(sized).toContain('viewBox="0 0 420.5 180" width="420.5" height="180">');
    expect(sized).not.toContain('width="100%"');
    expect(sized).toContain('<rect width="10" height="10"/>');
  });
});
