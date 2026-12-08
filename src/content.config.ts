import { defineCollection, z } from "astro:content";
import { glob } from "astro/loaders";

// A page's place in the sidebar, the pager and llms.txt comes from src/data/nav.ts, not from its front matter.
const docs = defineCollection({
  loader: glob({ pattern: "**/*.md", base: "./src/content/docs" }),
  schema: z.object({
    title: z.string(),
    description: z.string(),
    badge: z.string().optional(),
  }),
});

export const collections = { docs };
