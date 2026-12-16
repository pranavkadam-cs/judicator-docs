import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { spawnSync } from "node:child_process";
import { cloudLaunchConfig, verifyCloudReady } from "../scripts/start-dev.mjs";

const program = resolve("scripts/doctor-local-env.mjs");
const base = [
  "SUPABASE_URL=https://ilkmkypizmvuxsivzada.supabase.co",
  "SUPABASE_PUBLISHABLE_KEY=sb_publishable_FAKE_TEST_ONLY",
  "SUPABASE_SECRET_KEY=sb_secret_FAKE_TEST_ONLY",
  "SUPABASE_STORAGE_BUCKET=evidence-vault",
  "VITE_ETH_NETWORK=sepolia",
  "VITE_CHAIN_ID=11155111",
  "VITE_ALCHEMY_RPC_URL=https://ethereum-sepolia-rpc.publicnode.com",
  "VITE_CONTRACT_ADDRESS=0x8F8be67eBFC758d4423fd51c9281fc410493D348",
  "VIGIL_SEED_CLOUD_FROM_LOCAL=0",
];
function run(extra, omitKeys = []) {
  const temp = mkdtempSync(join(tmpdir(), "vigil-env-doctor-"));
  try {
    writeFileSync(join(temp, ".env"), [...base.filter(line => !omitKeys.includes(line.split("=")[0])), ...extra].join("\n"));
    return spawnSync(process.execPath, [program], {
      cwd: temp,
      encoding: "utf8",
      env: { PATH: process.env.PATH, HOME: process.env.HOME },
      timeout: 15_000,
    });
  } finally {
    rmSync(temp, { recursive: true, force: true });
  }
}
test("repeated variable assignments are rejected without exposing values", () => {
  const r = run(["VITE_ALCHEMY_RPC_URL=https://private.invalid/v2/FAKE_API_TOKEN"]);
  assert.equal(r.status, 1);
  assert.match(r.stdout, /Remove repeated keys: VITE_ALCHEMY_RPC_URL/);
  assert.doesNotMatch(r.stdout + r.stderr, /FAKE_API_TOKEN|sb_secret_FAKE_TEST_ONLY/);
});
test("stale conflicting Supabase alias is rejected", () => {
  const r = run(["SUPABASE_SERVICE_ROLE_KEY=sb_secret_OLD_FAKE_TOKEN"]);
  assert.equal(r.status, 1);
  assert.match(r.stdout, /Consistent SUPABASE_SECRET_KEY aliases/);
  assert.doesNotMatch(r.stdout + r.stderr, /sb_secret_OLD_FAKE_TOKEN|sb_secret_FAKE_TEST_ONLY/);
});
test("retired legacy wallet secret is rejected", () => {
  const badWallet = "f".repeat(64);
  const r = run(["SEPOLIA_PRIVATE_KEY=" + badWallet]);
  assert.equal(r.status, 1);
  assert.match(r.stdout, /Retired legacy signing key absent/);
  assert.doesNotMatch(r.stdout + r.stderr, new RegExp(badWallet));
});
test("wrong Supabase project is identified before attempting to connect", () => {
  const r = run(["SUPABASE_URL=https://other.invalid"], ["SUPABASE_URL"]);
  assert.equal(r.status, 1);
  assert.match(r.stdout, /MISSING\/INVALID: Supabase Project 2 URL/);
  assert.doesNotMatch(r.stdout + r.stderr, /sb_secret_FAKE_TEST_ONLY/);
});

test("missing local Sepolia address uses verified contract instead of suggesting a deployment", () => {
  // Intentionally force another local validation failure to avoid network I/O
  // when only the address-fallback behavior is under test.
  const r = run(["SUPABASE_SERVICE_ROLE_KEY=sb_secret_OLD_FAKE_TOKEN"], ["VITE_CONTRACT_ADDRESS"]);
  assert.equal(r.status, 1);
  assert.match(r.stdout, /INFO: Using the existing verified Sepolia contract/);
  assert.match(r.stdout, /OK: Effective deployed Sepolia contract address/);
  assert.doesNotMatch(r.stdout + r.stderr, /sb_secret_OLD_FAKE_TOKEN/);
});


test("normal launcher refuses missing credentials and a different project", () => {
  assert.throws(() => cloudLaunchConfig({}), /server key is missing/);
  assert.throws(() => cloudLaunchConfig({ SUPABASE_URL: "https://other.invalid", SUPABASE_SECRET_KEY: "sb_secret_FAKE" }), /different Supabase project/);
  assert.throws(() => cloudLaunchConfig({ SUPABASE_SECRET_KEY: "sb_publishable_FAKE" }), /not a Supabase secret/);
  const cfg = cloudLaunchConfig({ SUPABASE_SECRET_KEY: "sb_secret_FAKE_TEST_ONLY" });
  assert.equal(cfg.bucket, "evidence-vault");
  assert.equal(cfg.url, "https://ilkmkypizmvuxsivzada.supabase.co");
});
test("cloud startup requires private bucket and active registry", async () => {
  const cfg = cloudLaunchConfig({ SUPABASE_SECRET_KEY: "sb_secret_FAKE_TEST_ONLY" });
  const client = (bucketPublic, active) => ({
    storage: { getBucket: async () => ({ data: { public: bucketPublic }, error: null }) },
    from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: active ? { id: "active" } : null, error: null }) }) }) }),
  });
  await assert.rejects(verifyCloudReady(cfg, () => client(true, true)), /private evidence-vault/);
  await assert.rejects(verifyCloudReady(cfg, () => client(false, false)), /active cloud registry/);
  await verifyCloudReady(cfg, () => client(false, true));
});
