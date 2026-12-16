import icon from "@/assets/icons/apps/pixel/projects.svg?url";
import type { AppManifest } from "@lib/app-shell";

export default {
  route: "/projects/",
  id: "projects",
  order: 1,
  title: "Projects",
  description:
    "Projects by Leif Eggenfellner, browsed in a retro file explorer: what each is, the stack, and links to the code.",
  icon,
  window: { width: 50, height: 32, fit: "reading", at: [0.32, 0.4] },
  load: () => import("./App.svelte"),
  parseArgs: ({ project }) => (project ? { project } : undefined),
  subpath: {
    toArgs: (rest) => (rest ? { project: rest } : undefined),
    fromArgs: (args) => args.project,
  },
  routes: async () => {
    const [{ PROJECTS }, { projectLd }] = await Promise.all([
      import("virtual:content/projects"),
      import("@lib/structured-data"),
    ]);
    return PROJECTS.map((p) => ({
      path: `/projects/${p.slug}/` as const,
      args: { project: p.slug },
      title: p.name,
      description: `${p.tagline} ${p.summary}`,
      image: p.cover,
      jsonLd: (page: URL, site: URL) => projectLd(p, page, site),
    }));
  },
} satisfies AppManifest;
