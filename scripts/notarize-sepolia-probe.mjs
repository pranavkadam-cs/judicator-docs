/**
 * One-time synthetic proof on Ethereum Sepolia (NOT mainnet).
 * No real evidence or personally identifiable information is transmitted.
 * Idempotent: re-running verifies existing on-chain proof without rebroadcasting.
 *
 * Requires SEPOLIA_PRIVATE_KEY in a private GitHub Actions secret or local .env.
 * The private key is never printed or written to a file.
 */
import { createHash } from "node:crypto";
import { Contract, JsonRpcProvider, Wallet, formatEther, parseEther, isAddress } from "ethers";

const CHAIN_ID = 11155111n;
const RPC = process.env.SEPOLIA_READ_RPC || "https://ethereum-sepolia-rpc.publicnode.com";
const CONTRACT = process.env.VITE_CONTRACT_ADDRESS || "0x8F8be67eBFC758d4423fd51c9281fc410493D348";
const PRIVATE = process.env.SEPOLIA_PRIVATE_KEY?.trim();
const DOC_ID = "vigil-os-synthetic-connection-probe-v1";
const DOC_NAME = "Vigil.OS synthetic deployment verification - no legal evidence";
const sha = "0x" + createHash("sha256").update("Vigil.OS synthetic Sepolia proof 2026-12-13 version 1").digest("hex");
const abi = [
  "function verify(bytes32) view returns (bool exists,string documentId,string documentName,address notarizedBy,uint256 timestamp)",
  "function notarize(bytes32,string,string)",
  "function totalNotarized() view returns (uint256)"
];
if (!isAddress(CONTRACT)) throw Error("Invalid Sepolia smart contract address.");
const provider = new JsonRpcProvider(RPC);
const network = await provider.getNetwork();
if (network.chainId !== CHAIN_ID) throw Error("RPC is not Ethereum Sepolia; transaction blocked.");
const bytecode = await provider.getCode(CONTRACT);
if (bytecode === "0x") throw Error("No deployed smart contract at configured address.");
const contract = new Contract(CONTRACT, abi, provider);
const old = await contract.verify(sha);
if (old.exists) {
  if (old.documentId !== DOC_ID) throw Error("Synthetic probe hash is unexpectedly claimed by another document.");
  console.log("PASS: Existing permanent synthetic Sepolia notarization confirmed.");
  console.log("Contract:", CONTRACT, "Document ID:", old.documentId, "Notarizer:", old.notarizedBy);
  process.exit(0);
}
if (!PRIVATE) {
  console.log("NOT RUN: Sepolia transaction requires SEPOLIA_PRIVATE_KEY in a GitHub Actions secret.");
  console.log("The contract itself is reachable; on-chain synthetic probe has not yet been notarized.");
  process.exit(0);
}
if (!/^(0x)?[0-9a-fA-F]{64}$/.test(PRIVATE)) throw Error("Invalid Sepolia wallet key format.");
const wallet = new Wallet(PRIVATE.startsWith("0x") ? PRIVATE : "0x"+PRIVATE, provider);
const signer = contract.connect(wallet);
const gas = await signer.notarize.estimateGas(sha, DOC_ID, DOC_NAME);
const fees = await provider.getFeeData();
const gasPrice = fees.maxFeePerGas ?? fees.gasPrice;
if (gasPrice == null) throw Error("RPC has no fee quote; transaction blocked.");
const maximum = gas * gasPrice * 2n;
const cap = parseEther("0.003");
if (maximum > cap) throw Error("Test transaction estimated fee exceeds 0.003 Sepolia ETH safety limit.");
const balance = await provider.getBalance(wallet.address);
if (balance < maximum) throw Error("Test wallet has insufficient Sepolia test ETH for notarization.");
console.log("Sepolia preflight:", "wallet", wallet.address, "balance", formatEther(balance), "estimated maximum test-ETH fee", formatEther(maximum));
const tx = await signer.notarize(sha, DOC_ID, DOC_NAME, { gasLimit: gas * 120n / 100n });
console.log("SYNTHETIC_SEPOLIA_TRANSACTION_URL=https://sepolia.etherscan.io/tx/" + tx.hash);
const receipt = await tx.wait(1);
if (!receipt || receipt.status !== 1) throw Error("Transaction failed or receipt unavailable.");
const proof = await contract.verify(sha);
if (!proof.exists || proof.documentId !== DOC_ID || proof.notarizedBy.toLowerCase() !== wallet.address.toLowerCase()) {
  throw Error("Transaction receipt succeeded but contract verification did not match expected synthetic evidence.");
}
console.log("PASS: Real Sepolia transaction mined in block", receipt.blockNumber, "and independently verified on-chain.");
