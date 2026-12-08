// Checks the generated llms.txt and llms-full.txt after `pnpm build`.
import { readFileSync, readdirSync } from "node:fs";
import { SIDEBAR, docHref } from "../src/data/nav.ts";

const problems = [];
const check = (ok, message) => ok || problems.push(message);
const index = readFileSync("dist/llms.txt", "utf8");
const full = readFileSync("dist/llms-full.txt", "utf8");

const pages = readdirSync("dist/docs", { recursive: true })
  .filter((file) => file.endsWith("index.html"))
  .map((file) => `https://auditstream.dev/docs/${file.slice(0, -"index.html".length)}`);
check(pages.length >= 17, `only ${pages.length} pages in dist/docs`);
for (const page of pages) {
  check(index.includes(`](${page}): `), `llms.txt does not list ${page}`);
  check(full.includes(`\nSource: ${page}\n`), `llms-full.txt does not have ${page}`);
}
// Each group of the sidebar (src/data/nav.ts) is a section of llms.txt that lists the pages of the group.
const flatten = (page) => [page, ...(page.children ?? []).flatMap(flatten)];
for (const group of SIDEBAR) {
  const start = index.indexOf(`\n## ${group.title}\n`);
  check(start >= 0, `llms.txt has no section ${group.title}`);
  if (start < 0) continue;
  const next = index.indexOf("\n## ", start + 1);
  const section = index.slice(start, next < 0 ? undefined : next);
  for (const page of group.pages.flatMap(flatten)) {
    const link = `](https://auditstream.dev${docHref(page.slug)}): `;
    check(section.includes(link), `llms.txt does not list ${docHref(page.slug)} under ${group.title}`);
  }
}

const prose = full.replace(/^```[\s\S]*?^```$/gm, "").replace(/`[^`\n]+`/g, "");
check(!/<\/?[a-z][^>]*>|&[a-z]+;|&#\d+;/.test(prose), `HTML in llms-full.txt: ${/<\/?[a-z][^>]*>|&[a-z]+;|&#\d+;/.exec(prose)}`);
check(!/\]\((?!https:\/\/|#)/.test(prose), `relative link in llms-full.txt: ${/\[[^\]]*\]\((?!https:\/\/|#)[^)]*\)/.exec(prose)}`);
for (const [name, text] of [["llms.txt", index], ["llms-full.txt", full]]) {
  // Tag characters, bidirectional controls, zero-width characters and other invisible ones.
  const hidden = /[\u{E0000}-\u{E007F}‪-‮⁠-⁩​-‏﻿­]/u.exec(text);
  check(hidden === null, `${name} has the hidden character U+${hidden?.[0].codePointAt(0).toString(16)}`);
  check(text.length > 3000, `${name} has only ${text.length} characters`);
}

for (const problem of problems) console.error(problem);
console.log(`${pages.length} pages, ${full.length} characters in llms-full.txt, ${problems.length} problems`);
process.exitCode = problems.length > 0 ? 1 : 0;
