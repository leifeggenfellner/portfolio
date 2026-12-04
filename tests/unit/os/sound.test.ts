import { afterEach, expect, it, vi } from "vitest";
import { Sound } from "@lib/os/sound.svelte";

// Just enough of an AudioContext for the service: it never reaches real audio.
function fakeContext() {
  const ctx = {
    state: "suspended" as AudioContextState,
    destination: {},
    createGain: () => ({ gain: { value: 0 }, connect: () => {} }),
    resume: vi.fn(async () => {
      ctx.state = "running";
    }),
  };
  return ctx;
}

function setup() {
  const ctx = fakeContext();
  const create = vi.fn(() => ctx as unknown as AudioContext); // a stand-in, not a real context
  const render = vi.fn();
  return { ctx, create, render, sound: new Sound(create, render) };
}

afterEach(() => {
  Object.defineProperty(document, "hidden", { configurable: true, value: false });
});

it("stays silent, and creates no audio context, until sounds are turned on", async () => {
  const { create, render, sound } = setup();
  await sound.unlock();
  sound.play("click");
  expect(create).not.toHaveBeenCalled();
  expect(render).not.toHaveBeenCalled();
});

it("plays once turned on and unlocked by a gesture, and not in a hidden tab", async () => {
  const { render, sound } = setup();
  sound.setLevel("medium");
  sound.play("click");
  expect(render).not.toHaveBeenCalled();

  await sound.unlock();
  sound.play("click");
  expect(render).toHaveBeenCalledTimes(1);

  Object.defineProperty(document, "hidden", { configurable: true, value: true });
  sound.play("click");
  expect(render).toHaveBeenCalledTimes(1);
});

it("goes quiet again when turned off", async () => {
  const { render, sound } = setup();
  sound.setLevel("loud");
  await sound.unlock();
  sound.setLevel("off");
  sound.play("boom");
  expect(render).not.toHaveBeenCalled();
});
