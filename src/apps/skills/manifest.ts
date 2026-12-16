import icon from "@/assets/icons/apps/pixel/skills.svg?url";
import type { AppManifest } from "@lib/app-shell";

export default {
  route: "/skills/",
  id: "skills",
  order: 3,
  title: "Skills Matrix",
  description: "Leif Eggenfellner's skills, without self-ratings: each one names where it has been used.",
  icon,
  window: { width: 40, height: 22, fit: "content", at: [0.58, 0.55] },
  load: () => import("./App.svelte"),
} satisfies AppManifest;
