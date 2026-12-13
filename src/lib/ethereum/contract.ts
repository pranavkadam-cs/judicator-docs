/**
 * Vigil.OS — DocumentNotary contract ABI and typed helpers
 *
 * The ABI mirrors DocumentNotary.sol exactly.
 * After deploying the contract on Remix IDE, paste the ABI here if you change it.
 */

export const DOCUMENT_NOTARY_ABI = [
  // Write
  {
    name: "notarize",
    type: "function",
    stateMutability: "nonpayable",
    inputs: [
      { name: "sha256Hash",   type: "bytes32" },
      { name: "documentId",   type: "string"  },
      { name: "documentName", type: "string"  },
    ],
    outputs: [],
  },
  // Read
  {
    name: "verify",
    type: "function",
    stateMutability: "view",
    inputs: [
      { name: "sha256Hash", type: "bytes32" },
    ],
    outputs: [
      { name: "exists",       type: "bool"    },
      { name: "documentId",   type: "string"  },
      { name: "documentName", type: "string"  },
      { name: "notarizedBy",  type: "address" },
      { name: "timestamp",    type: "uint256" },
    ],
  },
  {
    name: "getHashByDocId",
    type: "function",
    stateMutability: "view",
    inputs:  [{ name: "documentId", type: "string" }],
    outputs: [{ name: "", type: "bytes32" }],
  },
  {
    name: "totalNotarized",
    type: "function",
    stateMutability: "view",
    inputs:  [],
    outputs: [{ name: "", type: "uint256" }],
  },
  {
    name: "getHashes",
    type: "function",
    stateMutability: "view",
    inputs:  [
      { name: "offset", type: "uint256" },
      { name: "limit",  type: "uint256" },
    ],
    outputs: [{ name: "", type: "bytes32[]" }],
  },
  // Events
  {
    name: "DocumentNotarized",
    type: "event",
    inputs: [
      { name: "sha256Hash",   type: "bytes32", indexed: true  },
      { name: "documentId",   type: "string",  indexed: true  },
      { name: "documentName", type: "string",  indexed: false },
      { name: "notarizedBy",  type: "address", indexed: true  },
      { name: "timestamp",    type: "uint256", indexed: false },
    ],
  },
  // Errors
  {
    name: "AlreadyNotarized",
    type: "error",
    inputs: [{ name: "sha256Hash", type: "bytes32" }],
  },
] as const;

/** Convert a strict 32-byte SHA-256 digest into an Ethereum bytes32 value. */
export function hexHashToBytes32(hexHash: string): `0x${string}` {
  const hex = hexHash.startsWith("0x") ? hexHash.slice(2) : hexHash;
  if (!/^[0-9a-fA-F]{64}$/.test(hex)) {
    throw new Error("SHA-256 must be exactly 64 hexadecimal characters; refusing to notarize an invalid digest.");
  }
  return `0x${hex.toLowerCase()}` as `0x${string}`;
}

/**
 * On-chain names and IDs are PUBLIC FOREVER, even on Sepolia. Never transmit
 * real case titles, witness names or internal document identifiers.
 * The document SHA-256 itself is the authoritative link for verification.
 */
export function privacySafeNotaryMetadata(sha256Hash: string): {
  documentId: string;
  documentName: string;
} {
  const digest = hexHashToBytes32(sha256Hash);
  return {
    documentId: `vigil-hash-${digest.slice(2, 18)}`,
    documentName: "Vigil.OS private evidence digest",
  };
}

/** Convert a bytes32 value back to a hex string */
export function bytes32ToHexHash(bytes32: string): string {
  return bytes32.startsWith("0x") ? bytes32.slice(2) : bytes32;
}

export { DOCUMENT_NOTARY_BYTECODE } from "./bytecode";

