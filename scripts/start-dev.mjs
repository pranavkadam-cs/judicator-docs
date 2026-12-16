/** Default launcher: cloud-required. Local demonstration is an explicit opt-in. */
import { spawn } from "node:child_process";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

const PROJECT_URL = "https://ilkmkypizmvuxsivzada.supabase.co";
const PUBLISHABLE_KEY = "sb_publishable_WDLWsHTX1rGSoi-QlTHFVQ_58TT6sD3";
const BUCKET = "evidence-vault";
const clean = value => (value ?? "").trim();
const placeholder = value => !value || /^(REPLACE_|YOUR_|change_me|<)/i.test(value);

export function cloudLaunchConfig(env) {
  const url = clean(env.SUPABASE_URL).replace(/\/$/, "") || PROJECT_URL;
  if (url !== PROJECT_URL) throw new Error("This .env targets a different Supabase project. Use Start-Project2-Windows.cmd with Project 2 credentials.");
  const pub = clean(env.SUPABASE_PUBLISHABLE_KEY);
  const legacyPub = clean(env.SUPABASE_ANON_KEY);
  const modern = clean(env.SUPABASE_SECRET_KEY);
  const legacy = clean(env.SUPABASE_SERVICE_ROLE_KEY);
  if (pub && legacyPub && pub !== legacyPub) throw new Error("Conflicting Supabase publishable key aliases. Remove the stale alias in .env.");
  if (modern && legacy && modern !== legacy) throw new Error("Conflicting Supabase server key aliases. Remove the stale alias in .env.");
  const key = modern || legacy;
  if (placeholder(key)) throw new Error("Private Supabase server key is missing. Run Start-Project2-Windows.cmd and enter the secret locally. Never paste it into chat or GitHub.");
  if (!key.startsWith("sb_secret_") && !/^eyJ[A-Za-z0-9_-]+\./.test(key)) {
    throw new Error("The server key is not a Supabase secret/service-role key. Do not use the public or S3 access key.");
  }
  const bucket = clean(env.SUPABASE_STORAGE_BUCKET) || BUCKET;
  if (bucket !== BUCKET) throw new Error("The selected bucket is not evidence-vault. Correct SUPABASE_STORAGE_BUCKET.");
  return { url, key, publishable: placeholder(pub || legacyPub) ? PUBLISHABLE_KEY : (pub || legacyPub), bucket };
}

export async function verifyCloudReady(config, createClient) {
  const client = createClient(config.url, config.key, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data: bucket, error: bucketError } = await client.storage.getBucket(config.bucket);
  if (bucketError || !bucket || bucket.public !== false) {
    throw new Error("Cannot access the private evidence-vault bucket. Verify the server secret and project; the application will not accept local-only uploads.");
  }
  const { data, error } = await client.from("vigil_registry_snapshot").select("id").eq("id", "active").maybeSingle();
  if (error || !data) throw new Error("Cannot access the active cloud registry. Verify the private credentials and server setup; local fallback is disabled.");
}

async function main() {
  const args = process.argv.slice(2);
  const demo = args.includes("--demo");
  const checkOnly = args.includes("--check");
  const { config: loadEnv } = await import("dotenv");
  loadEnv({ path: resolve(".env"), quiet: true });
  const env = { ...process.env, VIGIL_SEED_CLOUD_FROM_LOCAL: "0" };
  if (demo) {
    env.VIGIL_DEMO_MODE = "1";
    env.VIGIL_REQUIRE_CLOUD = "0";
    console.log("LOCAL DEMO: files will NOT be uploaded to Supabase.");
  } else {
    const config = cloudLaunchConfig(env);
    const { createClient } = await import("@supabase/supabase-js");
    await verifyCloudReady(config, createClient);
    Object.assign(env, {
      SUPABASE_URL: config.url, SUPABASE_SECRET_KEY: config.key,
      SUPABASE_PUBLISHABLE_KEY: config.publishable, SUPABASE_STORAGE_BUCKET: config.bucket,
      VIGIL_REQUIRE_CLOUD: "1", VIGIL_DEMO_MODE: "0",
    });
    console.log("CLOUD READY: private evidence-vault and active Supabase registry verified.");
    console.log("New case files must be saved in Supabase; silent local fallback is disabled.");
  }
  if (checkOnly) return;
  const child = spawn(process.execPath, [resolve("node_modules/vite/bin/vite.js"), "dev",
    ...args.filter(arg => arg !== "--demo" && arg !== "--check")], { env, stdio: "inherit" });
  child.on("error", () => { console.error("Unable to start Vite. Run npm ci first."); process.exitCode = 1; });
  child.on("exit", code => { process.exitCode = code ?? 1; });
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  main().catch(error => {
    console.error("CLOUD STARTUP BLOCKED: " + (error instanceof Error ? error.message : "Check your local setup."));
    process.exitCode = 1;
  });
}
