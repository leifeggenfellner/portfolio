/**
 * UI sounds, off by default. Browsers only let audio start from a user
 * gesture, so the audio context is created on the first gesture after the
 * visitor turns sounds on (`unlock`); until then, and while the tab is
 * hidden, `play` does nothing.
 */
import { playCue } from "@lib/sounds";
import type { SoundLevel } from "@lib/settings";
import type { Cue } from "@lib/sounds";

/** Master gain per setting; the cues are mixed for "medium". */
const LEVEL_GAIN: Record<SoundLevel, number> = { off: 0, quiet: 0.35, medium: 0.7, loud: 1 };

type Render = (ctx: BaseAudioContext, cue: Cue, out: AudioNode) => void;

export class Sound {
  level = $state<SoundLevel>("off");
  #ctx: AudioContext | null = null;
  #master: GainNode | null = null;
  #createContext: () => AudioContext | null;
  #render: Render;

  constructor(
    createContext: () => AudioContext | null = () => (typeof AudioContext === "undefined" ? null : new AudioContext()),
    render: Render = playCue,
  ) {
    this.#createContext = createContext;
    this.#render = render;
  }

  setLevel(level: SoundLevel): void {
    this.level = level;
    if (this.#master) this.#master.gain.value = LEVEL_GAIN[level];
  }

  /** Whether a gesture has already let audio start, so a cue would play now. */
  get started(): boolean {
    return this.#ctx?.state === "running";
  }

  /** Call from a user gesture (or just after one): starts audio if sounds are on. */
  unlock(): Promise<void> {
    if (this.level === "off") return Promise.resolve();
    if (!this.#ctx) {
      this.#ctx = this.#createContext();
      if (!this.#ctx) return Promise.resolve();
      this.#master = this.#ctx.createGain();
      this.#master.gain.value = LEVEL_GAIN[this.level];
      this.#master.connect(this.#ctx.destination);
    }
    return this.#ctx.state === "running" ? Promise.resolve() : this.#ctx.resume().catch(() => {});
  }

  play(cue: Cue): void {
    const ctx = this.#ctx;
    const master = this.#master;
    if (this.level === "off" || !ctx || !master || document.hidden) return;
    // A resume started by the same gesture may still be settling.
    if (ctx.state === "running") {
      this.#render(ctx, cue, master);
      return;
    }
    void ctx
      .resume()
      .then(() => this.#render(ctx, cue, master))
      .catch(() => {});
  }
}
