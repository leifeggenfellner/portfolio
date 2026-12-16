/**
 * Keeps a dragged window reachable. The title bar may slide partly off the
 * left and right edges, but enough of it always stays on screen to grab, and
 * it never goes above the top edge or under the taskbar.
 */
export interface Viewport {
  width: number;
  height: number;
}

/** Pixels of title bar that must stay visible horizontally. */
export const GRAB_MARGIN = 96;
/** Height of the window title bar, so it can't slide under the taskbar. */
export const TITLE_BAR_HEIGHT = 28;

/** Gap kept between a newly opened window and the viewport edges. */
export const FIT_MARGIN = 8;

export interface WindowBox {
  x: number;
  y: number;
  w: number;
  h: number;
}

/**
 * Shrinks a window's default box to fit the viewport and slides it fully on
 * screen, so a large default (the Terminal's) still opens whole on a small
 * screen. Boxes that already fit are returned unchanged.
 */
export function fitWindowToViewport(box: WindowBox, viewport: Viewport): WindowBox {
  const w = Math.max(0, Math.min(box.w, viewport.width - 2 * FIT_MARGIN));
  const h = Math.max(0, Math.min(box.h, viewport.height - 2 * FIT_MARGIN));
  return {
    x: Math.max(FIT_MARGIN, Math.min(box.x, viewport.width - w - FIT_MARGIN)),
    y: Math.max(FIT_MARGIN, Math.min(box.y, viewport.height - h - FIT_MARGIN)),
    w,
    h,
  };
}

/** The root font size rem sizes are designed at; a smaller one doesn't shrink windows below it. */
export const BASE_FONT_PX = 16;

/**
 * How an app's window opens on a desktop (phones open every app full screen).
 * Sizes are in rem, so they grow with the browser's font size but not with
 * the screen: a wide monitor gets more room around windows, not stretched ones.
 */
export interface WindowSpec {
  /** What the content needs across. */
  width: number;
  /** As given (no `fit`), before the content is measured, and on the server. */
  height: number;
  /**
   * "content": fit to what is inside once it renders (forms, lists, a game).
   * "reading": long text that scrolls; tall, up to a comfortable cap.
   */
  fit?: "content" | "reading";
  /** Where on the desktop, as fractions of the space left around the window: [0, 0] top left, [1, 1] bottom right. */
  at: readonly [number, number];
}

/** A reading window takes this share of the desktop's height... */
export const READING_SHARE = 0.8;
/** ...but no more than this (rem), so a tall monitor doesn't get a column of text taller than anyone reads at once. */
export const READING_MAX_REM = 50;
/** A content-fitted window may take at most this share of the desktop's height... */
export const CONTENT_MAX_SHARE = 0.95;
/** ...and no more than this (rem); past either it scrolls. A long list on a tall monitor is still a window, not a wall. */
export const CONTENT_MAX_REM = 56;

function remPx(rootFontPx: number): number {
  return Number.isFinite(rootFontPx) ? Math.max(BASE_FONT_PX, rootFontPx) : BASE_FONT_PX;
}

/** Puts a box of this size at a spot given as fractions of the free space, inside the margins. */
function placeAt(w: number, h: number, at: readonly [number, number], area: Viewport): WindowBox {
  const x = FIT_MARGIN + Math.max(0, area.width - w - 2 * FIT_MARGIN) * at[0];
  const y = FIT_MARGIN + Math.max(0, area.height - h - 2 * FIT_MARGIN) * at[1];
  return fitWindowToViewport({ x: Math.round(x), y: Math.round(y), w, h }, area);
}

/** The box a window opens at, before any content is measured. */
export function openingBox(spec: WindowSpec, area: Viewport, rootFontPx: number): WindowBox {
  const rem = remPx(rootFontPx);
  const w = Math.round(spec.width * rem);
  let h = Math.round(spec.height * rem);
  if (spec.fit === "reading") {
    h = Math.max(h, Math.min(Math.round(area.height * READING_SHARE), READING_MAX_REM * rem));
  }
  return placeAt(w, h, spec.at, area);
}

/**
 * The box once the content has been measured at `box`: as wide and tall as
 * the content asks for, within the desktop, and placed again by `at` so a
 * taller window still sits where it was meant to.
 */
export function fitToContent(
  box: WindowBox,
  content: { width: number; height: number },
  spec: Pick<WindowSpec, "at">,
  area: Viewport,
  rootFontPx: number,
): WindowBox {
  const w = Math.max(box.w, Math.round(content.width));
  const maxH = Math.min(Math.round(area.height * CONTENT_MAX_SHARE), CONTENT_MAX_REM * remPx(rootFontPx));
  const h = Math.min(Math.round(content.height), maxH);
  return placeAt(w, Math.max(h, TITLE_BAR_HEIGHT), spec.at, area);
}

export function clampWindowPosition(x: number, y: number, width: number, viewport: Viewport) {
  const minX = Math.min(0, GRAB_MARGIN - width);
  const maxX = Math.max(0, viewport.width - GRAB_MARGIN);
  const maxY = Math.max(0, viewport.height - TITLE_BAR_HEIGHT);
  return {
    x: Math.min(Math.max(x, minX), maxX),
    y: Math.min(Math.max(y, 0), maxY),
  };
}

/** Where a dragged window snaps: the left or right half, or the whole desktop. */
export type SnapZone = "left" | "right" | "max";

/** How close (px) to an edge the pointer must be to snap there. */
export const SNAP_EDGE_PX = 12;

/** The snap target under the pointer while dragging, if any. The top edge wins in the corners. */
export function snapZoneAt(x: number, y: number, viewport: Viewport): SnapZone | null {
  if (y <= SNAP_EDGE_PX) return "max";
  if (x <= SNAP_EDGE_PX) return "left";
  if (x >= viewport.width - SNAP_EDGE_PX) return "right";
  return null;
}

/** The box a window takes when snapped to one half of the desktop. */
export function snapBox(zone: "left" | "right", viewport: Viewport): WindowBox {
  const w = Math.floor(viewport.width / 2);
  return { x: zone === "left" ? 0 : viewport.width - w, y: 0, w, h: viewport.height };
}

/**
 * Where a snapped window goes when it is dragged out of its snap: back to
 * its old size, placed so the pointer keeps its relative spot on the title bar.
 */
export function unsnapX(pointerX: number, snapped: WindowBox, restoreWidth: number): number {
  const along = snapped.w > 0 ? (pointerX - snapped.x) / snapped.w : 0.5;
  return Math.round(pointerX - restoreWidth * Math.min(Math.max(along, 0), 1));
}
