import { type CollectionEntry, getCollection } from "astro:content";
import { type NavPage, SIDEBAR, docHref } from "../data/nav";

type Doc = CollectionEntry<"docs">;

export interface DocsNavPage {
  slug: string;
  /** The label from src/data/nav.ts. */
  title: string;
  href: string;
  doc: Doc;
  children: DocsNavPage[];
}

export interface DocsNavGroup {
  title: string;
  pages: DocsNavPage[];
}

/**
 * The sidebar of src/data/nav.ts with the page of each entry. `pages` lists every page in sidebar order,
 * each parent before its children. Throws when a page is missing from nav.ts, or nav.ts names a page that
 * does not exist or names one twice, so the build fails instead of shipping a page nobody can reach.
 */
export async function docsNav(): Promise<{ groups: DocsNavGroup[]; pages: DocsNavPage[] }> {
  const docs = new Map((await getCollection("docs")).map((doc) => [doc.id, doc]));
  const listed = new Set<string>();

  const resolve = (page: NavPage): DocsNavPage => {
    if (listed.has(page.slug)) throw new Error(`src/data/nav.ts lists the page "${page.slug}" twice.`);
    listed.add(page.slug);
    const doc = docs.get(page.slug);
    if (!doc) {
      throw new Error(`src/data/nav.ts lists "${page.slug}", but src/content/docs/${page.slug}.md does not exist.`);
    }
    return {
      slug: page.slug,
      title: page.title,
      href: docHref(page.slug),
      doc,
      children: (page.children ?? []).map(resolve),
    };
  };

  const groups = SIDEBAR.map((group) => ({ title: group.title, pages: group.pages.map(resolve) }));
  const missing = [...docs.keys()].filter((id) => !listed.has(id));
  if (missing.length > 0) {
    throw new Error(
      `Add ${missing.map((id) => `src/content/docs/${id}.md`).join(", ")} to src/data/nav.ts: ` +
        "a page that the sidebar does not list cannot be reached.",
    );
  }

  const flatten = (page: DocsNavPage): DocsNavPage[] => [page, ...page.children.flatMap(flatten)];
  return { groups, pages: groups.flatMap((group) => group.pages.flatMap(flatten)) };
}
