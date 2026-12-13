/**
 * Development-only Ethereum EVM integration test.
 *
 * Uses Hardhat's in-memory chain and its disposable, prefunded test accounts.
 * Does not deploy to Sepolia, Mainnet, Vercel, or any persistent environment.
 * No wallet secret, RPC API key, or test ETH faucet is needed.
 */
const assert = require("node:assert/strict");
const { createHash } = require("node:crypto");
const hre = require("hardhat");

async function main() {
  const provider = hre.ethers.provider;
  const network = await provider.getNetwork();
  assert.equal(network.chainId, 31337n, "Refusing to send tests outside the local Hardhat chain.");

  const [signer, secondSigner] = await hre.ethers.getSigners();
  assert(signer && secondSigner, "Missing local development signers.");

  const Factory = await hre.ethers.getContractFactory("DocumentNotary", signer);
  const contract = await Factory.deploy();
  await contract.waitForDeployment();
  const address = await contract.getAddress();
  assert.notEqual(await provider.getCode(address), "0x", "Local contract deployment failed.");
  assert.equal((await contract.owner()).toLowerCase(), signer.address.toLowerCase());
  assert.equal(await contract.totalNotarized(), 0n);

  const document = Buffer.from("Vigil.OS local EVM test: synthetic court document - NOT REAL EVIDENCE");
  const originalHash = "0x" + createHash("sha256").update(document).digest("hex");
  const modified = Buffer.from(document);
  modified[0] ^= 1;
  const modifiedHash = "0x" + createHash("sha256").update(modified).digest("hex");
  assert.notEqual(originalHash, modifiedHash);
  const documentId = "LOCAL-EVM-TEST-001";
  const documentName = "Synthetic case record";

  const before = await contract.verify(originalHash);
  assert.equal(before.exists, false);
  const estimate = await contract.notarize.estimateGas(originalHash, documentId, documentName);
  assert(estimate > 0n, "Local EVM cannot estimate notarization gas.");

  // A real signed Ethereum transaction, mined on an ephemeral local chain.
  const tx = await contract.notarize(originalHash, documentId, documentName);
  const receipt = await tx.wait(1);
  assert(receipt && receipt.status === 1 && receipt.blockNumber > 0);
  const code = await provider.getCode(address);
  assert.notEqual(code, "0x");

  const proof = await contract.verify(originalHash);
  assert.equal(proof.exists, true);
  assert.equal(proof.documentId, documentId);
  assert.equal(proof.documentName, documentName);
  assert.equal(proof.notarizedBy.toLowerCase(), signer.address.toLowerCase());
  assert(proof.timestamp > 0n);
  assert.equal(await contract.totalNotarized(), 1n);
  assert.equal((await contract.getHashByDocId(documentId)).toLowerCase(), originalHash.toLowerCase());
  const hashes = await contract.getHashes(0, 10);
  assert.deepEqual([...hashes].map(x => x.toLowerCase()), [originalHash.toLowerCase()]);

  const events = receipt.logs.flatMap(log => {
    try { return [contract.interface.parseLog(log)]; } catch { return []; }
  }).filter(Boolean);
  assert(events.some(e => e.name === "DocumentNotarized"
    && e.args.sha256Hash.toLowerCase() === originalHash.toLowerCase()
    && e.args.notarizedBy.toLowerCase() === signer.address.toLowerCase()),
  "Missing matching DocumentNotarized on-chain event");

  await assert.rejects(
    contract.notarize(originalHash, "MALICIOUS-REPLAY", "should fail"),
    /AlreadyNotarized|reverted|revert|custom error/i,
    "Duplicate document hash must not be notarized twice",
  );
  assert.equal(await contract.totalNotarized(), 1n, "Replay unexpectedly mutated contract");

  const modifiedProof = await contract.verify(modifiedHash);
  assert.equal(modifiedProof.exists, false, "A tampered document must not verify against original hash");

  // Show this contract permits *any* funded wallet to notarize, not only owner.
  const freshHash = "0x" + createHash("sha256").update("another synthetic record").digest("hex");
  const secondTx = await contract.connect(secondSigner).notarize(freshHash, "LOCAL-EVM-TEST-002", "Other signer");
  const secondReceipt = await secondTx.wait(1);
  assert.equal(secondReceipt?.status, 1);
  assert.equal((await contract.verify(freshHash)).notarizedBy.toLowerCase(), secondSigner.address.toLowerCase());
  assert.equal(await contract.totalNotarized(), 2n);

  console.log("PASS: Ethereum contract deployed on ephemeral Hardhat EVM only (chain 31337).");
  console.log("PASS: Real LOCAL signed transactions mined:", tx.hash, secondTx.hash);
  console.log("PASS: On-chain SHA-256, receipt, event, signer and document metadata match.");
  console.log("PASS: Duplicate hash rejected and tampered document hash not notarized.");
  console.log("NOTE: This is NOT evidence of a Sepolia transaction. Sepolia needs user-approved MetaMask signing.");
}
main().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
