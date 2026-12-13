/**
 * Read-only Sepolia contract verification. Never requires a wallet or private key.
 * The repository documented two different addresses; do not assume either is valid.
 *
 * Usage: npm ci && node scripts/verify-sepolia-contracts.mjs
 */
import { JsonRpcProvider, Contract } from "ethers";

const RPC = process.env.SEPOLIA_READ_RPC || "https://ethereum-sepolia-rpc.publicnode.com";
const reportedAddresses = [
  "0x8F8be67eBFC758d4423fd51c9281fc410493D348",
  "0xd901f31DAd885610Ab4aBe0f2494B28d06E09Def",
];
const provider = new JsonRpcProvider(RPC, 11155111, { staticNetwork: true });
let successes = 0;
for (const address of reportedAddresses) {
  try {
    const code = await provider.getCode(address);
    if (!code || code === "0x") {
      console.log(`${address}: NO DEPLOYED CONTRACT CODE`);
      continue;
    }
    const c = new Contract(address, [
      "function totalNotarized() view returns (uint256)",
      "function owner() view returns (address)",
      "function verify(bytes32) view returns (bool exists, string documentId, string documentName, address notarizedBy, uint256 timestamp)",
    ], provider);
    const [count, owner, blank] = await Promise.all([
      c.totalNotarized(),
      c.owner(),
      c.verify("0x" + "00".repeat(32)),
    ]);
    if (!owner || !owner.startsWith("0x") || typeof blank.exists !== "boolean") {
      throw new Error("Notary contract ABI incompatible with Vigil.OS.");
    }
    console.log(`${address}: valid ABI; totalNotarized=${count.toString()}, owner=${owner}`);
    successes++;
  } catch (err) {
    console.log(`${address}: verification failed: ${err instanceof Error ? err.message.split("\n")[0] : String(err)}`);
  }
}
if (!successes) {
  console.error("No working Sepolia DocumentNotary contract could be independently verified.");
  process.exitCode = 1;
} else {
  console.log("At least one candidate responds. Review its bytecode and owner before selecting VITE_CONTRACT_ADDRESS.");
}
