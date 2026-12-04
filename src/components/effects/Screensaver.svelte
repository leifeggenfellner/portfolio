<script lang="ts">
  import { prefersReducedMotion } from "@lib/motion";
  import { onMount } from "svelte";
  import HorizonCanvas from "./HorizonCanvas.svelte";
  import OutrunScene from "./OutrunScene.svelte";
  import type { Component } from "svelte";

  // The logo picks up the next colour each time it hits an edge.
  const COLORS = ["var(--magenta)", "var(--cyan)", "var(--accent)", "var(--face-fill)"];
  const SPEED_PX_PER_S = 110;

  interface Props {
    /** Woken: switching off like a tube before the host removes it. */
    leaving?: boolean;
  }

  let { leaving = false }: Props = $props();

  interface SceneProps {
    still: boolean;
    onready: () => void;
    onfail: () => void;
  }

  let logo = $state<HTMLElement>();
  let colorIndex = $state(0);
  let still = $state(false);
  // The 3D drive, downloaded only now; the 2D screensaver shows until it has
  // drawn its first frame, and stays if WebGL is missing or fails.
  let Scene = $state<Component<SceneProps>>();
  let sceneReady = $state(false);

  function webglAvailable(): boolean {
    try {
      const gl = document.createElement("canvas").getContext("webgl2");
      gl?.getExtension("WEBGL_lose_context")?.loseContext();
      return gl !== null;
    } catch {
      return false;
    }
  }

  function dropScene() {
    Scene = undefined;
    sceneReady = false;
  }

  onMount(() => {
    still = prefersReducedMotion();
    if (!webglAvailable()) return;
    let cancelled = false;
    import("./highway/HighwayScene.svelte")
      .then((module) => {
        if (!cancelled) Scene = module.default;
      })
      .catch(() => {
        // Offline or a failed chunk: the 2D screensaver is already up.
      });
    return () => {
      cancelled = true;
    };
  });

  // The bouncing logo of the 2D screensaver.
  $effect(() => {
    const el = logo;
    if (!el || still || sceneReady) return;

    let x = Math.random() * Math.max(0, window.innerWidth - el.offsetWidth);
    let y = Math.random() * Math.max(0, window.innerHeight * 0.5 - el.offsetHeight);
    let dx = SPEED_PX_PER_S;
    let dy = SPEED_PX_PER_S * 0.7;
    let last = performance.now();
    let raf = requestAnimationFrame(function step(now) {
      // Clamp the step so a backgrounded tab doesn't send the logo through a wall.
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const maxX = window.innerWidth - el.offsetWidth;
      const maxY = window.innerHeight - el.offsetHeight;
      x += dx * dt;
      y += dy * dt;
      let bounced = false;
      if (x <= 0 || x >= maxX) {
        dx = x <= 0 ? Math.abs(dx) : -Math.abs(dx);
        x = Math.min(Math.max(x, 0), maxX);
        bounced = true;
      }
      if (y <= 0 || y >= maxY) {
        dy = y <= 0 ? Math.abs(dy) : -Math.abs(dy);
        y = Math.min(Math.max(y, 0), maxY);
        bounced = true;
      }
      if (bounced) colorIndex = (colorIndex + 1) % COLORS.length;
      el.style.transform = `translate3d(${x}px, ${y}px, 0)`;
      raf = requestAnimationFrame(step);
    });
    return () => {
      cancelAnimationFrame(raf);
      el.style.transform = "";
    };
  });
</script>

<div
  class={["screensaver", sceneReady && "screensaver--drive", leaving && "crt-power-off"]}
  data-screensaver
  data-screensaver-scene={sceneReady ? (still ? "still" : "drive") : "2d"}
  aria-hidden="true"
>
  {#if sceneReady}
    <OutrunScene gradientId="mountain-fade-screensaver" hidden />
  {:else}
    <div class="outrun-sky"></div>
    <HorizonCanvas />
    <div class="outrun-horizon"></div>
  {/if}
  {#if Scene}
    <div class={["screensaver-scene", sceneReady && "screensaver-scene--ready"]}>
      <Scene {still} onready={() => (sceneReady = true)} onfail={dropScene} />
    </div>
  {/if}
  <p
    bind:this={logo}
    class={["screensaver-logo font-chrome", (still || sceneReady) && "screensaver-logo--still"]}
    style:color={sceneReady ? "var(--cyan)" : COLORS[colorIndex]}
  >
    RETRO//OS
  </p>
  <p class="screensaver-hint font-mono">move the mouse or press any key</p>
</div>

<style>
  /* ---- screensaver: the horizon at speed, with a bouncing logo ---- */
  .screensaver {
    position: fixed;
    inset: 0;
    z-index: var(--z-modal);
    overflow: hidden;
    isolation: isolate;
    cursor: none;
    background: var(--terminal-bg);
    --grid-horizon-bottom: 42%;
    --grid-scroll-duration: 2.4s;
    animation: screensaver-in var(--dur-4) var(--ease-out) both;
  }

  /* A dim sky, so the floor and logo carry the screen. */
  .screensaver .outrun-sky {
    opacity: 0.35;
  }

  .screensaver-logo {
    position: absolute;
    top: 0;
    left: 0;
    z-index: 5;
    margin: 0;
    font-size: clamp(2rem, 5vw, 3.5rem);
    letter-spacing: 0.08em;
    line-height: 1;
    white-space: nowrap;
    text-shadow: 0 0 18px currentcolor;
    transition: color var(--dur-2) linear;
    will-change: transform;
  }

  .screensaver-logo--still {
    top: 30%;
    left: 50%;
    transform: translateX(-50%);
  }

  /* Over the drive the logo sits high, clear of the sun and the car. */
  .screensaver--drive .screensaver-logo--still {
    top: 8%;
  }

  .screensaver-scene {
    position: absolute;
    inset: 0;
    z-index: 4;
    opacity: 0;
    transition: opacity var(--dur-4) var(--ease-out);
  }

  .screensaver-scene--ready {
    opacity: 1;
  }

  .screensaver-hint {
    position: absolute;
    inset-inline: 0;
    bottom: var(--sp-5);
    z-index: 5;
    margin: 0;
    text-align: center;
    font-size: var(--fs-18);
    color: var(--boot-muted);
  }

  @keyframes screensaver-in {
    from {
      opacity: 0;
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .screensaver {
      animation: none;
    }

    .screensaver-scene {
      transition: none;
    }
  }
</style>
