/**
 * The boot sequence as a phase machine:
 *
 *   pending → bios → splash → leaving → desktop            (first visit)
 *   pending → splash → [ready →] leaving → desktop         (returning)
 *   pending → desktop                                      (boot animation off)
 *
 * `pending` is the server render and the moment before hydration. `ready`
 * is the ready gate: the splash waits for Enter or a click, a gesture that
 * lets audio start, so the boot chime can sound. Skipping from any phase
 * lands on the desktop. Leaving is timed, not tied to the fade finishing, so
 * a starved animation can never leave the boot screen covering the desktop.
 */
import { hasVisited, markVisited } from "@lib/boot";

export type BootPhase = "pending" | "bios" | "splash" | "ready" | "leaving" | "desktop";

export class Boot {
  phase = $state<BootPhase>("pending");
  /** A returning visitor gets the short splash. */
  returning = $state(false);
  #leaveTimer: ReturnType<typeof setTimeout> | undefined;

  /** True while a boot screen is up and keys should skip it. */
  get running(): boolean {
    return this.phase === "bios" || this.phase === "splash" || this.phase === "ready" || this.phase === "leaving";
  }

  start(animate: boolean): void {
    if (this.phase !== "pending") return;
    if (!animate) return this.finish();
    this.returning = hasVisited();
    this.phase = this.returning ? "splash" : "bios";
  }

  biosDone(): void {
    if (this.phase === "bios") this.phase = "splash";
  }

  /** The splash has played: wait at the ready gate for a gesture, or leave. */
  splashDone(gate: boolean, leaveMs: number): void {
    if (this.phase !== "splash") return;
    if (gate) this.phase = "ready";
    else this.leaveSplash(leaveMs);
  }

  /** Fade the splash out over the desktop, then remove it after `afterMs` whatever the animation does. */
  leaveSplash(afterMs: number): void {
    if (this.phase !== "splash" && this.phase !== "ready") return;
    this.phase = "leaving";
    this.#leaveTimer = setTimeout(() => this.finish(), afterMs);
  }

  finish(): void {
    clearTimeout(this.#leaveTimer);
    if (this.phase === "desktop") return;
    markVisited();
    this.phase = "desktop";
  }
}
