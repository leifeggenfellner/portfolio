import icon from "@/assets/icons/apps/pixel/contact.svg?url";
import type { AppManifest } from "@lib/app-shell";

export default {
  route: "/contact/",
  id: "contact",
  order: 4,
  title: "Contact",
  description: "Write to Leif Eggenfellner from a retro desktop mail window.",
  icon,
  window: { width: 32, height: 26, fit: "content", at: [0.62, 0.35] },
  load: () => import("./App.svelte"),
} satisfies AppManifest;
