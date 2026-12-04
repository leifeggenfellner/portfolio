<script lang="ts">
  // The phone's answer to the screensaver: a clock over the paused wallpaper.
  // No canvas and nothing that loops but a once-a-second clock, so phones
  // stay light. Any touch unlocks (the idle watcher handles that).

  interface Props {
    /** Unlocked: fading out, but still catching the tap that unlocked it. */
    leaving?: boolean;
  }

  let { leaving = false }: Props = $props();

  // The visitor's own locale and 12/24-hour preference.
  const timeFormat = new Intl.DateTimeFormat(undefined, { hour: "numeric", minute: "2-digit" });
  const dateFormat = new Intl.DateTimeFormat(undefined, { weekday: "long", day: "numeric", month: "long" });

  let now = $state(new Date());

  $effect(() => {
    const id = setInterval(() => (now = new Date()), 1000);
    return () => clearInterval(id);
  });
</script>

<div class={["lock-screen", leaving && "lock-screen--leaving"]} data-lock-screen aria-hidden="true">
  <p class="lock-mark font-chrome">RETRO//OS</p>
  <div class="lock-clock">
    <p class="lock-time font-chrome" data-lock-time>{timeFormat.format(now)}</p>
    <p class="lock-date">{dateFormat.format(now)}</p>
  </div>
  <p class="lock-hint font-mono">tap to unlock</p>
</div>

<style>
  .lock-screen {
    position: fixed;
    inset: 0;
    z-index: var(--z-modal);
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: space-between;
    padding: calc(var(--sp-6) + env(safe-area-inset-top)) var(--sp-4) calc(var(--sp-6) + env(safe-area-inset-bottom));
    background: var(--lock-scrim);
    backdrop-filter: blur(var(--lock-blur));
    color: var(--lock-fg);
    text-align: center;
    /* The unlocking tap must land here, not scroll or click what's beneath. */
    touch-action: none;
    user-select: none;
    animation: lock-in var(--dur-4) var(--ease-out) both;
    transition: opacity var(--dur-3) var(--ease-out);
  }

  .lock-screen--leaving {
    opacity: 0;
  }

  .lock-screen p {
    margin: 0;
  }

  .lock-mark {
    font-size: var(--fs-18);
    letter-spacing: 0.12em;
    color: var(--cyan);
    text-shadow: 0 0 12px var(--lock-glow);
  }

  .lock-clock {
    margin-block-end: 18vh;
  }

  .lock-time {
    font-size: clamp(4rem, 22vw, 7rem);
    line-height: 1;
    font-variant-numeric: tabular-nums;
    text-shadow: 0 0 24px var(--lock-glow);
  }

  .lock-date {
    margin-block-start: var(--sp-2);
    font-size: var(--fs-18);
  }

  .lock-hint {
    font-size: var(--fs-14);
    color: var(--lock-muted);
  }

  @keyframes lock-in {
    from {
      opacity: 0;
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .lock-screen {
      animation: none;
      transition: none;
    }
  }
</style>
