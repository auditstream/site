// Checks that the versions in src/data/facts.json, which the pages show, are the latest releases, that the
// snippets pin them, that every version that a page names is released, and that security.txt does not expire soon.
// It runs in `pnpm check` and every week (.github/workflows/facts.yml), so a release that the site misses fails.
import { execFileSync } from "node:child_process";
import { globSync, readFileSync } from "node:fs";

const tags = execFileSync("git", ["ls-remote", "--tags", "https://github.com/auditstream/auditstream"], { encoding: "utf8" });
const tagged = (prefix) => [...tags.matchAll(new RegExp(`refs/tags/${prefix}-v(\\d+\\.\\d+\\.\\d+)$`, "gm"))].map(([, version]) => version);
const npm = await fetch("https://registry.npmjs.org/@auditstream/node").then((response) => response.json());
const pypi = await fetch("https://pypi.org/pypi/auditstream-sdk/json").then((response) => response.json());
const released = { cli: tagged("auditstream"), spec: tagged("spec"), sdk: Object.keys(npm.versions), python: Object.keys(pypi.releases) };

const order = (version) => version.split(".").reduce((sum, part) => sum * 1000 + Number(part), 0);
const latest = Object.fromEntries(
  Object.entries(released).map(([product, versions]) => [product, versions.toSorted((a, b) => order(a) - order(b)).at(-1)]),
);
console.log("latest:", latest);

const facts = JSON.parse(readFileSync("src/data/facts.json", "utf8"));
const V = "(\\d+\\.\\d+\\.\\d+)";
// Where the snippets, which CI compiles and runs, pin the current version of a product.
const current = [
  ["cli", `"auditstream": "${V}"`],
  ["sdk", `"@auditstream/\\w+": "${V}"`],
];
const others = new Set(["0.45.2"]); // Drizzle
const every = new Set([...Object.values(released).flat(), ...others]);

const problems = [];
for (const product of Object.keys(released)) {
  if (facts[product] !== latest[product]) problems.push(`src/data/facts.json: "${product}" is ${facts[product]}, the latest is ${latest[product]}`);
}
const found = new Map();
const files = ["snippets/package.json", ...globSync("src/**/*.{md,astro}")].sort();
for (const file of files) {
  const text = readFileSync(file, "utf8");
  for (const [product, pattern] of file === "snippets/package.json" ? current : []) {
    for (const [match, version] of text.matchAll(new RegExp(pattern, "g"))) {
      found.set(pattern, true);
      if (version !== latest[product]) problems.push(`${file}: "${match}" is not the latest, ${latest[product]}`);
    }
  }
  if (file === "snippets/package.json") continue;
  for (const [version] of text.matchAll(/(?<![\d.])0\.\d+\.\d+(?![\d.]*\d)/g)) {
    if (!every.has(version)) problems.push(`${file}: ${version} is not released`);
  }
}
for (const [, pattern] of current) {
  if (!found.has(pattern)) problems.push(`snippets/package.json does not match ${pattern}: update scripts/check-facts.mjs`);
}

const expires = /^Expires: (.+)$/m.exec(readFileSync("public/.well-known/security.txt", "utf8"));
const days = (Date.parse(expires?.[1] ?? "") - Date.now()) / 86_400_000;
if (!(days >= 30 && days <= 366)) problems.push(`security.txt expires in ${Math.floor(days)} days`);

for (const problem of problems) console.error(problem);
if (problems.length > 0) process.exit(1);
