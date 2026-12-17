/**
 * The drawing: a square grid of palette indices, edited in place. Kept free
 * of the DOM so the tools can be tested without a canvas.
 */

/** Cells per side. Small on purpose: pixel art, readable at a glance, and every cell reachable by keyboard. */
export const SIZE = 32;
/** The palette has 16 colours; index 0 is the paper, which the eraser paints. */
export const COLORS = 16;
export const PAPER = 0;

export type Grid = Uint8Array;

export function blank(): Grid {
  return new Uint8Array(SIZE * SIZE).fill(PAPER);
}

function inside(x: number, y: number): boolean {
  return x >= 0 && y >= 0 && x < SIZE && y < SIZE;
}

/** Sets one cell; false if it was off the grid or already that colour. */
export function paint(grid: Grid, x: number, y: number, color: number): boolean {
  if (!inside(x, y) || grid[y * SIZE + x] === color) return false;
  grid[y * SIZE + x] = color;
  return true;
}

/**
 * Every cell on the line between two cells, ends included (Bresenham). A
 * pointer moving fast reports cells far apart; drawing the line between them
 * keeps a stroke unbroken.
 */
export function line(x0: number, y0: number, x1: number, y1: number): [number, number][] {
  const cells: [number, number][] = [];
  const dx = Math.abs(x1 - x0);
  const dy = -Math.abs(y1 - y0);
  const sx = x0 < x1 ? 1 : -1;
  const sy = y0 < y1 ? 1 : -1;
  let err = dx + dy;
  let x = x0;
  let y = y0;
  for (;;) {
    cells.push([x, y]);
    if (x === x1 && y === y1) return cells;
    const e2 = 2 * err;
    if (e2 >= dy) {
      err += dy;
      x += sx;
    }
    if (e2 <= dx) {
      err += dx;
      y += sy;
    }
  }
}

/** Fills the area of one colour around a cell, four-way connected. Returns how many cells changed. */
export function fill(grid: Grid, x: number, y: number, color: number): number {
  if (!inside(x, y)) return 0;
  const target = grid[y * SIZE + x];
  if (target === color) return 0;
  // An explicit stack: recursion over 1024 cells could overflow on a small stack.
  const stack = [y * SIZE + x];
  let changed = 0;
  while (stack.length) {
    const i = stack.pop() as number; // the loop only runs while the stack has items
    if (grid[i] !== target) continue;
    grid[i] = color;
    changed += 1;
    const cx = i % SIZE;
    const cy = (i - cx) / SIZE;
    if (cx > 0) stack.push(i - 1);
    if (cx < SIZE - 1) stack.push(i + 1);
    if (cy > 0) stack.push(i - SIZE);
    if (cy < SIZE - 1) stack.push(i + SIZE);
  }
  return changed;
}

/** One hex digit per cell, for storage. */
export function encode(grid: Grid): string {
  let out = "";
  for (const cell of grid) out += cell.toString(16);
  return out;
}

/** The grid back from `encode`, or null if the text isn't one (a different size, or corrupted storage). */
export function decode(text: string | null): Grid | null {
  if (!text || text.length !== SIZE * SIZE || !/^[0-9a-f]+$/.test(text)) return null;
  const grid = blank();
  for (let i = 0; i < grid.length; i++) grid[i] = Number.parseInt(text[i] as string, 16);
  return grid;
}
