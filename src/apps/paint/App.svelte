<script lang="ts">
  import type { AppProps } from "@lib/app-shell";
  import { parseCssColor } from "@lib/highway";
  import type { IconName } from "@lib/icons";
  import { inTextField } from "@lib/os/keymap.svelte";
  import Icon from "@primitives/Icon.svelte";
  import RetroButton from "@primitives/RetroButton.svelte";
  import { onMount } from "svelte";
  import { blank, COLORS, decode, encode, fill, line, paint, PAPER, SIZE } from "./logic";
  import type { Grid } from "./logic";

  // Paint needs nothing from the shell.
  let { shell: _shell }: AppProps = $props();

  const STORAGE_KEY = "retro-os:paint";
  /** Undo steps kept; a step is a whole stroke, fill or clear. */
  const HISTORY = 30;
  /** A saved PNG is the drawing at this many pixels per cell, so it isn't a 32px speck. */
  const EXPORT_SCALE = 8;
  const COLOR_NAMES = [
    "Paper",
    "Ink",
    "Plum",
    "Lavender",
    "Magenta",
    "Pink",
    "Grape",
    "Rose",
    "Orange",
    "Yellow",
    "Phosphor",
    "Jade",
    "Ice",
    "Cyan",
    "Blue",
    "Violet",
  ];

  type Tool = "pencil" | "fill" | "eraser";
  const TOOLS: { id: Tool; label: string; key: string; icon: IconName }[] = [
    { id: "pencil", label: "Pencil", key: "P", icon: "pixelarticons:pencil" },
    { id: "fill", label: "Fill", key: "F", icon: "pixelarticons:paint-bucket" },
    { id: "eraser", label: "Eraser", key: "E", icon: "pixelarticons:eraser" },
  ];

  // The grid is edited in place and redrawn by hand; `version` tells the canvas when.
  let grid = blank();
  let version = $state(0);
  let tool = $state<Tool>("pencil");
  let color = $state(1);
  let cursor = $state({ x: SIZE / 2, y: SIZE / 2 });
  // The keyboard cursor shows only while the canvas is driven from the keyboard.
  let keyboardCursor = $state(false);
  let history: Grid[] = [];
  let canUndo = $state(false);
  let canvas = $state<HTMLCanvasElement>();
  let host = $state<HTMLElement>();
  // The palette as RGB bytes, read from the tokens once the app is on the page.
  let rgb: [number, number, number][] = [];

  const status = $derived(
    `${TOOLS.find((t) => t.id === tool)?.label} · ${COLOR_NAMES[color]} · ${cursor.x + 1}, ${cursor.y + 1}`,
  );

  // Storage isn't there on the server, and both renders must agree: read after mount.
  onMount(() => {
    try {
      const saved = decode(localStorage.getItem(STORAGE_KEY));
      if (saved) grid = saved;
    } catch {
      // Storage blocked: start on blank paper.
    }
    version += 1;
  });

  function readPalette(el: HTMLElement): [number, number, number][] {
    const probe = document.createElement("span");
    el.append(probe);
    const colors = Array.from({ length: COLORS }, (_, i) => {
      probe.style.color = `var(--paint-${i})`;
      const c = parseCssColor(getComputedStyle(probe).color) ?? [0, 0, 0];
      return c.map((v) => Math.round(v * 255)) as [number, number, number];
    });
    probe.remove();
    return colors;
  }

  $effect(() => {
    void version;
    if (!canvas || !host) return;
    if (!rgb.length) rgb = readPalette(host);
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const image = ctx.createImageData(SIZE, SIZE);
    grid.forEach((index, i) => {
      const [r, g, b] = rgb[index] ?? [0, 0, 0];
      image.data.set([r, g, b, 255], i * 4);
    });
    ctx.putImageData(image, 0, 0);
  });

  function remember() {
    history.push(grid.slice());
    if (history.length > HISTORY) history.shift();
  }

  /** After a change: redraw, keep it for next time, and let Undo see it. */
  function commit() {
    version += 1;
    canUndo = history.length > 0;
    try {
      localStorage.setItem(STORAGE_KEY, encode(grid));
    } catch {
      // Storage full or blocked: the drawing still works, it just isn't kept.
    }
  }

  function undo() {
    const previous = history.pop();
    if (!previous) return;
    grid = previous;
    commit();
  }

  function clear() {
    remember();
    grid = blank();
    commit();
  }

  const inkFor = (t: Tool) => (t === "eraser" ? PAPER : color);

  /** One click or key press with the current tool at a cell; false if nothing changed. */
  function applyAt(x: number, y: number): boolean {
    return tool === "fill" ? fill(grid, x, y, color) > 0 : paint(grid, x, y, inkFor(tool));
  }

  // ---- Pointer ----
  let stroke: { x: number; y: number; changed: boolean } | null = null;

  function cellAt(e: PointerEvent): { x: number; y: number } {
    const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
    const clamp = (v: number) => Math.min(SIZE - 1, Math.max(0, Math.floor(v * SIZE)));
    return { x: clamp((e.clientX - rect.left) / rect.width), y: clamp((e.clientY - rect.top) / rect.height) };
  }

  function pointerDown(e: PointerEvent) {
    if (e.button !== 0) return;
    keyboardCursor = false;
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    const { x, y } = cellAt(e);
    cursor = { x, y };
    remember();
    stroke = { x, y, changed: applyAt(x, y) };
    version += 1;
    // A fill is one click, not a stroke.
    if (tool === "fill") pointerUp();
  }

  function pointerMove(e: PointerEvent) {
    if (!stroke) return;
    const { x, y } = cellAt(e);
    if (x === stroke.x && y === stroke.y) return;
    // Pointer events skip cells when the hand is fast; draw the line between.
    for (const [px, py] of line(stroke.x, stroke.y, x, y)) {
      if (paint(grid, px, py, inkFor(tool))) stroke.changed = true;
    }
    stroke.x = x;
    stroke.y = y;
    cursor = { x, y };
    version += 1;
  }

  function pointerUp() {
    if (!stroke) return;
    // A press that changed nothing isn't an undo step.
    if (!stroke.changed) history.pop();
    stroke = null;
    commit();
  }

  // ---- Keyboard ----
  const MOVES: Record<string, [number, number]> = {
    ArrowLeft: [-1, 0],
    ArrowRight: [1, 0],
    ArrowUp: [0, -1],
    ArrowDown: [0, 1],
  };

  function canvasKeydown(e: KeyboardEvent) {
    const move = MOVES[e.key];
    if (move) {
      e.preventDefault();
      const step = e.shiftKey ? 4 : 1;
      const clamp = (v: number) => Math.min(SIZE - 1, Math.max(0, v));
      cursor = { x: clamp(cursor.x + move[0] * step), y: clamp(cursor.y + move[1] * step) };
      keyboardCursor = true;
      return;
    }
    if (e.key === " " || e.key === "Enter") {
      e.preventDefault();
      keyboardCursor = true;
      remember();
      if (applyAt(cursor.x, cursor.y)) commit();
      else history.pop();
    }
  }

  // Tools, colours and undo work from anywhere in the window, not only the canvas.
  function appKeydown(e: KeyboardEvent) {
    if (inTextField(e) || e.altKey) return;
    const mod = e.ctrlKey || e.metaKey;
    if (mod && !e.shiftKey && e.key.toLowerCase() === "z") {
      e.preventDefault();
      undo();
      return;
    }
    if (mod) return;
    const picked = TOOLS.find((t) => t.key === e.key.toUpperCase());
    if (picked) {
      tool = picked.id;
      return;
    }
    if (e.key === "[" || e.key === "]") color = (color + (e.key === "]" ? 1 : COLORS - 1)) % COLORS;
  }

  function save() {
    if (!canvas) return;
    const out = document.createElement("canvas");
    out.width = out.height = SIZE * EXPORT_SCALE;
    const ctx = out.getContext("2d");
    if (!ctx) return;
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(canvas, 0, 0, out.width, out.height);
    out.toBlob((blob) => {
      if (!blob) return;
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = "drawing.png";
      link.click();
      // After the click has handed the file to the browser.
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    }, "image/png");
  }

  // Square cells filling the palette's width. The chosen colour gets a solid
  // ring in the theme's text colour; keyboard focus a dashed one further out.
  const SWATCH_CLASS =
    "outline-text block aspect-square w-full cursor-pointer has-[:checked]:outline-2 has-[:checked]:outline-offset-1 has-[:checked]:outline-solid has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-3 has-[:focus-visible]:outline-dashed";
</script>

<!-- The keydown handler gives tools and undo their keys from anywhere in the window. -->
<!-- svelte-ignore a11y_no_static_element_interactions -->
<div bind:this={host} class="text-text flex h-full flex-col gap-2 overflow-auto p-3" onkeydown={appKeydown}>
  <div class="flex flex-wrap items-center gap-1" role="toolbar" aria-label="Tools">
    {#each TOOLS as t (t.id)}
      <RetroButton
        variant="icon"
        size="icon"
        active={tool === t.id}
        aria-pressed={tool === t.id}
        aria-label={t.label}
        title="{t.label} ({t.key})"
        onclick={() => (tool = t.id)}
      >
        <Icon icon={t.icon} />
      </RetroButton>
    {/each}
    <span class="bg-bevel-shadow mx-1 h-5 w-px" aria-hidden="true"></span>
    <RetroButton variant="icon" size="icon" aria-label="Undo" title="Undo (Ctrl+Z)" disabled={!canUndo} onclick={undo}>
      <Icon icon="pixelarticons:undo" />
    </RetroButton>
    <RetroButton variant="icon" size="icon" aria-label="Clear" title="Clear" onclick={clear}>
      <Icon icon="pixelarticons:trash" />
    </RetroButton>
    <RetroButton size="sm" class="ml-auto" onclick={save}>
      <Icon icon="pixelarticons:download" size={14} />
      Save PNG
    </RetroButton>
  </div>

  <div class="bevel-in relative mx-auto aspect-square w-[min(24rem,100%)] shrink-0">
    <!-- The canvas's focus ring sits outside the frame (offset 4): the shared
         ring is drawn inside, over the drawing, and vanished on paper in dark. -->
    <canvas
      bind:this={canvas}
      width={SIZE}
      height={SIZE}
      tabindex="0"
      aria-label="Canvas, {SIZE} by {SIZE}"
      aria-describedby="paint-help"
      class="pixelated focus-ring block size-full cursor-crosshair touch-none focus-visible:outline-offset-4"
      onpointerdown={pointerDown}
      onpointermove={pointerMove}
      onpointerup={pointerUp}
      onpointercancel={pointerUp}
      onkeydown={canvasKeydown}
      onblur={() => (keyboardCursor = false)}
    ></canvas>
    <!-- A faint grid over the cells, and the keyboard cursor; neither takes the pointer. -->
    <div
      class="pointer-events-none absolute inset-0 bg-[linear-gradient(to_right,color-mix(in_srgb,var(--paint-1)_10%,transparent)_1px,transparent_1px),linear-gradient(to_bottom,color-mix(in_srgb,var(--paint-1)_10%,transparent)_1px,transparent_1px)] bg-size-[calc(100%/32)_calc(100%/32)]"
      aria-hidden="true"
    ></div>
    {#if keyboardCursor}
      <div
        class="pointer-events-none absolute shadow-[0_0_0_1px_var(--paint-0),inset_0_0_0_1px_var(--paint-1)]"
        style:left="{(cursor.x / SIZE) * 100}%"
        style:top="{(cursor.y / SIZE) * 100}%"
        style:width="{100 / SIZE}%"
        style:height="{100 / SIZE}%"
        aria-hidden="true"
      ></div>
    {/if}
  </div>
  <p id="paint-help" class="sr-only">
    Arrow keys move the cursor, Shift moves four cells, Space paints. P, F and E pick the pencil, fill and eraser; [ and
    ] change colour; Ctrl+Z undoes.
  </p>

  <div class="mx-auto grid w-[min(24rem,100%)] grid-cols-8 gap-1 sm:grid-cols-16" role="radiogroup" aria-label="Colour">
    {#each COLOR_NAMES as name, i (name)}
      <label class={SWATCH_CLASS} title={name}>
        <input
          class="sr-only"
          type="radio"
          name="paint-color"
          value={i}
          checked={color === i}
          onchange={() => (color = i)}
          aria-label={name}
        />
        <span class="border-text-dim block size-full border" style:background-color="var(--paint-{i})"></span>
      </label>
    {/each}
  </div>

  <p class="bevel-in-thin bg-surface text-12 text-text px-1.5 py-0.5">{status}</p>
</div>
