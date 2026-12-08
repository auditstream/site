// Keeps old links to a section working after its heading was renamed or the section moved.
// src/data/old-anchors.json lists, for each page as it is served now, an old #anchor and where it goes:
// - a heading id on the same page: the build puts an empty <div id="old"> just before that heading;
// - a path with an anchor on another page ("/docs/security/#…"): DocsLayout sends the reader there.
// A page that was renamed keeps its old URL through public/_redirects, which keeps the #anchor, so its
// entries sit under the new path. scripts/check-links.mjs checks every entry against dist/.
import oldAnchors from "../data/old-anchors.json" with { type: "json" };

export { oldAnchors };

const DOCS = "/src/content/docs/";

/** The URL of the docs page built from a Markdown file, or null for any other file. */
export function pageOf(path = "") {
  const at = path.replaceAll("\\", "/").lastIndexOf(DOCS);
  if (at < 0) return null;
  const slug = path.slice(at + DOCS.length).replace(/\.md$/, "");
  return slug === "index" ? "/docs/" : `/docs/${slug}/`;
}

/** The old anchors of a page that moved to another page, as { old: "/docs/page/#new" }. */
export function movedAnchors(page) {
  return Object.fromEntries(Object.entries(oldAnchors[page] ?? {}).filter(([, to]) => to.startsWith("/")));
}

/** Rehype plugin: an empty <div id="old" class="anchor-alias"> before each heading that took over an old anchor. */
export function rehypeOldAnchors() {
  return (tree, file) => {
    const page = pageOf(file?.path);
    const entries = Object.entries(oldAnchors[page] ?? {}).filter(([, to]) => !to.startsWith("/"));
    if (entries.length === 0) return;

    const found = new Map();
    const visit = (node) => {
      for (const [index, child] of (node.children ?? []).entries()) {
        const id = child.properties?.id;
        if (typeof id === "string") found.set(id, { parent: node, child, index });
        visit(child);
      }
    };
    visit(tree);

    for (const [old, to] of entries) {
      if (found.has(old)) throw new Error(`${file.path}: #${old} is still an id on ${page}; remove it from src/data/old-anchors.json`);
      const target = found.get(to);
      if (!target) throw new Error(`${file.path}: src/data/old-anchors.json sends #${old} to #${to}, which ${page} does not have`);
      const { parent, child } = target;
      const alias = { type: "element", tagName: "div", properties: { id: old, className: ["anchor-alias"] }, children: [] };
      parent.children.splice(parent.children.indexOf(child), 0, alias);
    }
  };
}
