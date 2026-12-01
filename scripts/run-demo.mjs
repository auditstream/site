// Runs the local demo of Getting Started as shown and checks what it prints. Needs Docker, psql, the
// CLI in PATH, and port 5432 free. It leaves the container as-demo running.
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const page = readFileSync("src/content/docs/getting-started.md", "utf8");
const blocks = [...page.matchAll(/^```bash\n([\s\S]*?)^```$/gm)].map(([, code]) => code);
const start = blocks.findIndex((code) => code.includes("--name as-demo"));
if (start === -1) throw new Error("Getting Started has no local demo");

const cwd = mkdtempSync(join(tmpdir(), "demo-"));
// The last block of the demo follows the one that starts it, in the same terminal.
const script = `${blocks[start]}\necho '--- json'\n${blocks[start + 1]}`;
const { stdout, stderr } = spawnSync("bash", ["-c", script], { cwd, encoding: "utf8" });
rmSync(cwd, { recursive: true, force: true });
console.log(stdout);
console.error(stderr);

const [terminal, json] = stdout.split("--- json\n");
const expected = [
  [terminal, /UPDATE +public\.invoice +\{"id":1\} +ai_agent:billing-agent for user:usr_42 +comment +status/],
  [terminal, /INSERT +public\.invoice +\{"id":1\} +user:usr_42 +comment/],
  [stderr, /ERROR: +42501/],
  [json, /"status": ?"paid"/],
];
for (const [text, pattern] of expected) {
  if (!pattern.test(text ?? "")) throw new Error(`the demo did not print ${pattern}`);
}
if (/secret|password_hash/.test(json)) throw new Error("the demo stored the excluded column");
console.log("ok: demo");
