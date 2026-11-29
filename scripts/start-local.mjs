import { existsSync } from "node:fs";
import { randomBytes } from "node:crypto";
import { fileURLToPath } from "node:url";

// The packaged launcher sits alongside .output and owns its own private .data directory.
process.chdir(fileURLToPath(new URL("./", import.meta.url)));
process.env.NODE_ENV = "production";
process.env.NITRO_HOST = "127.0.0.1";
process.env.NITRO_PORT = process.env.PORT || "8080";
if (!existsSync(".data/registry.json")) {
  process.env.VIGIL_ADMIN_EMAIL ||= "admin@judicator.local";
  process.env.VIGIL_ADMIN_PASSWORD ||= randomBytes(18).toString("base64url");
  console.log("First sign-in email:", process.env.VIGIL_ADMIN_EMAIL);
  console.log("First sign-in password:", process.env.VIGIL_ADMIN_PASSWORD);
  console.log("Save this password before closing this window.");
}
console.log("Open http://localhost:" + process.env.NITRO_PORT + "/login");
await import("./.output/server/index.mjs");
