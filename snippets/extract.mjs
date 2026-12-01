// Writes every TypeScript and Python snippet of the site to .out/. The TypeScript goes next to the modules of fixtures/
// that the snippets import. A snippet whose first line is a path comment gets that path. The others are named
// after their page and their position in it, such as typescript-prisma-1.ts. The code that checks/ has
// for a snippet is added to its end.
import { cpSync, existsSync, globSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";

const out = join(import.meta.dirname, ".out");
const src = join(import.meta.dirname, "../src");
rmSync(out, { recursive: true, force: true });
cpSync(join(import.meta.dirname, "fixtures"), out, { recursive: true });

const write = (name, code) => {
  const file = /^\/\/ ([\w/.-]+\.ts)\n/.exec(code)?.[1] ?? `${name}.ts`;
  const path = join(out, file);
  const check = join(import.meta.dirname, "checks", file.replaceAll("/", "-"));
  mkdirSync(dirname(path), { recursive: true });
  // `export {}` makes every snippet a module of its own.
  const end = existsSync(check) ? readFileSync(check, "utf8") : "\nexport {};\n";
  writeFileSync(path, `${code}${end}`);
};

let count = 0;
for (const file of globSync("content/docs/**/*.md", { cwd: src }).sort()) {
  const page = file.slice("content/docs/".length, -".md".length).replaceAll("/", "-");
  const blocks = readFileSync(join(src, file), "utf8").matchAll(/^```ts\n([\s\S]*?)^```$/gm);
  for (const [index, [, code]] of [...blocks].entries()) {
    write(`${page}-${index + 1}`, code);
    count += 1;
  }
}
const home = readFileSync(join(src, "pages/index.astro"), "utf8");
for (const tab of ["prisma", "drizzle"]) {
  const code = new RegExp(`const ${tab}Raw = \`([^\`]*)\`;`).exec(home);
  if (!code) throw new Error(`src/pages/index.astro has no ${tab} snippet`);
  write(`home-${tab}`, code[1]);
  count += 1;
}

// Each Python snippet follows the ones before it, and takes `conn` and `DATABASE_URL` from here.
let python = 'import os\nimport psycopg\n\nDATABASE_URL = os.environ["DATABASE_URL"]\n';
const blocks = readFileSync(join(src, "content/docs/python.md"), "utf8").matchAll(/^```python\n([\s\S]*?)^```$/gm);
for (const [index, [, code]] of [...blocks].entries()) {
  python += `
conn = psycopg.connect(DATABASE_URL, autocommit=True)
conn.execute("UPDATE public.invoice SET status = 'draft'")
${code}`;
  writeFileSync(join(out, `python-${index + 1}.py`), python);
  count += 1;
}
console.log(`${count} snippets`);
