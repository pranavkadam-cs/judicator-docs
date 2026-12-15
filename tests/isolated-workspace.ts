import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

// Each Node test worker gets its own registry, storage and configuration.
const original = process.cwd();
const directory = mkdtempSync(join(tmpdir(), "vigil-test-"));
process.chdir(directory);
process.env.NODE_ENV = "test";
for (const key of Object.keys(process.env)) {
  if (/^(SUPABASE_|VIGIL_|AWS_|GEMINI_|FABRIC_|GOOGLE_CLOUD_)/.test(key)) delete process.env[key];
}
process.on("exit", () => {
  process.chdir(original);
  rmSync(directory, { recursive: true, force: true });
});
