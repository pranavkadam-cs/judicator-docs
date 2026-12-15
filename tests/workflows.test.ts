import "./isolated-workspace";
import assert from "node:assert/strict";
import { test } from "node:test";

import { spawnSync } from "node:child_process";
import { createSession, destroySession } from "../src/lib/auth.server";
import { createAsset, createCase, transferCase, getSnapshot } from "../src/lib/dms.server";
import { loadRegistry } from "../src/lib/registry.server";

test("a new server process restores the session and respects logout", async () => {
  const id = await createSession("test-officer", "INVESTIGATOR");
  const auth = new URL("../src/lib/auth.server.ts", import.meta.url).href;
  const check = () => spawnSync(process.execPath, ["--import", import.meta.resolve("tsx"), "--input-type=module", "-e",
    `import { validateSession } from ${JSON.stringify(auth)}; console.log(validateSession(process.env.TEST_TOKEN)?.userId || "expired")`],
    { env: { ...process.env, TEST_TOKEN: id }, encoding: "utf8" });
  const restored = check();
  assert.equal(restored.status, 0, restored.stderr);
  assert.equal(restored.stdout.trim(), "test-officer");
  destroySession(id);
  assert.equal(check().stdout.trim(), "expired");
});

test("asset registration and case transfer preserve clearance and record custody", async () => {
  const { users } = await loadRegistry();
  const admin = users.find(u => u.role === "ADMIN")!;
  const officer = users.find(u => u.role === "INVESTIGATOR")!;
  const viewer = users.find(u => u.role === "VIEWER")!;
  const asset = { actor: admin, name: "Scanner", tag: "TEST-42", serial: "A42", category: "DEVICE" as const, station: "North" };
  await createAsset(asset);
  await assert.rejects(createAsset(asset), /already registered/);
  await assert.rejects(createAsset({ ...asset, actor: viewer }), /may not induct/);
  const dossier = await createCase({ actor: admin, title: "Synthetic transfer", caseNumber: "TEST-42",
    jurisdiction: "North", statute: "", summary: "", classification: "RESTRICTED", priority: "MEDIUM", assignedOfficerIds: [] });
  const handoff = { actor: admin, caseId: dossier.id, jurisdiction: "South", receivingOfficerId: officer.id };
  await assert.rejects(transferCase({ ...handoff, actor: viewer }));
  await assert.rejects(transferCase({ ...handoff, receivingOfficerId: viewer.id }));
  const result = await transferCase(handoff);
  assert.equal(result.jurisdiction, "South");
  assert.equal(result.leadId, officer.id);
  assert.deepEqual(result.assignedOfficerIds, [officer.id]);
  const snapshot = await getSnapshot(officer.id);
  assert.ok(snapshot.notifications.some(n => n.linkedEntityId === dossier.id && n.type === "CASE_ASSIGNED"));
  assert.ok(snapshot.audit.some(e => e.targetId === dossier.id && e.detail.includes("North to South")));
});
