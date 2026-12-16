import icon from "@/assets/icons/apps/pixel/minesweeper.svg?url";
import type { AppManifest } from "@lib/app-shell";

export default {
  route: "/minesweeper/",
  id: "minigame",
  order: 5,
  title: "Minesweeper",
  description: "Minesweeper on a retro desktop, playable with mouse, touch or keyboard.",
  icon,
  window: { width: 19, height: 29, fit: "content", at: [0.75, 0.12] },
  load: () => import("./App.svelte"),
} satisfies AppManifest;
