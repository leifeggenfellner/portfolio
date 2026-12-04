<script lang="ts">
  // The 3D layer of the screensaver, loaded only when the screensaver starts.
  // The canvas is transparent above the horizon, so the CSS sky, sun and
  // mountains behind it stay the theme's own.
  import { Canvas } from "@threlte/core";
  import { parseCssColor } from "@lib/highway";
  import { Color, NoToneMapping, WebGLRenderer } from "three";
  import HighwayDrive from "./HighwayDrive.svelte";
  import type { HighwayColors } from "./build";

  interface Props {
    still: boolean;
    onready: () => void;
    /** WebGL failed or the context was lost; the 2D screensaver takes over. */
    onfail: () => void;
  }

  let { still, onready, onfail }: Props = $props();

  let host = $state<HTMLDivElement>();
  let colors = $state<HighwayColors>();
  let horizon = $state(0.42);
  let tearingDown = false;
  let renderer: WebGLRenderer | undefined;

  // Weak devices: fewer cores or a small memory budget get fewer props and a 1x canvas.
  const lowDetail =
    (navigator.hardwareConcurrency || 8) <= 4 || ((navigator as { deviceMemory?: number }).deviceMemory ?? 8) <= 4;

  // Tokens may be color-mix() expressions, which three.js can't parse, so
  // let the browser resolve each through a probe element.
  function readColors(el: HTMLElement): HighwayColors {
    const probe = document.createElement("span");
    el.append(probe);
    const read = (token: string) => {
      probe.style.color = `var(${token})`;
      const rgb = parseCssColor(getComputedStyle(probe).color);
      return rgb ? new Color().setRGB(...rgb, "srgb") : new Color();
    };
    const colors: HighwayColors = {
      floor: read("--terminal-bg"),
      grid: read("--grid-line-base"),
      haze: read("--grid-haze-base"),
      road: read("--desktop-bg"),
      edge: read("--cyan"),
      body: read("--magenta"),
      trim: read("--cyan"),
      glow: read("--accent-soft"),
      tail: read("--magenta"),
      silhouette: read("--terminal-bg"),
      light: read("--sun-face"),
    };
    probe.remove();
    return colors;
  }

  $effect(() => {
    if (!host) return;
    colors = readColors(host);
    const bottom = Number.parseFloat(getComputedStyle(host).getPropertyValue("--grid-horizon-bottom"));
    if (Number.isFinite(bottom)) horizon = bottom / 100;
  });

  function createRenderer(canvas: HTMLCanvasElement) {
    canvas.addEventListener("webglcontextlost", () => {
      if (!tearingDown) onfail();
    });
    try {
      renderer = new WebGLRenderer({ canvas, alpha: true, antialias: !lowDetail, powerPreference: "default" });
      return renderer;
    } catch (error) {
      queueMicrotask(onfail);
      throw error;
    }
  }

  // Threlte disposes the renderer's resources; also hand the context back,
  // since browsers cap live WebGL contexts and the screensaver comes back.
  $effect(() => () => {
    tearingDown = true;
    renderer?.forceContextLoss();
  });
</script>

<!-- Tailwind, not a style block: CSS from a dynamically imported component
     isn't emitted by the build, and that includes Threlte's own canvas sizing. -->
<div
  bind:this={host}
  class="absolute inset-0 [&_canvas]:block [&_canvas]:size-full [&_div]:relative [&_div]:size-full [&_div]:overflow-hidden"
  aria-hidden="true"
>
  {#if colors}
    <Canvas
      {createRenderer}
      toneMapping={NoToneMapping}
      shadows={false}
      dpr={lowDetail ? 1 : [1, 1.5]}
      renderMode="on-demand"
    >
      <HighwayDrive {colors} {horizon} {still} {lowDetail} {onready} />
    </Canvas>
  {/if}
</div>
