/**
 * Live, reversible Supabase integration probe.
 * Run only with a server-side secret credential (never VITE_ variables).
 * Inserts a synthetic registry row, retrieves its JSONB, deletes it, and
 * verifies private evidence-vault configuration. Does not touch real evidence.
 *
 * SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, SUPABASE_SECRET_KEY required.
 * Example: npx tsx scripts/test-project2-connection.mts
 */
import { randomUUID, createHash } from "node:crypto";
import assert from "node:assert/strict";
import { getSupabaseAdminClient, getSupabaseConfig, checkSupabaseConnection } from "../src/lib/supabase";

const config = getSupabaseConfig();
assert(config, "Supabase URL and public key are missing.");
assert.equal(new URL(config.url).hostname, "ilkmkypizmvuxsivzada.supabase.co", "Refusing to test the wrong Supabase project.");
assert(config.serviceRoleKey && config.serviceRoleKey.length > 20, "Server-only secret credential is missing. Set it privately.");
const client = getSupabaseAdminClient();
assert(client, "Could not initialize server Supabase client.");

const id = `__vigil_diagnostics_${randomUUID()}`;
const storageKey = `diagnostic-probes/${randomUUID()}.txt`;
let storageUploadAttempted = false;

const data = {
  synthetic: true,
  probe: "vigil-project2-read-write-delete",
  cases: [],
  documents: [],
  audit: [],
  assets: [],
  users: [],
  notifications: [],
  shares: [],
};

try {
  const put = await client.from("vigil_registry_snapshot").insert({
    id,
    version: 1,
    data,
  });
  if (put.error) throw new Error(`Supabase insert failed: ${put.error.code}: ${put.error.message}`);
  const get = await client.from("vigil_registry_snapshot")
    .select("id, version, data")
    .eq("id", id).single();
  if (get.error) throw new Error(`Supabase read failed: ${get.error.code}: ${get.error.message}`);
  assert.equal(get.data?.id, id);
  assert.equal(get.data?.version, 1);
  assert.deepEqual(get.data?.data, data);
  const b = await client.storage.getBucket("evidence-vault");
  if (b.error) throw new Error(`Private bucket check failed: ${b.error.message}`);
  assert.equal(b.data?.public, false, "Confidential evidence bucket must not be public.");

  // Exercise exactly the same private-bucket upload/download API used by the
  // application's server. Synthetic content only; cleanup occurs in finally.
  const syntheticFile = Buffer.from(`Vigil.OS PROJECT 2 SYNTHETIC STORAGE TEST: ${id}\n`, "utf8");
  storageUploadAttempted = true;
  const upload = await client.storage.from(config.bucket).upload(storageKey, syntheticFile, {
    contentType: "text/plain",
    upsert: false,
    cacheControl: "0",
  });
  if (upload.error) throw new Error(`Supabase evidence upload failed: ${upload.error.message}`);
  const download = await client.storage.from(config.bucket).download(storageKey);
  if (download.error || !download.data) throw new Error(`Supabase evidence download failed: ${download.error?.message ?? "no bytes returned"}`);
  const retrieved = Buffer.from(await download.data.arrayBuffer());
  const digest = (bytes: Buffer) => createHash("sha256").update(bytes).digest("hex");
  assert.equal(digest(retrieved), digest(syntheticFile), "Downloaded evidence SHA-256 mismatch");
  console.log("PASS: Private evidence-vault upload/download SHA-256 integrity verified.");
  const health = await checkSupabaseConnection();
  assert.equal(health.database.available, true, "Application DB health check failed.");
  assert.equal(health.storage.bucketFound, true, "Application storage health check failed.");
  console.log("PASS: Project 2 server client performed a real insert / select / private bucket check.");
} finally {
  // Protect evidence privacy even when the test fails after uploading.
  if (storageUploadAttempted) {
    const removed = await client.storage.from(config.bucket).remove([storageKey]);
    if (removed.error) throw new Error(`Diagnostic storage cleanup failed: ${removed.error.message}`);
    console.log("PASS: Temporary synthetic evidence file deleted.");
  }
  const del = await client.from("vigil_registry_snapshot").delete().eq("id", id);
  if (del.error) throw new Error(`Cleanup failed: ${del.error.code}: ${del.error.message}`);
  const again = await client.from("vigil_registry_snapshot").select("id").eq("id", id);
  if (again.error) throw new Error(`Cleanup confirmation failed: ${again.error.message}`);
  assert.equal(again.data?.length ?? -1, 0, "Temporary diagnostic record not cleaned up.");
  console.log("PASS: Temporary synthetic test record cleaned up.");
}
