<script lang="ts">
  import LockScreen from "@effects/LockScreen.svelte";
  import Screensaver from "@effects/Screensaver.svelte";
  import { isDrafting, watchIdle } from "@lib/idle";
  import { durationMs, prefersReducedMotion } from "@lib/motion";
  import { getOs } from "@lib/os/context";
  import { screensaverDelayMs } from "@lib/settings";

  interface Props {
    /** Whether the screensaver is showing; the desktop pauses its wallpaper meanwhile. */
    on?: boolean;
  }

  let { on = $bindable(false) }: Props = $props();

  const { settings, keymap, boot, viewport, sound } = getOs();

  // After the boot, and never over a half-written draft. Phones get the lock
  // screen instead, which is light: no canvas and no 3D.
  $effect(() => {
    const timeoutMs = screensaverDelayMs(settings.current.screensaver);
    if (timeoutMs === null || boot.phase !== "desktop") return;
    const stop = watchIdle({
      timeoutMs,
      onIdle: () => (on = true),
      onActive: () => {
        on = false;
        sound.play("wake");
      },
      canIdle: () => !isDrafting(),
    });
    return () => {
      stop();
      on = false;
    };
  });

  // On wake the screensaver switches off like a tube, then goes; the desktop
  // is already live underneath. Removed on a timer, whatever the animation does.
  let shown = $state(false);
  let leaving = $state(false);
  $effect(() => {
    if (on) {
      shown = true;
      leaving = false;
      return;
    }
    if (!shown) return;
    if (prefersReducedMotion()) {
      shown = false;
      return;
    }
    leaving = true;
    const t = setTimeout(
      () => {
        shown = false;
        leaving = false;
      },
      durationMs("--dur-crt-off", 420),
    );
    return () => clearTimeout(t);
  });

  // The key that wakes the screen is swallowed, as on a real machine, so it
  // can't also close a window or type into the terminal.
  $effect(() => {
    if (on) return keymap.bind({ id: "screensaver", keys: ["*"], scope: "modal", run: () => {} });
  });

  // A tap wakes the phone on pointerdown, and its click follows. The lock
  // screen stays a moment after unlocking (fading out) so that click lands on
  // it, not on a link beneath.
  const UNLOCK_CATCH_MS = 400;
  let unlocking = $state(false);
  let wasOn = false;
  $effect(() => {
    if (on) {
      wasOn = true;
      unlocking = false;
      return;
    }
    if (!wasOn) return;
    wasOn = false;
    unlocking = true;
    const timer = setTimeout(() => (unlocking = false), UNLOCK_CATCH_MS);
    return () => clearTimeout(timer);
  });
</script>

<!-- Keep the `on` prop in both conditions: on the server `unlocking` and
     `shown` are constant false (effects don't run there), and a branch that is
     always false is tree-shaken from the server build, taking its CSS with it. -->
{#if viewport.mobile}
  {#if on || unlocking}
    <LockScreen leaving={!on} />
  {/if}
{:else if on || shown}
  <Screensaver {leaving} />
{/if}
