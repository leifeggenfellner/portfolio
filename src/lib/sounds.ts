/**
 * The UI sounds, synthesised with Web Audio: no samples, so nothing is
 * downloaded and nothing is borrowed from an existing OS or game. Each cue
 * is a few enveloped tones and, for the thuds, a burst of filtered noise.
 */

export type Cue = "boot" | "click" | "open" | "close" | "degauss" | "reveal" | "boom" | "wake";

interface Tone {
  type: OscillatorType;
  /** Hz at the start, swept exponentially to `to`. */
  from: number;
  to: number;
  /** Seconds after the cue starts. */
  at?: number;
  dur: number;
  gain: number;
}

interface Noise {
  dur: number;
  gain: number;
  /** Low-pass cut-off in Hz: lower is duller. */
  cutoff: number;
}

interface CueSpec {
  tones?: readonly Tone[];
  noise?: Noise;
}

// A rising major arpeggio for the chime; short chirps and ticks elsewhere.
const CUES: Record<Cue, CueSpec> = {
  boot: {
    tones: [
      { type: "triangle", from: 392, to: 392, at: 0, dur: 0.5, gain: 0.32 },
      { type: "triangle", from: 494, to: 494, at: 0.11, dur: 0.5, gain: 0.3 },
      { type: "triangle", from: 587, to: 587, at: 0.22, dur: 0.55, gain: 0.28 },
      { type: "sine", from: 784, to: 784, at: 0.33, dur: 0.9, gain: 0.3 },
    ],
  },
  click: { tones: [{ type: "square", from: 1900, to: 1300, dur: 0.022, gain: 0.12 }] },
  open: { tones: [{ type: "triangle", from: 420, to: 840, dur: 0.11, gain: 0.32 }] },
  close: { tones: [{ type: "triangle", from: 700, to: 350, dur: 0.11, gain: 0.3 }] },
  degauss: {
    tones: [{ type: "sawtooth", from: 70, to: 45, dur: 0.4, gain: 0.3 }],
    noise: { dur: 0.3, gain: 0.35, cutoff: 260 },
  },
  reveal: { tones: [{ type: "sine", from: 1250, to: 1500, dur: 0.045, gain: 0.22 }] },
  boom: {
    tones: [{ type: "sine", from: 140, to: 38, dur: 0.6, gain: 0.7 }],
    noise: { dur: 0.7, gain: 0.6, cutoff: 900 },
  },
  wake: { tones: [{ type: "square", from: 660, to: 990, dur: 0.07, gain: 0.14 }] },
};

const FLOOR = 0.0001;

const noiseBuffers = new WeakMap<BaseAudioContext, AudioBuffer>();

function noiseBuffer(ctx: BaseAudioContext): AudioBuffer {
  let buffer = noiseBuffers.get(ctx);
  if (!buffer) {
    buffer = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i += 1) data[i] = Math.random() * 2 - 1;
    noiseBuffers.set(ctx, buffer);
  }
  return buffer;
}

function envelope(ctx: BaseAudioContext, start: number, dur: number, peak: number, out: AudioNode): GainNode {
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(FLOOR, start);
  gain.gain.exponentialRampToValueAtTime(peak, start + Math.min(0.006, dur / 4));
  gain.gain.exponentialRampToValueAtTime(FLOOR, start + dur);
  gain.connect(out);
  return gain;
}

/** Play `cue` now through `out` (the volume stage). Nodes free themselves when they stop. */
export function playCue(ctx: BaseAudioContext, cue: Cue, out: AudioNode): void {
  const spec = CUES[cue];
  const now = ctx.currentTime;
  for (const tone of spec.tones ?? []) {
    const start = now + (tone.at ?? 0);
    const osc = ctx.createOscillator();
    osc.type = tone.type;
    osc.frequency.setValueAtTime(tone.from, start);
    if (tone.to !== tone.from) osc.frequency.exponentialRampToValueAtTime(tone.to, start + tone.dur);
    osc.connect(envelope(ctx, start, tone.dur, tone.gain, out));
    osc.start(start);
    osc.stop(start + tone.dur + 0.02);
  }
  if (spec.noise) {
    const { dur, gain, cutoff } = spec.noise;
    const source = ctx.createBufferSource();
    source.buffer = noiseBuffer(ctx);
    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = cutoff;
    source.connect(filter);
    filter.connect(envelope(ctx, now, dur, gain, out));
    source.start(now);
    source.stop(now + dur + 0.02);
  }
}
