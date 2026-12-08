// The navigation of the site, in one place. The sidebar groups give the order of the sidebar, of the
// Previous/Next pager and of the sections of llms.txt; the top nav, the footer links and the quick links of
// search and of the 404 page are here too. Every page under src/content/docs/ appears in SIDEBAR exactly once:
// src/lib/docs-nav.ts fails the build otherwise, so no page is left out of the sidebar.
// scripts/check-llms.mjs imports this file with Node, so it holds only TypeScript that Node can strip.

export interface NavPage {
  /** The id of the page in the docs collection: its path under src/content/docs/, without `.md`. */
  slug: string;
  /** The label in the sidebar, the pager and the quick links. */
  title: string;
  children?: NavPage[];
}

export interface NavGroup {
  title: string;
  pages: NavPage[];
}

export interface NavLink {
  label: string;
  href: string;
  /** Leaves the site: the link opens a new tab and shows ↗. */
  external?: boolean;
}

const GITHUB = "https://github.com/auditstream/auditstream";

export const SIDEBAR: NavGroup[] = [
  {
    title: "Start",
    pages: [
      { slug: "index", title: "Overview" },
      { slug: "getting-started", title: "Getting Started" },
    ],
  },
  {
    title: "Integrate",
    pages: [
      {
        slug: "typescript",
        title: "TypeScript",
        children: [
          { slug: "typescript/prisma", title: "Prisma" },
          { slug: "typescript/drizzle", title: "Drizzle" },
          { slug: "typescript/nextjs", title: "Next.js" },
          { slug: "typescript/http", title: "Hono & Express" },
          { slug: "typescript/activity-feed", title: "Activity Feed" },
        ],
      },
      { slug: "python", title: "Python" },
      { slug: "plain-sql", title: "Plain SQL" },
    ],
  },
  {
    title: "Operate",
    pages: [
      { slug: "cli", title: "CLI & Day-2 Operations" },
      { slug: "poolers", title: "Cloud & Poolers" },
    ],
  },
  {
    title: "Understand",
    pages: [
      { slug: "capture", title: "How Capture Works" },
      { slug: "security", title: "Security" },
      { slug: "wire-format", title: "Wire Format & Spec" },
    ],
  },
  {
    title: "Evaluate",
    pages: [
      { slug: "compare", title: "Comparisons" },
      { slug: "benchmarks", title: "Benchmarks & Limits" },
      { slug: "roadmap", title: "Status & roadmap" },
    ],
  },
];

/** The header, on desktop and in the mobile menu: four links, then search and the theme toggle. */
export const TOP_NAV: NavLink[] = [
  { label: "Docs", href: "/docs/" },
  { label: "Compare", href: "/docs/compare/" },
  { label: "Benchmarks", href: "/docs/benchmarks/" },
  { label: "GitHub", href: GITHUB, external: true },
];

/** The footer of the home page, the docs and the 404 page. */
export const FOOTER: NavLink[] = [
  { label: "Docs", href: "/docs/" },
  { label: "Status & roadmap", href: "/docs/roadmap/" },
  { label: "Security", href: "/docs/security/" },
  { label: "Releases", href: `${GITHUB}/releases`, external: true },
  { label: "MIT License", href: `${GITHUB}/blob/main/LICENSE`, external: true },
  { label: "GitHub", href: GITHUB, external: true },
];

/** The pages that search offers before the reader types, and that the 404 page links. */
export const QUICK_LINKS: string[] = ["getting-started", "typescript", "python", "cli", "poolers", "benchmarks"];

export function docHref(slug: string): string {
  return slug === "index" ? "/docs/" : `/docs/${slug}/`;
}

/** The link of `links` that `path` is under: the longest internal href that starts it. */
export function activeLink(path: string, links: NavLink[]): NavLink | undefined {
  const normalized = path.endsWith("/") ? path : `${path}/`;
  return links
    .filter((link) => !link.external && normalized.startsWith(link.href))
    .sort((a, b) => b.href.length - a.href.length)[0];
}
