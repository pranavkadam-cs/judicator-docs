import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { basename, dirname, join, relative, resolve } from "node:path";
import { execFileSync } from "node:child_process";

if (process.platform !== "win32") throw new Error("Build the Windows release on Windows.");
const root = process.cwd();
const releases = resolve("releases");
mkdirSync(releases, { recursive: true });
const stage = mkdtempSync(join(releases, "Judicator-Docs-"));
const copy = (from, to = from) => cpSync(resolve(from), join(stage, to), { recursive: true });
copy(".output");
copy("eng.traineddata");
copy("hin.traineddata");
copy("mar.traineddata");
copy(process.execPath, "node.exe");
copy("DOCUMENTATION/Node-" + process.version + "-LICENSE.txt", "Node-License.txt");
copy("scripts/start-local.mjs", "start-local.mjs");
copy("scripts/Start Judicator.cmd", "Start Judicator.cmd");
copy("DOCUMENTATION/Windows-release.md", "START-HERE.md");

// Preserve the installed Windows dependency tree used by PDF rendering and OCR workers.
// Both packages load native files and worker programs at runtime.
const copied = new Set();
function packDependency(name, parent, optional = false) {
  let dir = parent;
  while (dir.startsWith(root)) {
    const pkg = join(dir, "node_modules", name);
    const manifest = join(pkg, "package.json");
    if (existsSync(manifest)) {
      if (copied.has(pkg)) return;
      copied.add(pkg);
      cpSync(pkg, join(stage, relative(root, pkg)), {
        recursive: true, filter: (path) => basename(path) !== "node_modules",
      });
      const meta = JSON.parse(readFileSync(manifest, "utf8"));
      for (const dep of Object.keys(meta.dependencies || {})) packDependency(dep, pkg);
      for (const dep of Object.keys(meta.optionalDependencies || {})) packDependency(dep, pkg, true);
      return;
    }
    dir = dirname(dir);
  }
  if (!optional) throw new Error("Missing runtime dependency " + name);
}
for (const name of ["pdf-parse", "tesseract.js"]) packDependency(name, root);
execFileSync("tar.exe", ["-a", "-cf", stage + ".zip", "-C", stage, "."]);
console.log(stage + ".zip");
