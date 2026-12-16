/** One-time/opt-in live demo upload using the same application service as the UI. */
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { getSupabaseConfig, getSupabaseAdminClient } from "../src/lib/supabase";
import { loadRegistry, storageMode } from "../src/lib/registry.server";
import { registerDocument, downloadDocumentWithIntegrity } from "../src/lib/dms.server";
import { createSyntheticPdf } from "../src/lib/synthetic-pdf.server";
import { deleteLocalFile, readLocalFile } from "../src/lib/storage.server";
import { downloadFromSupabaseStorage } from "../src/lib/supabase-storage.server";
import { loadRegistryFromSupabase } from "../src/lib/supabase-db.server";

const cfg = getSupabaseConfig();
assert(cfg && new URL(cfg.url).hostname === "ilkmkypizmvuxsivzada.supabase.co");
assert.equal(cfg.bucket, "evidence-vault");
assert.equal(process.env.VIGIL_REQUIRE_CLOUD, "1");
assert.equal(process.env.VIGIL_SEED_CLOUD_FROM_LOCAL, "0");
assert.notEqual(process.env.NODE_ENV, "test");
const client = getSupabaseAdminClient();
assert(client);
const bucket = await client.storage.getBucket(cfg.bucket);
assert(!bucket.error && bucket.data?.public === false, "Expected private bucket");
const registry = await loadRegistry();
assert.equal(storageMode(), "supabase");
const admin = registry.users.find(u => u.id === "usr-admin-001" && u.role === "ADMIN" && u.isActive);
assert(admin, "Expected synthetic demonstration admin");
const caseId = "case-8891";
assert(registry.cases.some(c => c.id === caseId), "Expected synthetic demonstration case");
const title = "SYNTHETIC DEMO — Cloud-only verified PDF upload v3";
const bytes = createSyntheticPdf([
  "Vigil.OS SYNTHETIC DEMO - Cloud PDF round trip",
  "Original bytes, private storage, and digest verification",
]);
const digest = createHash("sha256").update(bytes).digest("hex");
let doc = registry.documents.find(d => d.name === title && d.caseId === caseId);
// Extend only the existing synthetic fixture if it predates extension-bearing object keys.
// This leaves all actual case files and earlier sealed versions untouched.
const existingVersion = doc?.versions.find(v => v.version === doc?.currentVersion);
if (!doc || !existingVersion?.objectKey.endsWith(".pdf")) {
  const result = await registerDocument({
    ...(doc ? { documentId: doc.id } : {}),
    actor: {id:admin.id,name:admin.name,badge:admin.badge,role:admin.role},
    caseId, name:title, category:"Evidence Record", classification:"PUBLIC",
    hash:digest, size:bytes.length, note:"Synthetic demo file; no real evidence.",
    tags:["synthetic","cloud-verification"], fileBase64:bytes.toString("base64"),
    mimeType:"application/pdf", originalFileName:"synthetic-cloud-verification.pdf"
  });
  assert.equal(result.storage,"supabase");
  assert.equal(result.sha256,digest);
  assert.match(result.objectKey, /\.pdf$/);
  assert.equal(await readLocalFile(result.objectKey), null, "Cloud uploads must not create a local evidence copy");
  doc = result.document;
}
assert.equal(doc.storage,"supabase");
const v = doc.versions.find(v=>v.version === doc!.currentVersion);
assert(v);
assert.match(v.objectKey, /\.pdf$/);
const downloaded = await downloadFromSupabaseStorage(v.objectKey);
assert(downloaded, "Private cloud file could not be downloaded");
assert.equal(downloaded.sha256, v.hash);
assert.equal(downloaded.sha256,digest);
assert.deepEqual(downloaded.buffer,bytes);
// No local mirror or higher-level fallback may satisfy this cloud download.
await deleteLocalFile(v.objectKey);
const actor = { id: admin.id, name: admin.name, badge: admin.badge, role: admin.role };
const delivery = await downloadDocumentWithIntegrity({ actor, documentId: doc.id });
assert.equal(delivery.filename, "synthetic-cloud-verification.pdf");
assert.equal(delivery.sha256, digest);
assert.deepEqual(Buffer.from(delivery.base64Content, "base64"), bytes);
const viewer = registry.users.find(u => u.role === "VIEWER" && u.isActive);
assert(viewer);
await assert.rejects(downloadDocumentWithIntegrity({ actor: { id: viewer.id, name: viewer.name, badge: viewer.badge, role: viewer.role }, documentId: doc.id }), /Access denied/);
console.log("PASS: Real cloud PDF downloaded with original filename and exact bytes; viewer denied by confidential parent dossier.");
const remote = await loadRegistryFromSupabase();
assert(remote?.documents.some(d=>d.id===doc!.id && d.storage==="supabase"));
const row = await client.from("vigil_documents").select("id,storage").eq("id",doc.id).single();
assert(!row.error && row.data?.storage==="supabase");
console.log("PASS: Application-created synthetic PDF persisted to private Supabase storage; exact bytes, SHA-256, active registry and reporting row verified.");
console.log("Synthetic document ID: " + doc.id + "; object: " + v.objectKey);
