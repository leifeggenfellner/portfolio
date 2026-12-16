import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { skipBoot } from "./helpers";
import type { Page } from "@playwright/test";

const VISITED_KEY = "retro-os:visited";

async function visit(page: Page, { returning }: { returning: boolean }) {
  await page.addInitScript(
    ({ key, returning }) => {
      if (returning) localStorage.setItem(key, "true");
    },
    { key: VISITED_KEY, returning },
  );
  await page.goto("/");
}

const bios = (page: Page) => page.locator(".boot-frame");
const splash = (page: Page) => page.locator(".outrun-splash-root");
const desktopIcon = (page: Page) => page.locator("main ul").getByRole("link", { name: "Settings" });

test(
  "a first visit plays the BIOS, then the splash, then the desktop",
  { tag: ["@webkit", "@mobile"] },
  async ({ page }, testInfo) => {
    test.skip(
      testInfo.project.name === "reduced-motion",
      "reduced motion holds the splash for 300ms, too briefly to inspect",
    );
    await visit(page, { returning: false });
    await expect(bios(page)).toBeVisible();
    await expect(splash(page)).toBeVisible({ timeout: 5_000 });
    await expect(splash(page)).toHaveAttribute("data-sun-rise", "");
    await expect(splash(page).locator("[data-horizon]")).toHaveAttribute("aria-hidden", "true");
    await expect(splash(page)).toHaveCount(0, { timeout: 5_000 });
    await expect(desktopIcon(page)).toBeVisible();
    expect(await page.evaluate((key) => localStorage.getItem(key), VISITED_KEY)).toBe("true");
  },
);

test(
  "a returning visitor skips the BIOS and reaches the desktop quickly",
  { tag: ["@webkit", "@motion"] },
  async ({ page }, testInfo) => {
    test.skip(
      testInfo.project.name === "reduced-motion",
      "reduced motion holds the splash for 300ms, too briefly to inspect",
    );
    await visit(page, { returning: true });
    await expect(splash(page)).toBeVisible();
    await expect(bios(page)).toHaveCount(0);
    await expect(splash(page)).not.toHaveAttribute("data-sun-rise");
    // The splash is ~1.1s; CI runners without a GPU paint the canvas in
    // software and fire timers late, so allow the same margin as a first visit.
    await expect(splash(page)).toHaveCount(0, { timeout: 5_000 });
    await expect(desktopIcon(page)).toBeVisible();
  },
);

test("a skip key during the BIOS goes straight to the desktop", { tag: ["@webkit"] }, async ({ page }) => {
  await visit(page, { returning: false });
  await skipBoot(page);
  await expect(desktopIcon(page)).toBeVisible();
  await expect(splash(page)).toHaveCount(0);
  await expect(bios(page)).toHaveCount(0);
});

// With sounds on, the splash waits for a gesture so the boot chime can play;
// a gate that never opened would strand the visitor on the boot screen.
test("with sounds on, the splash waits at a ready gate and Enter goes on with the chime", async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem("retro-os:settings", JSON.stringify({ sounds: "quiet" }));
    // Count the oscillators the cues start, to hear the chime without speakers.
    const w = window as unknown as { oscillators: number };
    w.oscillators = 0;
    const create = AudioContext.prototype.createOscillator;
    AudioContext.prototype.createOscillator = function (this: AudioContext) {
      w.oscillators += 1;
      return create.call(this);
    };
  });
  await visit(page, { returning: true });
  const start = splash(page).getByRole("button", { name: "Press Enter or click to start" });
  await expect(start).toBeFocused({ timeout: 5_000 });
  await expect(page.locator("main")).toHaveAttribute("inert", "");
  const axe = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze();
  expect(axe.violations).toEqual([]);

  await page.keyboard.press("Enter");
  await expect(splash(page)).toHaveCount(0);
  await expect(desktopIcon(page)).toBeVisible();
  await expect
    .poll(() => page.evaluate(() => (window as unknown as { oscillators: number }).oscillators))
    .toBeGreaterThan(0);
});
