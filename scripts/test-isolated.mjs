import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../", import.meta.url));
const suites = process.argv.slice(2);
for (const suite of suites) {
  if (!["integrity", "ocr", "ocr-provider-selection", "ocr-mixed-pdf", "sessions"].includes(suite)) throw new Error("Unknown test suite.");
  const directory = mkdtempSync(join(tmpdir(), "vigil-test-"));
  const env = { ...process.env, NODE_ENV: "test" };
  for (const key of Object.keys(env)) {
    if (/^(SUPABASE_|AWS_|GOOGLE_|GEMINI_|LOVABLE_|SEPOLIA_|OPENAI_|ALCHEMY_|VITE_)/i.test(key))
      delete env[key];
  }
  try {
    const result = spawnSync(
      process.execPath,
      [
        join(root, "node_modules/tsx/dist/cli.mjs"),
        "--tsconfig",
        join(root, "tsconfig.json"),
        "--test",
        join(root, "tests", suite + ".test.ts"),
      ],
      { cwd: directory, env, stdio: "inherit" },
    );
    if (result.error) throw result.error;
    if (result.status !== 0) process.exitCode = result.status ?? 1;
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
}
