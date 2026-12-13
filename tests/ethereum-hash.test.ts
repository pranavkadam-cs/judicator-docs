import { test } from "node:test";
import assert from "node:assert/strict";
import { hexHashToBytes32, bytes32ToHexHash, privacySafeNotaryMetadata } from "../src/lib/ethereum/contract";
import { DEFAULT_SEPOLIA_NOTARY_ADDRESS, ZERO_CONTRACT_ADDRESS, resolveSepoliaNotaryAddress } from "../src/lib/ethereum/known-contracts";

test("valid 64-character SHA-256 digests become canonical bytes32", () => {
  const digest = "AB".repeat(32);
  assert.equal(hexHashToBytes32(digest), "0x" + "ab".repeat(32));
  assert.equal(hexHashToBytes32("0x" + digest), "0x" + "ab".repeat(32));
  assert.equal(bytes32ToHexHash(hexHashToBytes32(digest)), "ab".repeat(32));
});

test("invalid digest length and nonhexadecimal data are always rejected", () => {
  for (const digest of ["", "0x", "f".repeat(63), "f".repeat(65), "x".repeat(64), "0x" + "z".repeat(64)]) {
    assert.throws(() => hexHashToBytes32(digest), /SHA-256 must be exactly/);
  }
});

test("public notary metadata does not leak case ID, user name or document title", () => {
  const documentDigest = "ca".repeat(32);
  const metadata = privacySafeNotaryMetadata(documentDigest);
  assert.equal(metadata.documentId, "vigil-hash-" + documentDigest.slice(0, 16));
  assert.equal(metadata.documentName, "Vigil.OS private evidence digest");
  assert.equal(privacySafeNotaryMetadata("0x" + documentDigest).documentId, metadata.documentId);
  assert.throws(() => privacySafeNotaryMetadata("invalid"), /SHA-256 must be exactly/);
});

test("blank or zero contract env resolves to the existing Sepolia deployment", () => {
  assert.equal(resolveSepoliaNotaryAddress(undefined), DEFAULT_SEPOLIA_NOTARY_ADDRESS);
  assert.equal(resolveSepoliaNotaryAddress(""), DEFAULT_SEPOLIA_NOTARY_ADDRESS);
  assert.equal(resolveSepoliaNotaryAddress("  "), DEFAULT_SEPOLIA_NOTARY_ADDRESS);
  assert.equal(resolveSepoliaNotaryAddress(ZERO_CONTRACT_ADDRESS), DEFAULT_SEPOLIA_NOTARY_ADDRESS);
});

test("valid explicit Sepolia contract address overrides the verified default", () => {
  const alternative = "0xd901f31DAd885610Ab4aBe0f2494B28d06E09Def";
  assert.equal(resolveSepoliaNotaryAddress(alternative), alternative);
  assert.equal(resolveSepoliaNotaryAddress("  " + alternative + "  "), alternative);
});

test("malformed and placeholder contract addresses fail closed", () => {
  for (const value of ["REPLACE_WITH_CONTRACT", "0x123", "0x" + "X".repeat(40), "sepolia"]) {
    assert.equal(resolveSepoliaNotaryAddress(value), ZERO_CONTRACT_ADDRESS);
  }
});
