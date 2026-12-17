import icon from "@/assets/icons/apps/pixel/paint.svg?url";
import type { AppManifest } from "@lib/app-shell";

export default {
  route: "/paint/",
  id: "paint",
  order: 6,
  title: "Paint",
  description: "A pixel-art paint program on a retro desktop: draw with mouse, touch or keyboard and save a PNG.",
  icon,
  window: { width: 27, height: 34, fit: "content", at: [0.3, 0.2] },
  load: () => import("./App.svelte"),
} satisfies AppManifest;
