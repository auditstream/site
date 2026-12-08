// Runs one way to install the CLI of Getting Started as shown, and checks the version that it installs.
// Usage: node scripts/run-install.mjs <Shell|Homebrew|npm|PowerShell>
import { spawnSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { delimiter, join } from "node:path";

const method = process.argv[2];
const page = readFileSync("src/content/docs/getting-started.md", "utf8").replaceAll("\r\n", "\n");
const block = (language) => new RegExp(`^\`\`\`${language}\n([\\s\\S]*?)^\`\`\`$`, "m").exec(page)?.[1];
// Each method has its own block, under a line that starts with its name, such as "Homebrew (macOS and Linux):".
const commands =
  method === "PowerShell"
    ? block("powershell")
    : new RegExp(`^${method}\\b[^\n]*:\n\n\`\`\`bash\n([\\s\\S]*?)^\`\`\`$`, "m").exec(page)?.[1];
if (!commands) throw new Error(`Getting Started has no "${method}" install`);
// The version that the pages show.
const version = JSON.parse(readFileSync("src/data/facts.json", "utf8")).cli;

const script = join(tmpdir(), method === "PowerShell" ? "install.ps1" : "install.sh");
writeFileSync(script, commands);
console.log(commands);
const [shell, ...args] = method === "PowerShell" ? ["powershell", "-ExecutionPolicy", "Bypass", "-File", script] : ["bash", "-e", script];
// Downloads of GitHub releases fail now and then (HTTP 618), so a failed run is tried again.
for (let attempt = 1; spawnSync(shell, args, { stdio: "inherit" }).status !== 0; attempt += 1) {
  if (attempt === 3) throw new Error("the install failed");
}

// A reader opens a new terminal, which has the directory of the installers in PATH.
const PATH = [join(homedir(), ".cargo", "bin"), process.env.PATH ?? process.env.Path].join(delimiter);
const { stdout } = spawnSync("auditstream --version", { shell: true, encoding: "utf8", env: { ...process.env, PATH, Path: PATH } });
console.log(stdout);
if (stdout.trim() !== `auditstream ${version}`) throw new Error(`expected auditstream ${version}`);
