/* ─────────────────────────────────────────────────────────────
 *  Vigil.OS — Server-Side Ethereum Sepolia Integration
 *  Direct JSON-RPC calls via Alchemy / Ethers
 * ───────────────────────────────────────────────────────────── */

import "dotenv/config";
import { ethers } from "ethers";
import { hexHashToBytes32, DOCUMENT_NOTARY_ABI, privacySafeNotaryMetadata } from "./contract";
import { resolveSepoliaNotaryAddress, ZERO_CONTRACT_ADDRESS } from "./known-contracts";

function getRpcUrl(): string {
  return (
    process.env["VITE_ALCHEMY_RPC_URL"] ||
    (process.env["VITE_ALCHEMY_API_KEY"]
      ? `https://eth-sepolia.g.alchemy.com/v2/${process.env["VITE_ALCHEMY_API_KEY"]}`
      : "https://ethereum-sepolia-rpc.publicnode.com")
  );
}

function getContractAddress(): string {
  // Server verification must use the same effective Sepolia contract as the UI.
  // A blank .env field is not evidence that the contract is undeployed.
  if (process.env["VITE_ETH_NETWORK"] &&
      process.env["VITE_ETH_NETWORK"] !== "sepolia") {
    return "";
  }
  const address = resolveSepoliaNotaryAddress(process.env["VITE_CONTRACT_ADDRESS"]);
  return address === ZERO_CONTRACT_ADDRESS ? "" : address;
}

function getPrivateKey(): string | undefined {
  const pk = process.env["VIGIL_SEPOLIA_RELAY_PRIVATE_KEY"]?.trim();
  if (!pk || !/^(0x)?[0-9a-fA-F]{64}$/.test(pk)) return undefined;
  return pk.startsWith("0x") ? pk : `0x${pk}`;
}

function createProvider(): ethers.JsonRpcProvider {
  return new ethers.JsonRpcProvider(getRpcUrl());
}

export interface SepoliaVerifyResult {
  configured: boolean;
  contractAddress: string;
  sha256Hash: string;
  exists: boolean;
  documentId?: string;
  documentName?: string;
  notarizedBy?: string;
  timestamp?: number;
  timestampFormatted?: string;
  etherscanAddressUrl: string;
  network: string;
  chainId: number;
}

export async function verifyDocumentOnChainServer(
  sha256Hash: string
): Promise<SepoliaVerifyResult> {
  const contractAddress = getContractAddress();
  const etherscanAddressUrl = `https://sepolia.etherscan.io/address/${contractAddress}`;

  if (!contractAddress || contractAddress === "0x0000000000000000000000000000000000000000") {
    return {
      configured: false,
      contractAddress: "",
      sha256Hash,
      exists: false,
      etherscanAddressUrl,
      network: "sepolia",
      chainId: 11155111,
    };
  }

  try {
    const provider = createProvider();
    const contract = new ethers.Contract(
      contractAddress,
      DOCUMENT_NOTARY_ABI,
      provider
    );

    const bytes32Hash = hexHashToBytes32(sha256Hash);
    const [exists, documentId, documentName, notarizedBy, timestampBig] =
      await contract.verify(bytes32Hash);

    const timestampNum = Number(timestampBig);

    return {
      configured: true,
      contractAddress,
      sha256Hash,
      exists: Boolean(exists),
      documentId: exists ? documentId : undefined,
      documentName: exists ? documentName : undefined,
      notarizedBy: exists ? notarizedBy : undefined,
      timestamp: exists ? timestampNum : undefined,
      timestampFormatted: exists && timestampNum > 0
        ? new Date(timestampNum * 1000).toUTCString()
        : undefined,
      etherscanAddressUrl,
      network: "sepolia",
      chainId: 11155111,
    };
  } catch (err: any) {
    console.error("[Ethereum.server] Error verifying hash on chain:", err);
    return {
      configured: false,
      contractAddress,
      sha256Hash,
      exists: false,
      etherscanAddressUrl,
      network: "sepolia",
      chainId: 11155111,
    };
  }
}

export function isSepoliaRelayEnabled(): boolean {
  return process.env.NODE_ENV !== "test" &&
    process.env.VIGIL_ENABLE_SEPOLIA_RELAY === "1" && Boolean(getPrivateKey()) &&
    Boolean(getContractAddress());
}

export type RelayResult = {
  success: boolean;
  state: "CONFIRMED" | "ALREADY_NOTARIZED" | "PENDING" | "FAILED" | "DISABLED";
  txHash?: string;
  blockNumber?: number;
  etherscanTxUrl?: string;
  error?: string;
};

// Serialize signing within the single-instance academic deployment.
let relayTail: Promise<unknown> = Promise.resolve();
export function notarizeDocumentOnChainServer(params: {
  sha256Hash: string;
  documentId: string;
  documentName: string;
  pendingTxHash?: string;
}): Promise<RelayResult> {
  const job = relayTail.then(() => performRelay(params));
  relayTail = job.catch(() => undefined);
  return job;
}

async function performRelay(params: {
  sha256Hash: string;
  documentId: string;
  documentName: string;
  pendingTxHash?: string;
}): Promise<RelayResult> {
  if (!isSepoliaRelayEnabled()) return { success: false, state: "DISABLED", error: "One-time dedicated Sepolia relay setup is not enabled." };
  const privateKey = getPrivateKey();
  const contractAddress = getContractAddress();
  if (!privateKey || !contractAddress) return { success: false, state: "DISABLED" };
  const provider = createProvider();
  let txHash: string | undefined;
  try {
    const network = await provider.getNetwork();
    if (network.chainId !== 11155111n) throw new Error("Wrong network");
    if (await provider.getCode(contractAddress) === "0x") throw new Error("No contract");
    const wallet = new ethers.Wallet(privateKey, provider);
    const contract = new ethers.Contract(contractAddress, DOCUMENT_NOTARY_ABI, wallet);
    const digest = hexHashToBytes32(params.sha256Hash);
    const existing = await contract.verify(digest);
    if (existing[0]) {
      return { success: true, state: "ALREADY_NOTARIZED", ...(params.pendingTxHash ? {txHash: params.pendingTxHash, etherscanTxUrl: "https://sepolia.etherscan.io/tx/"+params.pendingTxHash} : {}) };
    }
    if (params.pendingTxHash) {
      const receipt = await provider.getTransactionReceipt(params.pendingTxHash);
      if (!receipt || receipt.status === 1) return { success: false, state: "PENDING", txHash: params.pendingTxHash, error: "Previous transaction is still awaiting on-chain verification. No duplicate sent." };
      // A mined revert can be retried explicitly.
    }
    const metadata = privacySafeNotaryMetadata(params.sha256Hash);
    const estimated = await contract.notarize.estimateGas(digest, metadata.documentId, metadata.documentName);
    const gasLimit = estimated * 120n / 100n;
    const fees = await provider.getFeeData();
    const maxFeePerGas = fees.maxFeePerGas;
    const maxPriorityFeePerGas = fees.maxPriorityFeePerGas;
    if (maxFeePerGas == null || maxPriorityFeePerGas == null ||
        gasLimit * maxFeePerGas > ethers.parseEther("0.003")) {
      return { success: false, state: "FAILED", error: "Sepolia fee quote exceeds safety limit or is unavailable." };
    }
    if (await provider.getBalance(wallet.address) < gasLimit * maxFeePerGas) {
      return { success: false, state: "FAILED", error: "Dedicated wallet needs Sepolia test ETH." };
    }
    const tx = await contract.notarize(digest, metadata.documentId, metadata.documentName, {
      gasLimit, maxFeePerGas, maxPriorityFeePerGas, chainId: 11155111,
    });
    txHash = tx.hash;
    const receipt = await tx.wait(1, 60000);
    if (!receipt) return { success: false, state: "PENDING", txHash };
    if (receipt.status !== 1) return { success: false, state: "FAILED", txHash, error: "Sepolia transaction reverted." };
    const proof = await contract.verify(digest);
    if (!proof[0] || String(proof[3]).toLowerCase() !== wallet.address.toLowerCase()) {
      return { success: false, state: "PENDING", txHash, error: "Receipt mined, but digest proof needs re-verification." };
    }
    return { success: true, state: "CONFIRMED", txHash, blockNumber: receipt.blockNumber, etherscanTxUrl: "https://sepolia.etherscan.io/tx/"+txHash };
  } catch {
    // RPC exceptions may contain request internals; never return raw details.
    return { success: false, state: txHash ? "PENDING" : "FAILED", ...(txHash ? {txHash} : {}), error: "Sepolia relay could not confirm the transaction; check network, contract and test-wallet funding." };
  } finally { provider.destroy(); }
}

export async function getSepoliaChainStatusServer(): Promise<{
  configured: boolean;
  contractAddress: string;
  deployerAddress?: string;
  deployerBalanceEth?: string;
  totalNotarized: number;
  network: string;
  chainId: number;
  rpcUrl: string;
}> {
  const contractAddress = getContractAddress();
  const rpcUrl = getRpcUrl();
  const privateKey = getPrivateKey();

  let deployerAddress: string | undefined;
  let deployerBalanceEth: string | undefined;
  let totalNotarized = 0;
  let contractVerified = false;

  try {
    const provider = createProvider();
    if (!contractAddress) throw new Error("No Sepolia contract configured.");
    const code = await provider.getCode(contractAddress);
    if (code === "0x") throw new Error("No deployed contract bytecode at configured address.");
    const contract = new ethers.Contract(
      contractAddress,
      DOCUMENT_NOTARY_ABI,
      provider
    );

    if (privateKey) {
      const wallet = new ethers.Wallet(privateKey, provider);
      deployerAddress = wallet.address;
      const bal = await provider.getBalance(wallet.address);
      deployerBalanceEth = ethers.formatEther(bal);
    }

    const total = await contract.totalNotarized();
    totalNotarized = Number(total);
    contractVerified = true;
  } catch (err) {
    console.error("[Ethereum.server] Error getting chain status:", err);
  }

  return {
    configured: contractVerified,
    contractAddress,
    deployerAddress,
    deployerBalanceEth,
    totalNotarized,
    network: "sepolia",
    chainId: 11155111,
    rpcUrl: (() => { try { return new URL(rpcUrl).origin + "/[redacted]"; } catch { return "[configured]"; } })(),
  };
}
