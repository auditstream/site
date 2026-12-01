// Runs the local demo of Getting Started and the plain SQL page as shown, and checks what they print. Needs Docker, psql, the
// CLI in PATH, and port 5432 free. It leaves the container as-demo running.
// Usage: node scripts/run-demo.mjs <directory>
import { spawnSync } from "node:child_process";
import { mkdirSync, readFileSync } from "node:fs";

const read = (page) =>
  [...readFileSync(`src/content/docs/${page}.md`, "utf8").matchAll(/^```bash\n([\s\S]*?)^```$/gm)].map(([, code]) => code);
const blocks = read("getting-started");
const start = blocks.findIndex((code) => code.includes("--name as-demo"));
if (start === -1) throw new Error("Getting Started has no local demo");

const cwd = process.argv[2];
mkdirSync(cwd);
// The last block of the demo follows the one that starts it, in the same terminal.
const script = `${blocks[start]}\necho '--- json'\n${blocks[start + 1]}
echo '--- sql'
export AUDITSTREAM_DATABASE_URL="$APP"
${read("plain-sql").join("\n")}
psql "$APP" -Atc "SELECT op, record_id->>'id', actor->>'id', actor_source FROM auditstream.changes
  WHERE record_id->>'id' = '10' OR source = 'app' ORDER BY id"`;
const { stdout, stderr } = spawnSync("bash", ["-c", script], { cwd, encoding: "utf8" });
console.log(stdout);
console.error(stderr);

const [terminal, json, sql] = stdout.split(/^--- .*\n/m);
const expected = [
  [terminal, /UPDATE +public\.invoice +\{"id":1\} +ai_agent:billing-agent for user:usr_42 +comment +status/],
  [terminal, /INSERT +public\.invoice +\{"id":1\} +user:usr_42 +comment/],
  [stderr, /ERROR: +42501/],
  [json, /"status": ?"paid"/],
  [sql, /^INSERT\|10\|usr_42\|comment\nUPDATE\|10\|usr_42\|set_config\ninvoice\.exported\|10\|usr_42\|comment$/m],
];
for (const [text, pattern] of expected) {
  if (!pattern.test(text ?? "")) throw new Error(`the demo did not print ${pattern}`);
}
if (/secret|password_hash/.test(json)) throw new Error("the demo stored the excluded column");
console.log("ok: demo and plain SQL");
