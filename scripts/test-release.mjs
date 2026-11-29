import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { spawn, execFileSync } from "node:child_process";
import { mkdtempSync, readdirSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { fromCrossJSON, toJSONAsync } from "seroval";

const dir = mkdtempSync(join(tmpdir(), "judicator-smoke-"));
execFileSync("tar.exe", ["-xf", resolve(process.argv[2]), "-C", dir]);
const server = join(dir, ".output", "server");
const manifest = readFileSync(join(server, readdirSync(server).find(x => x.includes("server-fn-resolver"))), "utf8");
const email = "release@example.org";
const password = randomBytes(20).toString("hex");
const base = "http://127.0.0.1:18639";
const child = spawn(join(dir, "node.exe"), ["start-local.mjs"], { cwd: dir, windowsHide: true,
  env: { SystemRoot: process.env.SystemRoot, TEMP: tmpdir(), PORT: "18639", VIGIL_ADMIN_EMAIL: email, VIGIL_ADMIN_PASSWORD: password },
  stdio: ["ignore", "pipe", "inherit"] });
child.stdout.on("data", chunk => {
  for (const line of chunk.toString().split(/\r?\n/)) if (line.includes("Listening on")) console.log(line);
});
let cookie = "";
async function rpc(name, data, method = "POST") {
  const id = manifest.match(new RegExp('"([a-f0-9]+)":\\s*\\{\\s*functionName: "' + name + '_createServerFn_handler"'))?.[1];
  assert.ok(id, name);
  const response = await fetch(base + "/_serverFn/" + id, { method,
    headers: { origin: base, cookie, "x-tsr-serverFn": "true", "content-type": "application/json", accept: "application/json" },
    body: JSON.stringify(await toJSONAsync({ data })) });
  const setCookie = response.headers.get("set-cookie");
  if (setCookie) cookie = setCookie.split(";")[0];
  const payload = fromCrossJSON(await response.json(), {});
  if (payload.error) throw payload.error;
  return payload.result;
}
try {
  let ready = false;
  for (let i = 0; i < 60 && !ready; i++) {
    if (child.exitCode !== null) throw new Error("Release server exited");
    ready = await fetch(base + "/login").then(async r => {
      if (!r.ok && i === 10) console.error("Login HTTP status", r.status, (await r.text()).slice(0, 250));
      return r.ok;
    }).catch(error => { if (i === 10) console.error(error.cause); return false; });
    if (!ready) await delay(500);
  }
  assert.ok(ready, "Login page");
  const login = await rpc("loginFn", { email, password });
  assert.equal(login.success, true);
  const actor = login.user;
  const file = await rpc("openCase", { actor, title: "Release demonstration", caseNumber: "QA-001",
    jurisdiction: "Test district", classification: "PUBLIC", priority: "MEDIUM" });
  const contents = Buffer.from("Release verification document");
  const upload = await rpc("fileDocument", { actor, caseId: file.id, name: "Release evidence",
    category: "Police Report", classification: "PUBLIC", size: contents.length, mimeType: "text/plain",
    originalFileName: "release.txt", fileBase64: contents.toString("base64") });
  const download = await rpc("requestDownload", { actor, documentId: upload.document.id });
  assert.equal(download.verified, true);
  assert.equal(download.base64Content, contents.toString("base64"));
  console.log("Packaged login, case creation, upload and verified download passed.");
} finally {
  child.kill();
}
