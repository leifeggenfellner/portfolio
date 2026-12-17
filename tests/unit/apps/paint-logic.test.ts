import { describe, expect, it } from "vitest";
import { blank, decode, encode, fill, line, paint, SIZE } from "@/apps/paint/logic";

describe("line", () => {
  it("joins two cells with no gaps, ends included, in any direction", () => {
    for (const [x0, y0, x1, y1] of [
      [0, 0, 7, 3],
      [7, 3, 0, 0],
      [2, 9, 2, 1],
      [5, 5, 5, 5],
    ] as const) {
      const cells = line(x0, y0, x1, y1);
      expect(cells[0]).toEqual([x0, y0]);
      expect(cells.at(-1)).toEqual([x1, y1]);
      for (let i = 1; i < cells.length; i++) {
        const [ax, ay] = cells[i - 1]!;
        const [bx, by] = cells[i]!;
        expect(Math.max(Math.abs(ax - bx), Math.abs(ay - by))).toBe(1);
      }
    }
  });
});

describe("fill", () => {
  it("fills the connected area of one colour and stops at other colours", () => {
    const grid = blank();
    // A wall down column 3 splits the grid in two.
    for (let y = 0; y < SIZE; y++) paint(grid, 3, y, 1);
    expect(fill(grid, 0, 0, 4)).toBe(3 * SIZE);
    expect(grid[0]).toBe(4);
    expect(grid[3]).toBe(1);
    expect(grid[4]).toBe(0);
  });

  it("does nothing on the same colour or off the grid", () => {
    const grid = blank();
    expect(fill(grid, 0, 0, 0)).toBe(0);
    expect(fill(grid, -1, 0, 5)).toBe(0);
    expect(fill(grid, 0, SIZE, 5)).toBe(0);
  });
});

describe("encode / decode", () => {
  it("round-trips a drawing and rejects anything that isn't one", () => {
    const grid = blank();
    paint(grid, 1, 2, 15);
    paint(grid, SIZE - 1, SIZE - 1, 9);
    expect(decode(encode(grid))).toEqual(grid);
    expect(decode(null)).toBeNull();
    expect(decode("0".repeat(SIZE * SIZE - 1))).toBeNull();
    expect(decode("g".repeat(SIZE * SIZE))).toBeNull();
  });
});
