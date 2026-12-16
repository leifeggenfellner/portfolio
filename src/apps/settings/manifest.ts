import icon from "@/assets/icons/apps/pixel/settings.svg?url";
import type { AppManifest } from "@lib/app-shell";

export default {
  route: "/settings/",
  id: "settings",
  order: 6,
  title: "Settings",
  description: "Settings for the RETRO//OS desktop: theme, CRT effect, grid speed, icons, cursors and the screensaver.",
  icon,
  window: { width: 28, height: 26, fit: "content", at: [0.86, 0.2] },
  load: () => import("./App.svelte"),
} satisfies AppManifest;
