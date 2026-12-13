import { test } from "node:test";
import assert from "node:assert/strict";
import { hexHashToBytes32, bytes32ToHexHash } from "../src/lib/ethereum/contract";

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
