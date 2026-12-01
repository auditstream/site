// Runs the quickstart of one tab of the home page as shown, against DATABASE_URL, and expects an
// exported event. The page must be built. Usage: node scripts/run-quickstart.mjs <brew|shell|npm|docker>
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const tab = process.argv[2];
const page = readFileSync("dist/index.html", "utf8");
const match = new RegExp(`id="panel-${tab}"[^>]*data-copy-override="([^"]*)"`).exec(page);
if (!match || !process.env.DATABASE_URL) {
  throw new Error("usage: DATABASE_URL=... node scripts/run-quickstart.mjs <brew|shell|npm|docker>");
}
const entities = { "&quot;": '"', "&#34;": '"', "&#39;": "'", "&amp;": "&", "&lt;": "<", "&gt;": ">" };
const commands = match[1].replace(/&(?:quot|#34|#39|amp|lt|gt);/g, (entity) => entities[entity]);

const psql = (sql) => {
  const { status } = spawnSync("psql", [process.env.DATABASE_URL, "-v", "ON_ERROR_STOP=1", "-qc", sql], { stdio: "inherit" });
  if (status !== 0) throw new Error("psql failed");
};
psql("CREATE TABLE public.invoice (id int PRIMARY KEY, status text); INSERT INTO public.invoice VALUES (1, 'draft')");

const run = () => {
  const work = mkdtempSync(join(tmpdir(), "quickstart-"));
  try {
    // A reader opens a new terminal after the installer; `hash -r` and the profile files do the same.
    const script = `set -eo pipefail\n${commands.replace(/\| sh$/m, '| sh\n[ ! -f "$HOME/.cargo/env" ] || . "$HOME/.cargo/env"')}`;
    const { status, stdout } = spawnSync("bash", ["-c", script], { cwd: work, encoding: "utf8", stdio: ["ignore", "pipe", "inherit"] });
    console.log(stdout);
    if (status !== 0) throw new Error(`the commands failed (${status})`);
    const events = stdout.split("\n").filter((line) => line.startsWith("{")).map((line) => JSON.parse(line));
    if (!events.some((event) => event.op === "UPDATE" && event.after?.status === "paid")) {
      throw new Error("export printed no event of the update");
    }
    console.log(`ok: ${tab} (${events.length} event)`);
  } finally {
    rmSync(work, { recursive: true, force: true });
  }
};

console.log(commands);
// Downloads of GitHub releases fail now and then (HTTP 618), so a failed run is tried again.
for (let attempt = 1; ; attempt += 1) {
  try {
    run();
    break;
  } catch (error) {
    if (attempt === 3) throw error;
    console.error(`${error.message}; trying again`);
    psql("DROP SCHEMA IF EXISTS auditstream CASCADE; UPDATE public.invoice SET status = 'draft'");
  }
}
