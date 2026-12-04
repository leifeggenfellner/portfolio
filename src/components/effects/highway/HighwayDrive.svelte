<script lang="ts">
  // Inside the Canvas: builds the scene, compiles its shaders before the
  // first visible frame, then drives the car. Under reduced motion it renders
  // one still frame and never starts the loop.
  import { T, useTask, useThrelte } from "@threlte/core";
  import { horizonPitch } from "@lib/highway";
  import { onMount, untrack } from "svelte";
  import { buildHighway } from "./build";
  import type { HighwayColors } from "./build";
  import type { PerspectiveCamera } from "three";

  interface Props {
    colors: HighwayColors;
    /** 0..1 from the bottom of the screen, from `--grid-horizon-bottom`. */
    horizon: number;
    still: boolean;
    lowDetail: boolean;
    onready: () => void;
  }

  let { colors, horizon, still, lowDetail, onready }: Props = $props();

  const FOV = 55;
  // Where the still frame sits: mid lane change, so it reads as driving.
  const STILL_AT_S = 10;

  const { scene, renderer, invalidate } = useThrelte();
  let camera = $state<PerspectiveCamera>();
  let cameraX = 0;
  let elapsed = 0;

  // Built once per screensaver: the theme and screen can't change while it shows.
  const highway = untrack(() => buildHighway(scene, colors, { lowDetail }));
  const pitch = untrack(() => horizonPitch(horizon, FOV));

  function place(t: number, dt: number) {
    const carX = highway.update(t);
    if (!camera) return;
    // The camera trails the car's lane with a lag and sways a little.
    cameraX += (carX * 0.7 - cameraX) * Math.min(1, dt * 1.6);
    camera.position.set(cameraX + Math.sin(t * 0.31) * 0.35, 2.7 + Math.sin(t * 0.53) * 0.06, 10.5);
    camera.rotation.set(pitch, 0, (cameraX - carX * 0.7) * 0.03);
  }

  const { start, stop } = useTask(
    (delta) => {
      // A backgrounded tab returns with a huge delta; don't teleport.
      const dt = Math.min(delta, 0.05);
      elapsed += dt;
      place(elapsed, dt);
    },
    { autoStart: false },
  );

  onMount(() => {
    let cancelled = false;
    place(still ? STILL_AT_S : 0, 1);
    const ready = async () => {
      if (camera) await renderer.compileAsync(scene, camera);
      if (cancelled) return;
      if (still) invalidate();
      else start();
      onready();
    };
    void ready();

    const onVisibility = () => {
      if (still) return;
      if (document.hidden) stop();
      else start();
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      cancelled = true;
      stop();
      document.removeEventListener("visibilitychange", onVisibility);
      highway.dispose();
    };
  });
</script>

<T.PerspectiveCamera makeDefault fov={FOV} near={0.5} far={340} bind:ref={camera} />
