/**
 * Vigil.OS local configuration doctor. Reads your PRIVATE local .env file.
 * Prints ONLY status labels, never environment variable values or secrets.
 *
 * Run: npm run doctor:env
 * No deployment, writes, transactions, or blockchain wallet connections.
 */
import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { config as loadEnv } from "dotenv";
import { isAddress, JsonRpcProvider } from "ethers";

const path = resolve(process.cwd(), ".env");
if (!existsSync(path)) {
  console.error("MISSING: Private .env file in the project directory.");
  console.error("Copy .env.project2.example to .env, then populate secrets privately.");
  process.exit(1);
}
loadEnv({ path, quiet: true });

function nonPlaceholder(key) {
  const value = process.env[key]?.trim() ?? "";
  return !!value && !/^(REPLACE_|YOUR_|your_|<.*>|change_me|todo|undefined|none$)/i.test(value);
}
let missing = 0;
function check(label, passed, advice) {
  console.log(`${passed ? "OK" : "MISSING/INVALID"}: ${label}`);
  if (!passed) {
    missing++;
    if (advice) console.log(`  -> ${advice}`);
  }
}
const url = process.env.SUPABASE_URL?.trim() ?? "";
check("Supabase Project 2 URL", url === "https://ilkmkypizmvuxsivzada.supabase.co",
  "Set SUPABASE_URL to the Project 2 URL.");
check("Supabase publishable/anon key",
  nonPlaceholder("SUPABASE_PUBLISHABLE_KEY") || nonPlaceholder("SUPABASE_ANON_KEY"),
  "Set SUPABASE_PUBLISHABLE_KEY from Project 2.");
check("Supabase SERVER secret key (local app only)",
  nonPlaceholder("SUPABASE_SECRET_KEY") || nonPlaceholder("SUPABASE_SERVICE_ROLE_KEY"),
  "Set SUPABASE_SECRET_KEY in this private local .env. Never share or commit it.");
check("Private evidence bucket name",
  process.env.SUPABASE_STORAGE_BUCKET === "evidence-vault",
  "Set SUPABASE_STORAGE_BUCKET=evidence-vault.");

check("Ethereum network is Sepolia",
  process.env.VITE_ETH_NETWORK === "sepolia" && Number(process.env.VITE_CHAIN_ID) === 11155111,
  "Set VITE_ETH_NETWORK=sepolia and VITE_CHAIN_ID=11155111.");

const contract = process.env.VITE_CONTRACT_ADDRESS?.trim() ?? "";
check("Sepolia contract address",
  nonPlaceholder("VITE_CONTRACT_ADDRESS") && isAddress(contract) && !/^0x0{40}$/i.test(contract),
  "Set VITE_CONTRACT_ADDRESS to the existing verified Sepolia DocumentNotary contract.");

const rpc = process.env.VITE_ALCHEMY_RPC_URL?.trim() ||
  "https://ethereum-sepolia-rpc.publicnode.com";
console.log("INFO: Sepolia RPC " +
  (nonPlaceholder("VITE_ALCHEMY_RPC_URL") ? "configured in .env." : "uses safe public fallback."));
console.log("INFO: SEPOLIA_PRIVATE_KEY is NOT required for MetaMask browser signing.");
console.log("INFO: MetaMask installation, connection, wallet balance and approval must be checked inside the browser.");
if (missing > 0) {
  console.error(`RESULT: ${missing} required local configuration check(s) failed.`);
  process.exitCode = 1;
} else {
  console.log("PASS: Required local .env fields are present and plausible (values not disclosed).");
  try {
    const provider = new JsonRpcProvider(rpc);
    const network = await provider.getNetwork();
    if (network.chainId !== 11155111n) throw Error("Wrong network");
    const code = await provider.getCode(contract);
    if (!code || code === "0x") throw Error("No contract bytecode");
    console.log("PASS: Sepolia RPC responded and configured contract has deployed bytecode.");
    provider.destroy();
  } catch {
    console.error("ERROR: Sepolia RPC/contract validation failed. Check the public RPC endpoint and selected address.");
    process.exitCode = 1;
  }
}
