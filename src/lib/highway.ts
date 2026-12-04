/**
 * Maths for the highway screensaver, kept free of three.js so Vitest covers
 * it. Units are metres and seconds; the car drives toward -z.
 */

/**
 * The camera pitch (radians, positive looks up) that puts the horizon at
 * `fromBottom` (0..1) of the screen height, so the 3D floor meets the CSS sky
 * and mountains, which sit on `--grid-horizon-bottom`.
 */
export function horizonPitch(fromBottom: number, fovDeg: number): number {
  const ndcY = 2 * fromBottom - 1;
  return Math.atan(-ndcY * Math.tan((fovDeg * Math.PI) / 360));
}

/** `value` wrapped into [0, period): how far a repeating layer has scrolled. */
export function wrap(value: number, period: number): number {
  return ((value % period) + period) % period;
}

export interface LanePlan {
  /** Seconds the car holds a lane. */
  hold: number;
  /** Seconds a lane change takes. */
  change: number;
  /** Lane centres, visited in order and then repeated. */
  lanes: readonly number[];
}

export const LANE_PLAN: LanePlan = { hold: 9, change: 2.2, lanes: [0, -3.2, 0, 3.2] };

const smoothstep = (t: number) => t * t * (3 - 2 * t);

/** The car's x at time `t`: holds each lane, then eases into the next. */
export function laneX(t: number, plan: LanePlan = LANE_PLAN): number {
  const { hold, change, lanes } = plan;
  const cycle = hold + change;
  const step = Math.floor(Math.max(0, t) / cycle);
  const within = Math.max(0, t) - step * cycle;
  const from = lanes[step % lanes.length] ?? 0;
  if (within < hold) return from;
  const to = lanes[(step + 1) % lanes.length] ?? 0;
  return from + (to - from) * smoothstep((within - hold) / change);
}

/**
 * Parses a computed CSS colour into sRGB channels in 0..1.
 * Browsers report `rgb()`/`rgba()` for plain colours and `color(srgb ...)`
 * for `color-mix()` results, which three.js can't parse.
 */
export function parseCssColor(value: string): [number, number, number] | null {
  const v = value.trim();
  const rgb = /^rgba?\(\s*([\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)/i.exec(v);
  if (rgb) return [Number(rgb[1]) / 255, Number(rgb[2]) / 255, Number(rgb[3]) / 255];
  const srgb = /^color\(\s*srgb\s+([\d.]+)\s+([\d.]+)\s+([\d.]+)/i.exec(v);
  if (srgb) return [Number(srgb[1]), Number(srgb[2]), Number(srgb[3])];
  return null;
}
