/**
 * Opt-in, NON-DESTRUCTIVE first-time setup for a fresh *demo-only* Supabase
 * Project 2 registry. Never uploads local case files, local registry records
 * or real evidence to the cloud.
 *
 * Run from the project's directory: npm run cloud:init:demo
 * Requires a private server-only .env containing Project 2's NEW secret key.
 */
import assert from "node:assert/strict";
import { getSupabaseConfig, getSupabaseAdminClient } from "../src/lib/supabase";
import { buildSeedRegistry } from "../src/lib/seed-registry";
import { loadRegistryFromSupabase, saveRegistryToSupabase } from "../src/lib/supabase-db.server";

// Load the private .env BEFORE validating the safety guards: the default
// runtime does not automatically expose every .env variable in process.env.
const config = getSupabaseConfig();
if (process.env.NODE_ENV === "production") {
  throw new Error("Demo initialization is forbidden in production mode.");
}
if (process.env.VIGIL_SEED_CLOUD_FROM_LOCAL === "1") {
  throw new Error("Set VIGIL_SEED_CLOUD_FROM_LOCAL=0. This command MUST NOT copy local case records to the cloud.");
}
assert(config, "Supabase URL/publishable key missing. Create a private .env from .env.project2.example.");
assert.equal(new URL(config.url).hostname, "ilkmkypizmvuxsivzada.supabase.co",
  "Refusing to initialize the wrong Supabase project.");
assert(config.serviceRoleKey && config.serviceRoleKey.length > 20,
  "Missing server-side SUPABASE_SECRET_KEY. Rotate compromised keys and place the new key only in private .env.");
assert.equal(config.bucket, "evidence-vault");
const client = getSupabaseAdminClient();
assert(client, "Supabase server client could not start.");

const { data: bucket, error: bucketError } = await client.storage.getBucket(config.bucket);
if (bucketError || !bucket || bucket.public !== false) {
  throw new Error("Private evidence-vault storage bucket missing or not private. Initialization refused.");
}

const { data: existing, error: readError } = await client.from("vigil_registry_snapshot")
  .select("id").eq("id", "active").maybeSingle();
if (readError) throw new Error("Supabase registry read failed: " + readError.message);
if (existing) {
  console.log("READY: Supabase active demo registry already exists. No data changed.");
  console.log("Set VIGIL_REQUIRE_CLOUD=1 in your private .env, restart npm run dev and upload a NEW synthetic PDF.");
  process.exit(0);
}

// The seed generator contains synthetic case metadata and demo-only users.
// Explicitly STRIP all seeded documents, audit records, assets and shares.
// Nothing from a pre-existing .data/registry.json is ever imported.
console.log("Initializing a new demo-only cloud registry with no uploaded evidence...");
const demo = await buildSeedRegistry();
const clean = {
  ...demo,
  documents: [],
  audit: [],
  shares: [],
  assets: [],
  notifications: [],
  version: 1,
};
const { error: createError } = await client.from("vigil_registry_snapshot").insert({
  id: "active",
  version: clean.version,
  data: clean,
  updated_at: new Date().toISOString(),
});
if (createError) throw new Error("Supabase registry creation failed: " + createError.message);

// Populate reporting tables using the same awaited synchronization as uploads.
if (!await saveRegistryToSupabase(clean)) {
  throw new Error("Registry was created, but reporting-table sync failed. Inspect the Supabase logs before proceeding.");
}

const reg = await loadRegistryFromSupabase();
assert(reg, "Could not reload newly initialized Supabase registry.");
assert.equal(reg.documents.length, 0, "Fresh remote demo registry must not contain evidence.");
assert.equal(reg.cases.length, demo.cases.length);
console.log("PASS: Fresh demo registry reloaded from Supabase Project 2; uploaded evidence count = 0.");
console.log("NEXT: Set VIGIL_REQUIRE_CLOUD=1 and VIGIL_SEED_CLOUD_FROM_LOCAL=0 in private .env.");
console.log("NEXT: Restart npm run dev. The application will now store NEW PDFs under private evidence-vault and metadata in Supabase.");
console.log("SECURITY: Demo users use publicly documented passwords. Never run this setup with real legal evidence.");
