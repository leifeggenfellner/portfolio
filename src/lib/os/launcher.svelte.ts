/**
 * Opens apps: loads an app's code on first open (so opening the Terminal
 * doesn't download Minesweeper), sizes the window for the screen and hands it
 * to the window manager.
 */

import { SvelteMap } from "svelte/reactivity";
import { fitToContent, fitWindowToViewport, openingBox, snapBox } from "@lib/window-bounds";
import { loadedAppComponent } from "./app-components";
import type { SessionWindow } from "./session";
import type { Viewport } from "./viewport.svelte";
import type { WindowManager } from "./window-manager.svelte";
import type { AppArgs, AppManifest, AppProps, AppShell } from "@lib/app-shell";
import type { Viewport as Area, WindowBox } from "@lib/window-bounds";
import type { Component } from "svelte";

/** The desktop the server renders for, and the first client render repeats so hydration agrees. */
const SERVER_AREA: Area = { width: 1280, height: 684 };

export class Launcher {
  readonly apps: readonly AppManifest[];
  /** Apps whose code is downloading; the busy cursor shows meanwhile. */
  loading = $state(0);
  #components = $state<Record<string, Component<AppProps>>>({});
  #windows: WindowManager;
  #viewport: Viewport;
  // Where each window should grow from next time it appears: the icon or
  // taskbar button that summoned it. Read once by the window's intro.
  // eslint-disable-next-line svelte/prefer-svelte-reactivity -- read once when a window opens, never rendered
  #origins = new Map<string, DOMRect>();
  // eslint-disable-next-line svelte/prefer-svelte-reactivity -- a stable object per window, never rendered
  #shells = new Map<string, AppShell>();
  /**
   * Windows that have just opened at a guessed height and want fitting to
   * their content once it renders, with the box they opened at. The window
   * layer measures them; a window moved or resized meanwhile is left alone.
   */
  readonly pendingFits = new SvelteMap<string, WindowBox>();
  // What had focus when each window was opened from outside any window,
  // usually its desktop icon; closing the last window hands focus back to it.
  // eslint-disable-next-line svelte/prefer-svelte-reactivity -- read once when a window closes, never rendered
  #openers = new Map<string, HTMLElement>();

  constructor(apps: readonly AppManifest[], windows: WindowManager, viewport: Viewport) {
    this.apps = apps;
    this.#windows = windows;
    this.#viewport = viewport;
  }

  app(appId: string): AppManifest | undefined {
    return this.apps.find((a) => a.id === appId);
  }

  component(appId: string): Component<AppProps> | undefined {
    return this.#components[appId] ?? loadedAppComponent(appId);
  }

  setOrigin(windowId: string, rect: DOMRect): void {
    this.#origins.set(windowId, rect);
  }

  origin(windowId: string): DOMRect | null {
    return this.#origins.get(windowId) ?? null;
  }

  /** What opened this window, if it was opened from outside any window and is still on the page. */
  opener(windowId: string): HTMLElement | null {
    const el = this.#openers.get(windowId);
    return el?.isConnected ? el : null;
  }

  /**
   * Open an app (or bring its window forward) with optional arguments, which
   * the app's manifest checks first. Resolves false if its code failed to load.
   */
  async open(appId: string, { args, origin }: { args?: AppArgs; origin?: DOMRect } = {}): Promise<boolean> {
    const app = this.app(appId);
    if (!app) return false;
    if (origin) this.setOrigin(app.id, origin);
    // Read now: once the window renders, its app may already have taken focus.
    const focused = typeof document === "undefined" ? null : document.activeElement;
    if (!(await this.#load(app.id, app.load))) return false;
    const fresh = !this.#windows.get(app.id);
    if (fresh) {
      const outside =
        focused instanceof HTMLElement && focused !== document.body && !focused.closest("[data-window-id]");
      if (outside) this.#openers.set(app.id, focused);
      else this.#openers.delete(app.id);
    }
    const box = this.#viewport.mobile ? this.#serverBox(app) : this.#openingBox(app);
    this.#windows.open({
      id: app.id,
      appId: app.id,
      title: app.title,
      icon: app.icon,
      box,
      args: this.#parse(app, args),
    });
    if (fresh && !this.#viewport.mobile && app.window.fit === "content") this.pendingFits.set(app.id, box);
    return true;
  }

  /**
   * Open the window a page starts with (an app route), synchronously and at
   * the server's size, so the server and the first client render agree. The
   * app's component must already be provided (see app-components).
   */
  openInitial(appId: string, args?: AppArgs): void {
    const app = this.app(appId);
    if (!app || !this.component(appId)) return;
    this.#windows.open({
      id: app.id,
      appId: app.id,
      title: app.title,
      icon: app.icon,
      box: this.#serverBox(app),
      args: this.#parse(app, args),
    });
  }

  /**
   * After hydration, give the page's own window the size `open` would have
   * given it on this screen. Left alone if it has already been moved or resized.
   */
  settleInitial(appId: string): void {
    const app = this.app(appId);
    const win = this.#windows.get(appId);
    if (!app || !win || this.#viewport.mobile || win.layout.kind !== "floating") return;
    if (!sameBox(win.box, this.#serverBox(app))) return;
    const box = this.#openingBox(app);
    this.#windows.arrange(appId, { box, layout: win.layout, minimized: win.minimized });
    if (app.window.fit === "content") this.pendingFits.set(appId, box);
  }

  /**
   * Size a window to its measured content (the space its content asks for at
   * its opening box), unless it has been moved, resized or snapped since.
   */
  fitContent(windowId: string, content: { width: number; height: number } | null): void {
    const opened = this.pendingFits.get(windowId);
    this.pendingFits.delete(windowId);
    const win = this.#windows.get(windowId);
    const app = win && this.app(win.appId);
    if (!opened || !content || !win || !app || win.layout.kind !== "floating" || !sameBox(win.box, opened)) return;
    const box = fitToContent(opened, content, app.window, this.#desktopArea(), this.#rootFontPx());
    this.#windows.arrange(windowId, { box, layout: win.layout, minimized: win.minimized });
  }

  // Read the screen and font size live: a resize event may not have landed yet.
  #desktopArea(): Area {
    return { width: window.innerWidth, height: window.innerHeight - this.#viewport.taskbarHeight };
  }

  #rootFontPx(): number {
    return Number.parseFloat(getComputedStyle(document.documentElement).fontSize);
  }

  #openingBox(app: AppManifest): WindowBox {
    return openingBox(app.window, this.#desktopArea(), this.#rootFontPx());
  }

  #serverBox(app: AppManifest): WindowBox {
    return openingBox(app.window, SERVER_AREA, Number.NaN);
  }

  /**
   * Reopen a stored session, bottom window first so the stacking comes back.
   * Boxes are fitted to today's screen; layouts and minimised states return.
   * A window that is already open (the page's own) keeps its arguments and
   * only gets its arrangement back.
   */
  async restore(saved: readonly SessionWindow[]): Promise<void> {
    const area = this.#desktopArea();
    for (const entry of saved) {
      if (this.#windows.get(entry.appId)) this.#windows.focus(entry.appId);
      else if (!(await this.open(entry.appId, { args: entry.args }))) continue;
      const fit = (box: WindowBox) => fitWindowToViewport(box, area);
      // A snapped window snaps again to today's screen; its floating box is fitted.
      const { layout } = entry;
      const box = layout.kind === "snapped" ? snapBox(layout.side, area) : fit(entry.box);
      const restoredLayout = layout.kind === "snapped" ? { ...layout, restore: fit(layout.restore) } : layout;
      this.#windows.arrange(entry.appId, { box, layout: restoredLayout, minimized: entry.minimized });
      // The session's size wins over fitting the content.
      this.pendingFits.delete(entry.appId);
    }
  }

  /** Load an app's code before its first open, so it opens at once. No busy cursor: nothing is waiting on it. */
  async prefetch(appId: string): Promise<void> {
    const app = this.app(appId);
    if (!app || this.component(appId)) return;
    this.#components[appId] = (await app.load()).default;
  }

  #parse(app: AppManifest, args: AppArgs | undefined): AppArgs | undefined {
    return args && app.parseArgs ? app.parseArgs(args) : undefined;
  }

  /** What an app in `windowId` may ask of the desktop; one per window, so apps get a stable prop. */
  shellFor(windowId: string): AppShell {
    let shell = this.#shells.get(windowId);
    if (!shell) {
      shell = {
        apps: this.apps.map(({ id, title, icon }) => ({ id, title, icon })),
        open: (appId, args) => void this.open(appId, { args }),
        close: () => this.#windows.close(windowId),
      };
      this.#shells.set(windowId, shell);
    }
    return shell;
  }

  async #load(appId: string, load: () => Promise<{ default: Component<AppProps> }>): Promise<boolean> {
    if (this.component(appId)) return true;
    this.loading += 1;
    try {
      this.#components[appId] = (await load()).default;
      return true;
    } catch (error) {
      console.error(`Failed to load app "${appId}"`, error);
      return false;
    } finally {
      this.loading -= 1;
    }
  }
}

function sameBox(a: WindowBox, b: WindowBox): boolean {
  return a.x === b.x && a.y === b.y && a.w === b.w && a.h === b.h;
}
