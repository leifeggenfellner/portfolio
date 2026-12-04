import { expect, test } from "@playwright/test";
import { openApp, openDesktop } from "./helpers";
import type { Page } from "@playwright/test";

async function toggleThemeFromDesktop(page: Page) {
  await page.locator("main").click({ button: "right", position: { x: 900, y: 450 } });
  await page.getByRole("menuitem", { name: /Dark Theme/ }).click();
}

test.describe("degauss", () => {
  test.skip(({ isMobile }) => isMobile, "uses the desktop context menu");

  test("is skipped under reduced motion", { tag: ["@motion"] }, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await openDesktop(page);
    await toggleThemeFromDesktop(page);
    await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
    expect(await page.locator("html").getAttribute("data-degaussing")).toBeNull();
  });
});

test.describe("screensaver", () => {
  test.beforeEach(async ({ page, isMobile }) => {
    test.skip(isMobile, "phones have no screensaver; they stay lightweight");
    await page.clock.install();
  });

  test("starts after the idle delay and wakes on a key without passing it on", async ({ page }) => {
    await openDesktop(page, { settings: { screensaver: "1" } });
    const win = await openApp(page, "minigame");
    // The installed clock still runs at real speed between steps, so leave a
    // margin: 59 s plus a slow second of real time already reached the minute.
    await page.clock.fastForward("00:50");
    await expect(page.locator("[data-screensaver]")).toHaveCount(0);
    await page.clock.fastForward("00:11");
    await expect(page.locator("[data-screensaver]")).toBeVisible();
    // Styled, not just present: its CSS once went missing from the build unnoticed.
    await expect(page.locator("[data-screensaver]")).toHaveCSS("position", "fixed");

    // Escape would close the focused window; the wake key must be swallowed.
    await page.keyboard.press("Escape");
    await expect(page.locator("[data-screensaver]")).toHaveCount(0);
    await expect(win).toBeVisible();
  });

  test("waits while a field holds a draft, and can be turned off", async ({ page }) => {
    await openDesktop(page, { settings: { screensaver: "1" } });
    const terminal = await openApp(page, "terminal");
    await terminal.getByRole("textbox").fill("ls -la");
    await page.clock.fastForward("02:00");
    await expect(page.locator("[data-screensaver]")).toHaveCount(0);

    await terminal.getByRole("textbox").fill("");
    await page.clock.fastForward("01:01");
    await expect(page.locator("[data-screensaver]")).toBeVisible();
  });

  // The clock is fake until here, which also holds animation frames; let real
  // time run once the screensaver is up so the 3D scene can load and draw.
  async function idleIntoScreensaver(page: Page) {
    await openDesktop(page, { settings: { screensaver: "1" } });
    await page.clock.fastForward("01:01");
    await page.clock.resume();
    const saver = page.locator("[data-screensaver]");
    await expect(saver).toBeVisible();
    return saver;
  }

  // CI's Chromium renders WebGL on SwiftShader. Some local builds can't
  // (Nix's Chromium among them); skip there, never on CI.
  async function skipWithoutWebGL(page: Page) {
    await page.goto("/404");
    const gl = await page.evaluate(() => document.createElement("canvas").getContext("webgl2") !== null);
    test.skip(!gl && !process.env.CI, "no WebGL in this local browser");
  }

  test("drives the 3D highway, and wakes from it", async ({ page }) => {
    await skipWithoutWebGL(page);
    const saver = await idleIntoScreensaver(page);
    await expect(saver).toHaveAttribute("data-screensaver-scene", "drive", { timeout: 15_000 });
    await expect(saver.locator("canvas")).toHaveCount(2);
    await page.keyboard.press("Space");
    await expect(saver).toHaveCount(0);
  });

  test("shows a still frame of the highway under reduced motion", async ({ page }) => {
    await skipWithoutWebGL(page);
    await page.emulateMedia({ reducedMotion: "reduce" });
    const saver = await idleIntoScreensaver(page);
    await expect(saver).toHaveAttribute("data-screensaver-scene", "still", { timeout: 15_000 });
  });

  test("keeps the 2D screensaver when WebGL is missing", async ({ page }) => {
    await page.addInitScript(() => {
      const getContext = HTMLCanvasElement.prototype.getContext;
      // @ts-expect-error -- the overloads can't be restated; this only refuses WebGL
      HTMLCanvasElement.prototype.getContext = function (type: string, ...rest: unknown[]) {
        return type.startsWith("webgl") ? null : getContext.call(this, type, ...rest);
      };
    });
    const saver = await idleIntoScreensaver(page);
    await expect(saver.locator(".horizon-canvas")).toBeVisible();
    await page.waitForTimeout(1500);
    await expect(saver).toHaveAttribute("data-screensaver-scene", "2d");
    await page.keyboard.press("Space");
    await expect(saver).toHaveCount(0);
  });

  test("never starts when set to Never", async ({ page }) => {
    await openDesktop(page, { settings: { screensaver: "never" } });
    await page.clock.fastForward("15:00");
    await expect(page.locator("[data-screensaver]")).toHaveCount(0);
  });
});

test.describe("lock screen", () => {
  test.beforeEach(async ({ page, isMobile }) => {
    test.skip(!isMobile, "only phones get the lock screen");
    await page.clock.install();
  });

  test(
    "locks a phone after the idle delay, and the unlocking tap goes no further",
    { tag: ["@mobile"] },
    async ({ page }) => {
      await openDesktop(page, { settings: { screensaver: "1" } });
      const url = page.url();
      // Margin as above: the installed clock still runs between steps.
      await page.clock.fastForward("00:50");
      await expect(page.locator("[data-lock-screen]")).toHaveCount(0);
      await page.clock.fastForward("00:11");
      const lock = page.locator("[data-lock-screen]");
      await expect(lock).toBeVisible();
      await expect(lock.locator("[data-lock-time]")).toHaveText(/\d/);
      await expect(page.locator("[data-screensaver]")).toHaveCount(0);

      // Tap where a desktop icon (a link) sits: the tap unlocks and nothing else.
      const icon = page.locator("[data-app-id]").first();
      const box = await icon.boundingBox();
      if (!box) throw new Error("no desktop icon to tap");
      await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2);
      await page.clock.runFor(1000);
      await expect(lock).toHaveCount(0);
      expect(page.url()).toBe(url);
      await expect(page.locator("[data-window-id]")).toHaveCount(0);
    },
  );
});
