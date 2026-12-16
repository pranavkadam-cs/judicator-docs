/** Explicit synthetic academic demonstration; creates real cloud-backed dossiers via app services. */
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { getSupabaseConfig, getSupabaseAdminClient } from "../src/lib/supabase";
import { loadRegistry, storageMode } from "../src/lib/registry.server";
import { loginUser, getCurrentUserFromSession, logoutUser } from "../src/lib/auth.server";
import { createCase, registerDocument, advanceWorkflow, downloadDocumentWithIntegrity, verifyStoredDocumentIntegrity } from "../src/lib/dms.server";
import { downloadFromSupabaseStorage } from "../src/lib/supabase-storage.server";
import { loadRegistryFromSupabase } from "../src/lib/supabase-db.server";
import { deleteLocalFile, saveLocalFile } from "../src/lib/storage.server";
import type { Actor, DocCategory } from "../src/lib/dms-types";

const cfg = getSupabaseConfig();
assert(cfg && new URL(cfg.url).hostname === "ilkmkypizmvuxsivzada.supabase.co");
assert.equal(cfg.bucket,"evidence-vault");
assert.equal(process.env.VIGIL_REQUIRE_CLOUD,"1");
assert.equal(process.env.VIGIL_SEED_CLOUD_FROM_LOCAL,"0");
assert.notEqual(process.env.NODE_ENV,"test");
const client = getSupabaseAdminClient();
assert(client);
const bucket = await client.storage.getBucket(cfg.bucket);
assert(!bucket.error && bucket.data?.public === false);
const registry = await loadRegistry();
assert.equal(storageMode(),"supabase");

// Existing public demo account, synthetic test data only.
const login = await loginUser("admin@vigil.os","admin123");
assert("sessionId" in login,"Demo admin login failed");
const actor = await getCurrentUserFromSession(login.sessionId);
assert(actor?.role === "ADMIN");
console.log("PASS: Demo admin credentials and session validation against cloud registry.");
const viewer = registry.users.find(u=>u.role==="VIEWER" && u.isActive);
assert(viewer);
const viewerActor: Actor = {id:viewer.id,name:viewer.name,badge:viewer.badge,role:viewer.role};
function makePdf(message: string): Buffer {
const stream = "BT /F1 16 Tf 50 720 Td (" + message + ") Tj ET\n";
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
return Buffer.from(pdf);

}
const plans = [
  {number:"DEMO-CLOUD-001",title:"SYNTHETIC DEMO — Evidence intake dossier",doc:"SYNTHETIC DEMO — Evidence inventory PDF",category:"Evidence Record" as DocCategory,text:"Vigil OS synthetic evidence inventory - no actual evidence."},
  {number:"DEMO-CLOUD-002",title:"SYNTHETIC DEMO — Investigation review dossier",doc:"SYNTHETIC DEMO — Investigation report PDF",category:"Investigation Record" as DocCategory,text:"Vigil OS synthetic investigation report - academic test only."},
];
try {
  for (const plan of plans) {
    let dossier = registry.cases.find(c=>c.caseNumber===plan.number);
    if (!dossier) dossier=await createCase({actor,title:plan.title,caseNumber:plan.number,
      summary:"Fictional academic verification; no real case or personal data.",
      jurisdiction:"Demonstration department",statute:"Not applicable - synthetic",
      classification:"CONFIDENTIAL",priority:"MEDIUM",assignedOfficerIds:[]});
    let remote = await loadRegistryFromSupabase();
    assert(remote?.cases.some(c=>c.id===dossier!.id));
    const caseRow=await client.from("vigil_cases").select("id,case_number").eq("id",dossier.id).single();
    assert(!caseRow.error && caseRow.data?.case_number===plan.number);
    console.log("PASS: Dossier created and persisted: "+plan.number+" / "+dossier.id);
    const bytes=makePdf(plan.text);
    const digest=createHash("sha256").update(bytes).digest("hex");
    let doc=registry.documents.find(d=>d.caseId===dossier!.id && d.name===plan.doc);
    if(!doc){
      const result=await registerDocument({actor,caseId:dossier.id,name:plan.doc,category:plan.category,
        classification:"CONFIDENTIAL",hash:digest,size:bytes.length,note:"Synthetic academic verification",
        tags:["synthetic","cloud-flow"],fileBase64:bytes.toString("base64"),mimeType:"application/pdf",
        originalFileName:plan.number.toLowerCase()+".pdf"});
      assert.equal(result.storage,"supabase");assert.equal(result.sha256,digest);doc=result.document;
    }
    assert.equal(doc.storage,"supabase");
    assert.equal(doc.ocr_status,"COMPLETED");
    assert(doc.ocr_text?.includes(plan.text));
    const version=doc.versions.find(v=>v.version===doc!.currentVersion);
    assert(version);
    const cloud=await downloadFromSupabaseStorage(version.objectKey);
    assert(cloud);assert.equal(cloud.sha256,digest);assert.deepEqual(cloud.buffer,bytes);
    console.log("PASS: PDF upload, cloud retrieval and OCR: "+doc.id);
    // Runner-only copies, not a user's machine: prove stale and absent mirrors
    // do not change the verified cloud bytes.
    await saveLocalFile(version.objectKey, Buffer.from("stale local mirror"));
    const cloudFirst = await downloadDocumentWithIntegrity({actor,documentId:doc.id});
    assert.deepEqual(Buffer.from(cloudFirst.base64Content,"base64"),bytes);
    await deleteLocalFile(version.objectKey);
    await assert.rejects(downloadDocumentWithIntegrity({actor:viewerActor,documentId:doc.id}),/Access denied/);
    const verified=await verifyStoredDocumentIntegrity({actor,documentId:doc.id});
    assert(verified.ok);assert.equal(verified.computed,digest);
    const download=await downloadDocumentWithIntegrity({actor,documentId:doc.id});
    assert(download.verified);assert.equal(download.sha256,digest);
    assert.deepEqual(Buffer.from(download.base64Content,"base64"),bytes);
    console.log("PASS: Viewer blocked; admin verified and downloaded from Supabase without local file.");
    if(doc.status==="DRAFT") {
      await assert.rejects(advanceWorkflow({actor,documentId:doc.id,newStatus:"APPROVED",comment:"Invalid transition probe"}),/Cannot transition/);
      await advanceWorkflow({actor,documentId:doc.id,newStatus:"UNDER_REVIEW",comment:"Synthetic review"});
    }
    if(doc.status==="UNDER_REVIEW") await advanceWorkflow({actor,documentId:doc.id,newStatus:"APPROVED",comment:"Synthetic approval"});
    if(doc.status==="APPROVED") await advanceWorkflow({actor,documentId:doc.id,newStatus:"SEALED",comment:"Synthetic sealing"});
    assert.equal(doc.status,"SEALED");
    remote=await loadRegistryFromSupabase();
    const saved=remote?.documents.find(d=>d.id===doc!.id);
    assert.equal(saved?.status,"SEALED");
    assert(remote?.audit.some(a=>a.targetId===doc!.id && a.action==="DOCUMENT_UPLOADED"));
    assert(remote?.audit.some(a=>a.targetId===doc!.id && a.action==="DOCUMENT_DOWNLOADED"));
    assert(remote?.audit.some(a=>a.targetId===doc!.id && a.action==="WORKFLOW_CHANGED"));
    const row=await client.from("vigil_documents").select("id,case_id,storage,status,ocr_status").eq("id",doc.id).single();
    assert(!row.error && row.data?.case_id===dossier.id && row.data.storage==="supabase" && row.data.status==="SEALED" && row.data.ocr_status==="COMPLETED");
    console.log("PASS: Review, approval, seal and cloud audit persistence: "+plan.number+" / "+doc.id+" / "+version.objectKey);
  }
} finally {
  await logoutUser(login.sessionId);
}
assert.equal(await getCurrentUserFromSession(login.sessionId),null);
console.log("PASS: Both synthetic dossiers completed and retained in Supabase. Session logout verified.");
