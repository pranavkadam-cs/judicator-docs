/**
 * Checks a PRIVATE local .env without ever printing key values.
 * Read-only diagnostics: no deployment, chain writes, registry writes, or file uploads.
 * Run: npm run doctor:env
 */
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { config as loadEnv } from "dotenv";
import { isAddress, JsonRpcProvider } from "ethers";

const file = resolve(process.cwd(), ".env");
if (!existsSync(file)) {
  console.error("MISSING: .env in this project folder. Copy .env.project2.example first.");
  process.exit(1);
}

const raw = readFileSync(file, "utf8");
const counts = new Map();
for (const line of raw.split(/\r?\n/)) {
  const match = line.match(/^\s*([A-Z][A-Z0-9_]*)\s*=/);
  if (match) counts.set(match[1], (counts.get(match[1]) ?? 0) + 1);
}
loadEnv({ path: file, quiet: true });

const required = name => {
  const value = process.env[name]?.trim() ?? "";
  return value && !/^(?:REPLACE_|YOUR_|<.+>|change_me|todo|undefined|none$)/i.test(value);
};
let failures = 0;
function check(label, ok, help) {
  console.log(`${ok ? "OK" : "MISSING/INVALID"}: ${label}`);
  if (!ok) {
    failures++;
    if (help) console.log(`  -> ${help}`);
  }
}
const duplicateKeys = [...counts].filter(([,n])=>n>1).map(([k])=>k);
check("No duplicated .env keys", duplicateKeys.length === 0,
  duplicateKeys.length ? `Remove repeated keys: ${duplicateKeys.join(", ")}. One assignment per name.` : "");
for (const [modern, alias] of [
  ["SUPABASE_SECRET_KEY","SUPABASE_SERVICE_ROLE_KEY"],
  ["SUPABASE_PUBLISHABLE_KEY","SUPABASE_ANON_KEY"]
]) {
  const a=process.env[modern]?.trim(), b=process.env[alias]?.trim();
  check(`Consistent ${modern} aliases`, !(a && b && a!==b),
    `Remove ${alias}; keep only ${modern} from the same project.`);
}

const url = process.env.SUPABASE_URL?.trim() ?? "";
const project2 = "https://ilkmkypizmvuxsivzada.supabase.co";
check("Supabase Project 2 URL",url===project2,
  "The other Supabase URL from your old .env is a different project. Use the Project 2 URL and matching keys.");
check("Supabase public key",!!(required("SUPABASE_PUBLISHABLE_KEY")||required("SUPABASE_ANON_KEY")),
  "Set SUPABASE_PUBLISHABLE_KEY for Project 2 privately.");
check("Supabase server secret",!!(required("SUPABASE_SECRET_KEY")||required("SUPABASE_SERVICE_ROLE_KEY")),
  "Use a newly rotated Project 2 SUPABASE_SECRET_KEY. Do not share it.");
check("Private storage bucket",process.env.SUPABASE_STORAGE_BUCKET==="evidence-vault",
  "Set SUPABASE_STORAGE_BUCKET=evidence-vault.");
check("Ethereum Sepolia network",
  process.env.VITE_ETH_NETWORK==="sepolia"&&Number(process.env.VITE_CHAIN_ID)===11155111,
  "Set VITE_ETH_NETWORK=sepolia and VITE_CHAIN_ID=11155111.");
const configuredAddress=process.env.VITE_CONTRACT_ADDRESS?.trim()??"";
// Mirrors the application's existing verified Sepolia deployment fallback.
const address=(!configuredAddress||/^0x0{40}$/i.test(configuredAddress))
  ? "0x8F8be67eBFC758d4423fd51c9281fc410493D348"
  : configuredAddress;
if(address!==configuredAddress) {
  console.log("INFO: Using the existing verified Sepolia contract (no deployment needed).");
}
check("Effective deployed Sepolia contract address",isAddress(address)&&!/^0x0{40}$/i.test(address),
  "Remove malformed VITE_CONTRACT_ADDRESS or set a verified Sepolia DocumentNotary address.");
const rpc=process.env.VITE_ALCHEMY_RPC_URL?.trim()||"https://ethereum-sepolia-rpc.publicnode.com";
check("Public RPC without embedded API key",!rpc.includes("/v2/")&&!rpc.includes("api_key="),
  "Use https://ethereum-sepolia-rpc.publicnode.com; VITE_ values are public in browser builds.");
check("Retired legacy signing key absent", !required("SEPOLIA_PRIVATE_KEY"),
  "Remove SEPOLIA_PRIVATE_KEY. Never reuse the previously disclosed key.");
if(process.env.VIGIL_ENABLE_SEPOLIA_RELAY==="1") {
  check("Dedicated Sepolia relay signing key", /^(0x)?[0-9a-fA-F]{64}$/.test(process.env.VIGIL_SEPOLIA_RELAY_PRIVATE_KEY?.trim()||""), "Generate a new test-only wallet and set its key privately. Never share it.");
} else console.log("INFO: Automatic notarization disabled; manual MetaMask available.");

if (required("ETHERSCAN_API_KEY")||required("VITE_ALCHEMY_API_KEY")) {
  console.log("WARNING: Unnecessary Etherscan/Alchemy keys found. Remove exposed old keys and rotate them.");
}
if (process.env.VIGIL_SEED_CLOUD_FROM_LOCAL==="1") {
  console.log("WARNING: VIGIL_SEED_CLOUD_FROM_LOCAL=1 can upload existing local records. Use synthetic demo data only.");
}
if (failures) {
  console.error(`RESULT: ${failures} required checks failed. No network or wallet writes were attempted.`);
  process.exitCode=1;
} else if (process.argv.includes("--config-only")) {
  console.log("PASS: Startup configuration valid. Live connections are checked during use.");
} else {
  let provider;
  try {
    provider=new JsonRpcProvider(rpc);
    const network=await provider.getNetwork();
    if(network.chainId!==11155111n)throw Error("Not Sepolia");
    if(await provider.getCode(address)==="0x")throw Error("No contract code");
    console.log("PASS: Sepolia chain and contract are reachable (read-only).");
  } catch {
    console.error("ERROR: Sepolia contract/RPC check failed (read-only).");
    failures++;
  } finally {
    provider?.destroy();
  }
  try {
    const {createClient}=await import("@supabase/supabase-js");
    const key=process.env.SUPABASE_SECRET_KEY?.trim()||process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
    const client=createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false}});
    const result=await client.from("vigil_registry_snapshot").select("id").eq("id","active").maybeSingle();
    if(result.error)throw Error("Database rejected credentials");
    const bucket=await client.storage.getBucket("evidence-vault");
    if(bucket.error || bucket.data?.public!==false)throw Error("Private evidence bucket unavailable");
    console.log("PASS: Supabase Project 2 database and private bucket available (read-only).");
    if(!result.data) {
      console.log("ACTION REQUIRED: Supabase active registry is missing. New uploads would otherwise remain LOCAL.");
      console.log("  -> Run npm run cloud:init:demo to create a fresh DEMO-ONLY registry without migrating local files.");
      console.log("  -> Then set VIGIL_REQUIRE_CLOUD=1 and restart npm run dev.");
      if(process.env.VIGIL_REQUIRE_CLOUD==="1") failures++;
    } else {
      console.log("PASS: Active Supabase cloud registry exists.");
      if(process.env.VIGIL_REQUIRE_CLOUD!=="1") {
        console.log("NOTICE: For fail-closed cloud writes, set VIGIL_REQUIRE_CLOUD=1.");
      }
    }
  } catch {
    console.error("ERROR: Project 2 database or private storage could not be verified with the configured server key.");
    failures++;
  }
  if(failures)process.exitCode=1;
  else console.log("PASS: Local configuration ready for Sepolia development.");
}
