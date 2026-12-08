// Checks the links of the built site, after `pnpm build`:
// - every internal href of dist/ reaches a page, and its #anchor is an id on that page;
// - no internal href needs public/_redirects: link the page where it is now;
// - every entry of src/data/old-anchors.json works: old links to a renamed section, or to a page that
//   public/_redirects sends on, land on the section that replaced it.
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { oldAnchors } from "../src/lib/old-anchors.mjs";

const dist = join(import.meta.dirname, "../dist");
const htmlFiles = readdirSync(dist, { recursive: true }).filter((f) => f.endsWith(".html"));
const redirects = new Map(
  readFileSync(join(dist, "_redirects"), "utf8")
    .split("\n")
    .map((line) => line.trim().split(/\s+/))
    .filter((parts) => parts.length >= 2 && parts[0].startsWith("/")),
);

const decode = (s) =>
  s.replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">");

function fileFor(path) {
  const p = decodeURIComponent(path);
  const candidates = p.endsWith("/") ? [join(dist, p, "index.html")] : [join(dist, p), join(dist, p, "index.html"), join(dist, `${p}.html`)];
  return candidates.find((c) => existsSync(c) && statSync(c).isFile());
}

const ids = new Map();
function idsOf(file) {
  if (!ids.has(file)) {
    const html = readFileSync(file, "utf8");
    ids.set(file, new Set([...html.matchAll(/\s(?:id|name)="([^"]*)"/g)].map((m) => decode(m[1]))));
  }
  return ids.get(file);
}

const problems = [];
let hrefs = 0;
for (const rel of htmlFiles) {
  const html = readFileSync(join(dist, rel), "utf8");
  const page = "/" + rel.replace(/\\/g, "/").replace(/index\.html$/, "");
  for (const [, value] of html.matchAll(/\shref="([^"]*)"/g)) {
    const href = decode(value);
    if (/^(https?:|mailto:|tel:|data:|javascript:)/.test(href) || href.startsWith("//")) continue;
    hrefs += 1;
    let [path, anchor] = href.split("#");
    path = path === "" ? page : new URL(path, `https://x${page}`).pathname;
    const file = fileFor(path);
    if (!file) {
      problems.push(redirects.has(path) ? `${page}: ${href} goes through _redirects; link ${redirects.get(path)}` : `${page}: ${href} has no page`);
      continue;
    }
    if (anchor && file.endsWith(".html") && !idsOf(file).has(decodeURIComponent(anchor))) {
      problems.push(`${page}: ${href} has no #${anchor} on ${path}`);
    }
  }
}

let entries = 0;
for (const [page, anchors] of Object.entries(oldAnchors)) {
  const file = fileFor(page);
  if (!file) {
    problems.push(`src/data/old-anchors.json: no page ${page}`);
    continue;
  }
  for (const [old, to] of Object.entries(anchors)) {
    entries += 1;
    if (!to.startsWith("/")) {
      if (!idsOf(file).has(old)) problems.push(`src/data/old-anchors.json: ${page} has no #${old}`);
      continue;
    }
    const [path, anchor] = to.split("#");
    const target = fileFor(path);
    if (!target || !anchor || !idsOf(target).has(anchor)) problems.push(`src/data/old-anchors.json: ${page}#${old} goes to ${to}, which does not exist`);
    // DocsLayout writes the moved anchors of the page into its redirect script as `const moved = {…};`.
    const moved = JSON.parse(/const moved = (\{.*?\});/.exec(readFileSync(file, "utf8"))?.[1] ?? "{}");
    if (moved[old] !== to) problems.push(`src/data/old-anchors.json: ${page} does not send #${old} on to ${to}`);
  }
}

console.log(`${htmlFiles.length} pages, ${hrefs} internal links, ${entries} old anchors, ${problems.length} problems`);
for (const problem of problems) console.log(`  ${problem}`);
process.exitCode = problems.length ? 1 : 0;
