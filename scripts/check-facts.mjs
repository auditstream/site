// Checks that the Auditstream versions that the pages name are released, that the current ones are the
// latest, and that security.txt does not expire soon.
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

// Where the pages name the current version of a product.
const V = "(\\d+\\.\\d+\\.\\d+)";
const current = [
  ["cli", `<strong>CLI</strong> v${V}`],
  ["cli", `\`auditstream\` v${V}`],
  ["cli", `auditstream-v${V}`],
  ["cli", `auditstream/auditstream:${V}`],
  ["cli", `version: "${V}"`],
  ["cli", `softwareVersion: "${V}"`],
  ["cli", `"auditstream": "${V}"`],
  ["sdk", `<strong>TypeScript SDK</strong> v${V}`],
  ["sdk", `@auditstream/\\*\`? v${V}`],
  ["sdk", `\`@auditstream/node\` v${V}`],
  ["sdk", `[Pp]ackages? \\(v${V}\\)`],
  ["sdk", `SDK \\(\`v${V}\`\\)`],
  ["sdk", `"@auditstream/\\w+": "${V}"`],
  ["python", `<strong>Python SDK</strong> v${V}`],
  ["spec", `spec-v${V}`],
  ["spec", `[Ss]pecification \\(\`v${V}\``],
];
const others = new Set(["0.45.2"]); // Drizzle
const every = new Set([...Object.values(released).flat(), ...others]);

const problems = [];
const found = new Map();
const files = ["snippets/package.json", ...globSync("src/**/*.{md,astro}")].sort();
for (const file of files) {
  const text = readFileSync(file, "utf8");
  for (const [product, pattern] of current) {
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
  if (!found.has(pattern)) problems.push(`no page matches ${pattern}: update scripts/check-facts.mjs`);
}

const expires = /^Expires: (.+)$/m.exec(readFileSync("public/.well-known/security.txt", "utf8"));
const days = (Date.parse(expires?.[1] ?? "") - Date.now()) / 86_400_000;
if (!(days >= 30 && days <= 366)) problems.push(`security.txt expires in ${Math.floor(days)} days`);

for (const problem of problems) console.error(problem);
if (problems.length > 0) process.exit(1);
