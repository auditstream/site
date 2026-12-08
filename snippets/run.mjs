// Runs the snippets of the site against DATABASE_URL, an empty database, and checks the actor that
// the history stores for each one. Run extract.mjs and `prisma generate` first.
import { spawnSync } from "node:child_process";
import { globSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import pg from "pg";

const bin = join(import.meta.dirname, "node_modules/.bin");
const agent = "ai_agent:billing-agent";
// Snippet, and the actor of the last event that it makes: an UPDATE to "paid", or the named event.
// Without an actor, it has to run only.
const snippets = {
  "home-prisma": agent,
  "home-drizzle": agent,
  "getting-started-1": "user:usr_42",
  "typescript-1": agent,
  "typescript-2": ["", "invoice.exported"],
  "typescript-3": null,
  "typescript-prisma-1": agent,
  "typescript-prisma-2": "user:usr_42",
  "typescript-drizzle-1": agent,
  "typescript-drizzle-3": "user:usr_42",
  "typescript-http-1": "user:usr_hono",
  "typescript-http-2": "user:usr_express",
  "app/api/invoices/route": "user:usr_next",
  "app/actions": "user:usr_action",
  "app/api/activity/route": "user:usr_feed",
  "python-1": agent,
  "python-2": "user:usr_42",
  "python-3": [agent, "invoice.exported"],
  "python-4": agent,
  "python-5": "user:usr_42",
};
// These need a service that CI does not have, or export what the snippets above use.
const notRun = ["typescript-drizzle-2", "lib/activity", "lib/audit"];

const env = { ...process.env, JWT_SECRET: "not-a-secret" };
const run = (command, args, options = {}) => {
  const { status, error } = spawnSync(command, args, { stdio: "inherit", env, ...options });
  if (status !== 0) throw error ?? new Error(`${command} ${args.join(" ")} failed (${status})`);
};

const fixtures = new Set(globSync("**/*.ts", { cwd: join(import.meta.dirname, "fixtures") }));
const written = globSync("**/*.{ts,py}", { cwd: join(import.meta.dirname, ".out") })
  .filter((file) => !fixtures.has(file) && !file.startsWith("generated/"))
  .map((file) => file.replace(/\.(ts|py)$/, ""));
const known = new Set([...Object.keys(snippets), ...notRun]);
const unknown = written.filter((name) => !known.has(name));
const missing = [...known].filter((name) => !written.includes(name));
if (unknown.length > 0 || missing.length > 0) {
  throw new Error(`update run.mjs: new snippets [${unknown}], missing snippets [${missing}]`);
}

const work = mkdtempSync(join(tmpdir(), "snippets-"));
const client = new pg.Client({ connectionString: process.env.DATABASE_URL });
await client.connect();
try {
  await client.query(
    `CREATE TABLE public.invoice (id text PRIMARY KEY, status text NOT NULL, total numeric NOT NULL DEFAULT 0);
     INSERT INTO public.invoice VALUES ('inv_901', 'draft')`,
  );
  run(join(bin, "auditstream"), ["init", "--migrations", "sql", "--table", "public.invoice"], { cwd: work });
  for (const file of globSync("migrations/*.sql", { cwd: work }).sort()) {
    await client.query(readFileSync(join(work, file), "utf8"));
  }
  for (const [name, expected] of Object.entries(snippets)) {
    await client.query("UPDATE public.invoice SET status = 'draft'");
    if (name.startsWith("python")) run(process.env.PYTHON ?? "python3", [`.out/${name}.py`], { cwd: import.meta.dirname });
    else run(join(bin, "tsx"), [".out/runner.ts", `${name}.ts`], { cwd: import.meta.dirname });
    if (expected !== null) {
      const [actor, op] = [expected, "UPDATE"].flat();
      const { rows } = await client.query(
        `SELECT concat_ws(':', actor->>'type', actor->>'id') AS actor, op, after->>'status' AS status
         FROM auditstream.changes ORDER BY xact_id DESC, id DESC LIMIT 1`,
      );
      const [row] = rows;
      if (row?.actor !== actor || row.op !== op || (op === "UPDATE" && row.status !== "paid")) {
        throw new Error(`${name}: expected ${op} by "${actor}", found ${JSON.stringify(row)}`);
      }
    }
    console.log(`ok: ${name}`);
  }
} finally {
  await client.end();
  rmSync(work, { recursive: true, force: true });
}
