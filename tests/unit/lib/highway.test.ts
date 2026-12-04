import { describe, expect, it } from "vitest";
import { horizonPitch, laneX, parseCssColor, wrap } from "@lib/highway";

describe("horizonPitch", () => {
  it("looks level when the horizon is mid-screen, and up when it sits lower", () => {
    expect(horizonPitch(0.5, 55)).toBeCloseTo(0);
    expect(horizonPitch(0.42, 55)).toBeGreaterThan(0);
  });

  it("puts a level ray on the requested screen height", () => {
    const fov = 55;
    const pitch = horizonPitch(0.42, fov);
    // A horizontal ray seen by a camera pitched up lands at ndc -tan(pitch) / tan(fov / 2).
    const ndcY = -Math.tan(pitch) / Math.tan((fov * Math.PI) / 360);
    expect((ndcY + 1) / 2).toBeCloseTo(0.42);
  });
});

describe("wrap", () => {
  it("keeps negative and large values inside one period", () => {
    expect(wrap(25, 12)).toBe(1);
    expect(wrap(-1, 12)).toBe(11);
  });
});

describe("laneX", () => {
  const plan = { hold: 10, change: 2, lanes: [0, 3] };

  it("holds a lane, eases to the next and loops", () => {
    expect(laneX(5, plan)).toBe(0);
    expect(laneX(11, plan)).toBeCloseTo(1.5);
    expect(laneX(12.5, plan)).toBe(3);
    expect(laneX(24 + 5, plan)).toBe(0);
  });

  it("never jumps across the change", () => {
    let last = laneX(9.9, plan);
    for (let t = 10; t <= 12; t += 0.05) {
      const x = laneX(t, plan);
      expect(Math.abs(x - last)).toBeLessThan(0.2);
      last = x;
    }
  });
});

describe("parseCssColor", () => {
  it("reads rgb() and the color(srgb) form color-mix() computes to", () => {
    expect(parseCssColor("rgb(255, 0, 51)")).toEqual([1, 0, 0.2]);
    expect(parseCssColor("color(srgb 0.5 0.25 1)")).toEqual([0.5, 0.25, 1]);
    expect(parseCssColor("var(--nope)")).toBeNull();
  });
});
