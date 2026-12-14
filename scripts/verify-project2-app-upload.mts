/** One-time/opt-in live demo upload using the same application service as the UI. */
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { getSupabaseConfig, getSupabaseAdminClient } from "../src/lib/supabase";
import { loadRegistry, storageMode } from "../src/lib/registry.server";
import { registerDocument } from "../src/lib/dms.server";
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
const title = "SYNTHETIC DEMO — Supabase cloud upload verification";
const stream = "BT /F1 18 Tf 50 720 Td (Vigil.OS synthetic cloud storage verification) Tj ET\n";
const objects = [
  "<< /Type /Catalog /Pages 2 0 R >>",
  "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
  "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 5 0 R >> >> /Contents 4 0 R >>",
  "<< /Length " + Buffer.byteLength(stream) + " >>\nstream\n" + stream + "endstream",
  "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>"
];
let pdf = "%PDF-1.4\n";
const offsets = [0];
for (let i=0; i<objects.length; i++) {
  offsets.push(Buffer.byteLength(pdf));
  pdf += (i+1) + " 0 obj\n" + objects[i] + "\nendobj\n";
}
const xref = Buffer.byteLength(pdf);
pdf += "xref\n0 " + offsets.length + "\n0000000000 65535 f \n" +
  offsets.slice(1).map(o=>String(o).padStart(10,"0")+" 00000 n \n").join("") +
  "trailer\n<< /Size " + offsets.length + " /Root 1 0 R >>\nstartxref\n" + xref + "\n%%EOF\n";
const bytes = Buffer.from(pdf);
const digest = createHash("sha256").update(bytes).digest("hex");
let doc = registry.documents.find(d => d.name === title && d.caseId === caseId);
if (!doc) {
  const result = await registerDocument({
    actor: {id:admin.id,name:admin.name,badge:admin.badge,role:admin.role},
    caseId, name:title, category:"Evidence Record", classification:"PUBLIC",
    hash:digest, size:bytes.length, note:"Synthetic demo file; no real evidence.",
    tags:["synthetic","cloud-verification"], fileBase64:bytes.toString("base64"),
    mimeType:"application/pdf", originalFileName:"synthetic-cloud-verification.pdf"
  });
  assert.equal(result.storage,"supabase");
  assert.equal(result.sha256,digest);
  doc = result.document;
}
assert.equal(doc.storage,"supabase");
const v = doc.versions.find(v=>v.version === doc!.currentVersion);
assert(v);
const downloaded = await downloadFromSupabaseStorage(v.objectKey);
assert(downloaded, "Private cloud file could not be downloaded");
assert.equal(downloaded.sha256, v.hash);
assert.equal(downloaded.sha256,digest);
assert.deepEqual(downloaded.buffer,bytes);
const remote = await loadRegistryFromSupabase();
assert(remote?.documents.some(d=>d.id===doc!.id && d.storage==="supabase"));
const row = await client.from("vigil_documents").select("id,storage").eq("id",doc.id).single();
assert(!row.error && row.data?.storage==="supabase");
console.log("PASS: Application-created synthetic PDF persisted to private Supabase storage; exact bytes, SHA-256, active registry and reporting row verified.");
console.log("Synthetic document ID: " + doc.id + "; object: " + v.objectKey);
