import icon from "@/assets/icons/apps/pixel/about.svg?url";
import type { AppManifest } from "@lib/app-shell";

export default {
  route: "/about/",
  id: "about",
  order: 0,
  title: "Me.txt — Notepad",
  description:
    "Who Leif Eggenfellner is: a full-stack developer in Tromsø. Bio, work and education, as a text file on a retro desktop.",
  icon,
  window: { width: 40, height: 30, fit: "reading", at: [0.12, 0.2] },
  load: () => import("./App.svelte"),
} satisfies AppManifest;
