import icon from "@/assets/icons/apps/pixel/terminal.svg?url";
import type { AppManifest } from "@lib/app-shell";

/** Terminal commands worth a palette entry; each runs in the Terminal window. */
const COMMANDS = [
  "help",
  "neofetch",
  "whoami",
  "cat about.txt",
  "cat cv.txt",
  "ls projects",
  "fortune",
  "matrix",
  "pipes",
];

export default {
  route: "/terminal/",
  id: "terminal",
  order: 2,
  title: "Terminal",
  description: "A working terminal on a retro desktop: cat the CV, ls the projects, run neofetch, matrix or pipes.",
  icon,
  window: { width: 56, height: 29, fit: "reading", at: [0.45, 0.3] },
  load: () => import("./App.svelte"),
  parseArgs: ({ command }) => (command ? { command } : undefined),
  commands: COMMANDS.map((command) => ({ label: command, args: { command } })),
} satisfies AppManifest;
