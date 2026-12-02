// Runs the CLI that run-install.mjs installed against a local PostgreSQL on macOS or Windows:
// `init`, the generated migration, a write with an actor, and `export`. The page says the CLI runs on
// Linux, macOS and Windows; the other jobs of the CI run it against PostgreSQL on Linux only.
// Usage: node scripts/run-export.mjs   (after run-install.mjs, on a GitHub macOS or Windows runner)
import { spawnSync } from "node:child_process";
import { mkdtempSync, readdirSync, readFileSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { delimiter, join } from "node:path";

const windows = process.platform === "win32";
const PORT = "54329";
const URL = `postgres://postgres@127.0.0.1:${PORT}/postgres`;
// {"type":"user","id":"usr_42"}, as in the demo of Getting Started.
const ACTOR = "eyJ0eXBlIjoidXNlciIsImlkIjoidXNyXzQyIn0";

function run(command, args, options = {}) {
  console.log(`$ ${[command, ...args].join(" ")}`);
  const result = spawnSync(command, args, { stdio: "inherit", ...options });
  if (result.status !== 0) throw new Error(`${command} exited with ${result.status ?? result.signal}`);
}

// The Windows images ship PostgreSQL and name its bin directory in PGBIN; macOS installs it.
let bin = process.env.PGBIN;
if (!windows && !bin) {
  run("brew", ["install", "postgresql@17"], { env: { ...process.env, HOMEBREW_NO_AUTO_UPDATE: "1" } });
  bin = join(spawnSync("brew", ["--prefix", "postgresql@17"], { encoding: "utf8" }).stdout.trim(), "bin");
}
if (!bin) throw new Error("no PostgreSQL: PGBIN is not set");
const pg = (name) => join(bin, windows ? `${name}.exe` : name);

const work = mkdtempSync(join(tmpdir(), "auditstream-export-"));
const data = join(work, "data");
run(pg("initdb"), ["-D", data, "-U", "postgres", "-A", "trust", "-E", "UTF8", "--no-locale"]);
run(pg("pg_ctl"), ["-D", data, "-l", join(work, "postgres.log"), "-o", `-p ${PORT} -c listen_addresses=127.0.0.1 -c unix_socket_directories=`, "-w", "start"]);

try {
  const psql = (...args) => run(pg("psql"), [URL, "-X", "-v", "ON_ERROR_STOP=1", ...args], { cwd: work });
  // A reader opens a new terminal, which has the directory of the installers in PATH.
  const PATH = [join(homedir(), ".cargo", "bin"), process.env.PATH ?? process.env.Path].join(delimiter);
  const auditstream = (args) =>
    run(`auditstream --database-url ${URL} ${args}`, [], { cwd: work, shell: true, env: { ...process.env, PATH, Path: PATH } });

  psql("-c", "CREATE TABLE public.invoice (id int PRIMARY KEY, status text NOT NULL)");
  auditstream("init --migrations sql --table public.invoice");
  const migration = readdirSync(join(work, "migrations")).find((name) => name.endsWith("_auditstream.sql"));
  if (!migration) throw new Error("init wrote no migration");
  psql("-f", join("migrations", migration));
  psql("-c", `INSERT INTO public.invoice VALUES (1, 'draft') /*auditstream='${ACTOR}'*/`);
  psql("-c", `UPDATE public.invoice SET status = 'paid' WHERE id = 1 /*auditstream='${ACTOR}'*/`);
  auditstream("verify");
  auditstream("export --format jsonl --output audit.jsonl --cursor-file cursor.json");

  const events = readFileSync(join(work, "audit.jsonl"), "utf8").trim().split("\n").map((line) => JSON.parse(line));
  console.log(events);
  const ops = events.map((event) => event.op).join(",");
  if (ops !== "INSERT,UPDATE") throw new Error(`expected INSERT,UPDATE, exported ${ops}`);
  for (const event of events) {
    if (event.actor?.id !== "usr_42") throw new Error(`expected the actor usr_42, got ${JSON.stringify(event.actor)}`);
  }
  console.log(`${process.platform}: exported ${events.length} events with their actor`);
} finally {
  spawnSync(pg("pg_ctl"), ["-D", data, "-m", "fast", "stop"], { stdio: "inherit" });
}
