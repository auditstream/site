// Keeps the pages from naming facts that go stale on their own. Runs offline, in `pnpm check`.
// - The current versions come from src/data/facts.json through placeholders such as {{cli}}: no page names
//   an Auditstream version, in prose or in code. A version is history; the changelogs keep it.
// - No page names a date outside code: "on 2026-12-01" or "December 1, 2026" is out of date the next day.
// Benchmarks & Limits (benchmarks.md) is the exception: each run names its version and date, with its output.
import { globSync, readFileSync } from "node:fs";

const EXEMPT = new Set(["src/content/docs/benchmarks.md"]);
const THIRD_PARTY = new Set(["0.45.2"]); // Drizzle
const MONTH = "(?:January|February|March|April|May|June|July|August|September|October|November|December)";
const DATE = new RegExp(`\\b\\d{4}-[01]\\d-[0-3]\\d\\b|\\b${MONTH}(?: [0-3]?\\d,)? \\d{4}\\b`, "g");

const problems = [];
const files = globSync("src/**/*.{md,astro,ts,mjs}").sort();
for (const file of files) {
  if (EXEMPT.has(file)) continue;
  const text = readFileSync(file, "utf8");
  const lines = text.split("\n");
  let fenced = false;
  let frontmatter = file.endsWith(".md") && lines[0] === "---";
  lines.forEach((line, i) => {
    const where = `${file}:${i + 1}`;
    for (const [version] of line.matchAll(/(?<![\w.])v?0\.\d+\.\d+(?![\d.]*\d)/g)) {
      if (!THIRD_PARTY.has(version.replace(/^v/, ""))) problems.push(`${where}: names the version ${version}; use a placeholder such as {{cli}}, or drop it`);
    }
    if (frontmatter) {
      if (i > 0 && line === "---") frontmatter = false;
      else if (/\{\{/.test(line)) problems.push(`${where}: placeholders are not filled in the front matter`);
      return;
    }
    if (!file.endsWith(".md")) return;
    if (/^\s*```/.test(line)) {
      fenced = !fenced;
      return;
    }
    if (fenced) return;
    const prose = line.replace(/`[^`]*`/g, "").replace(/\]\([^)]*\)|href="[^"]*"/g, "");
    for (const [date] of prose.matchAll(DATE)) {
      problems.push(`${where}: names the date "${date}"; say what is true without it, or put it on Benchmarks & Limits`);
    }
  });
}

for (const problem of problems) console.error(problem);
console.log(`check-evergreen: ${files.length - EXEMPT.size} files, ${problems.length} problems`);
if (problems.length > 0) process.exit(1);
