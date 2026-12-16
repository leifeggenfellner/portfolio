import { describe, expect, it } from "vitest";
import {
  clampWindowPosition,
  CONTENT_MAX_REM,
  CONTENT_MAX_SHARE,
  FIT_MARGIN,
  fitToContent,
  fitWindowToViewport,
  GRAB_MARGIN,
  openingBox,
  READING_MAX_REM,
  READING_SHARE,
  SNAP_EDGE_PX,
  snapBox,
  snapZoneAt,
  TITLE_BAR_HEIGHT,
  unsnapX,
} from "@lib/window-bounds";

const viewport = { width: 1000, height: 700 };

describe("clampWindowPosition", () => {
  it("leaves positions inside the viewport untouched", () => {
    expect(clampWindowPosition(120, 80, 400, viewport)).toEqual({ x: 120, y: 80 });
  });

  it("keeps a grab margin of the title bar on screen horizontally", () => {
    expect(clampWindowPosition(-900, 10, 400, viewport).x).toBe(GRAB_MARGIN - 400);
    expect(clampWindowPosition(5000, 10, 400, viewport).x).toBe(viewport.width - GRAB_MARGIN);
  });

  it("never lets the title bar leave the top or slide under the bottom edge", () => {
    expect(clampWindowPosition(0, -50, 400, viewport).y).toBe(0);
    expect(clampWindowPosition(0, 5000, 400, viewport).y).toBe(viewport.height - TITLE_BAR_HEIGHT);
  });
});

describe("fitWindowToViewport", () => {
  it("leaves a box that fits untouched", () => {
    const box = { x: 220, y: 90, w: 720, h: 460 };
    expect(fitWindowToViewport(box, viewport)).toEqual(box);
  });

  it("slides a box that overhangs the right or bottom edge back on screen", () => {
    expect(fitWindowToViewport({ x: 600, y: 500, w: 500, h: 300 }, viewport)).toEqual({
      x: viewport.width - 500 - FIT_MARGIN,
      y: viewport.height - 300 - FIT_MARGIN,
      w: 500,
      h: 300,
    });
  });

  it("shrinks a box larger than the viewport to fit inside the margins", () => {
    const small = { width: 800, height: 500 };
    expect(fitWindowToViewport({ x: 220, y: 90, w: 900, h: 600 }, small)).toEqual({
      x: FIT_MARGIN,
      y: FIT_MARGIN,
      w: small.width - 2 * FIT_MARGIN,
      h: small.height - 2 * FIT_MARGIN,
    });
  });
});

describe("openingBox", () => {
  const spec = { width: 30, height: 20, at: [0, 0] } as const;
  const wide = { width: 3440, height: 1400 };

  it("sizes in rem, growing with the font but not with a wide screen or below 16px", () => {
    expect(openingBox(spec, wide, 16)).toMatchObject({ w: 480, h: 320 });
    expect(openingBox(spec, wide, 24)).toMatchObject({ w: 720, h: 480 });
    expect(openingBox(spec, wide, 12)).toMatchObject({ w: 480, h: 320 });
    expect(openingBox(spec, wide, Number.NaN)).toMatchObject({ w: 480, h: 320 });
  });

  it("places by fractions of the free space, so windows spread across a wide screen", () => {
    expect(openingBox({ ...spec, at: [0, 0] }, wide, 16)).toMatchObject({ x: FIT_MARGIN, y: FIT_MARGIN });
    expect(openingBox({ ...spec, at: [1, 1] }, wide, 16)).toMatchObject({
      x: wide.width - 480 - FIT_MARGIN,
      y: wide.height - 320 - FIT_MARGIN,
    });
    expect(openingBox({ ...spec, at: [0.5, 0] }, wide, 16).x).toBe(Math.round(FIT_MARGIN + (3440 - 480 - 16) / 2));
  });

  it("opens reading windows tall, up to a cap, and never shorter than asked", () => {
    const reading = { ...spec, fit: "reading" } as const;
    expect(openingBox(reading, { width: 1280, height: 684 }, 16).h).toBe(Math.round(684 * READING_SHARE));
    expect(openingBox(reading, wide, 16).h).toBe(READING_MAX_REM * 16);
    expect(openingBox(reading, { width: 1280, height: 300 }, 16).h).toBe(300 - 2 * FIT_MARGIN);
  });
});

describe("fitToContent", () => {
  const area = { width: 1280, height: 684 };
  const at = [0, 0] as const;
  const box = { x: 8, y: 8, w: 400, h: 300 };

  it("grows or shrinks the height to the content and widens for content that overflows", () => {
    expect(fitToContent(box, { width: 400, height: 220 }, { at }, area, 16)).toEqual({ ...box, h: 220 });
    expect(fitToContent(box, { width: 450, height: 500 }, { at }, area, 16)).toEqual({ ...box, w: 450, h: 500 });
  });

  it("never narrows the window, and caps the height so a long list scrolls", () => {
    expect(fitToContent(box, { width: 300, height: 5000 }, { at }, area, 16)).toEqual({
      ...box,
      h: Math.round(684 * CONTENT_MAX_SHARE),
    });
    const tall = { width: 3440, height: 1400 };
    expect(fitToContent(box, { width: 300, height: 5000 }, { at }, tall, 16).h).toBe(CONTENT_MAX_REM * 16);
  });

  it("places the fitted window again, so a taller one still sits inside the desktop", () => {
    const low = fitToContent({ ...box, y: 300 }, { width: 400, height: 600 }, { at: [0, 1] }, area, 16);
    expect(low.y + low.h).toBe(area.height - FIT_MARGIN);
  });
});

describe("snapping", () => {
  it("finds the snap zone under the pointer, the top edge winning in corners", () => {
    expect(snapZoneAt(500, 300, viewport)).toBeNull();
    expect(snapZoneAt(SNAP_EDGE_PX, 300, viewport)).toBe("left");
    expect(snapZoneAt(viewport.width - 1, 300, viewport)).toBe("right");
    expect(snapZoneAt(500, 0, viewport)).toBe("max");
    expect(snapZoneAt(0, 0, viewport)).toBe("max");
  });

  it("splits the desktop into halves that cover it exactly", () => {
    const odd = { width: 1001, height: 700 };
    const left = snapBox("left", odd);
    const right = snapBox("right", odd);
    expect(left).toEqual({ x: 0, y: 0, w: 500, h: 700 });
    expect(right.x + right.w).toBe(odd.width);
    expect(right.x).toBe(odd.width - right.w);
  });

  it("keeps the pointer's relative spot when a snapped window shrinks back", () => {
    const snapped = { x: 500, y: 0, w: 500, h: 700 };
    // Grabbed at 40% across the snapped title bar: still at 40% of the old width.
    expect(unsnapX(700, snapped, 300)).toBe(700 - 120);
  });
});
