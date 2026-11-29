const assert = require("node:assert/strict");
const { ethers, network } = require("hardhat");

async function main() {
  const local = network.name === "hardhat";
  const chain = await ethers.provider.getNetwork();
  assert.equal(chain.chainId, local ? 31337n : 11155111n, "Unexpected chain ID");
  const [signer, recipient] = await ethers.getSigners();
  assert.ok(signer, "A signer is required for the write diagnostic");

  const factory = await ethers.getContractFactory("DocumentNotary", signer);
  let notary;
  if (local) {
    notary = await factory.deploy();
    await notary.waitForDeployment();
  } else {
    const address = process.env.VITE_CONTRACT_ADDRESS;
    assert.ok(ethers.isAddress(address), "Set a valid VITE_CONTRACT_ADDRESS");
    assert.notEqual(await ethers.provider.getCode(address), "0x", "No contract at configured address");
    notary = factory.attach(address);
  }

  const total = await notary.totalNotarized();
  const owner = await notary.owner();
  assert.notEqual(owner, ethers.ZeroAddress);
  const sample = await notary.getHashes(0, 3);
  assert.equal(BigInt(sample.length), total < 3n ? total : 3n);
  for (const hash of sample) assert.ok((await notary.verify(hash)).exists);
  console.log(`Case 4 passed on ${network.name}. Owner ${owner}, ${total} notarized documents.`);

  assert.ok(await ethers.provider.getBalance(signer.address) > 0n, "Signer needs gas for case 5");
  const hash = ethers.sha256(ethers.randomBytes(32));
  const id = "diagnostic-" + hash.slice(2, 18);
  const name = "Diagnostic.pdf";
  const receipt = await (await notary.notarize(hash, id, name)).wait();
  assert.equal(receipt.status, 1);
  const record = await notary.verify(hash);
  assert.ok(record.exists);
  assert.equal(record.documentId, id);
  assert.equal(record.documentName, name);
  assert.equal(record.notarizedBy, signer.address);
  assert.equal(record.timestamp, BigInt((await ethers.provider.getBlock(receipt.blockNumber)).timestamp));
  assert.equal(await notary.getHashByDocId(id), hash);
  console.log(`Case 5 passed. Verified transaction ${receipt.hash} in block ${receipt.blockNumber}.`);

  if (local) {
    await (await notary.grantDocumentAccess(hash, recipient.address, 1, 0)).wait();
    assert.equal(await notary.hasValidAccess(hash, recipient.address, 1), true);
    assert.equal(await notary.hasValidAccess(hash, recipient.address, 2), false);
    await (await notary.revokeDocumentAccess(hash, recipient.address)).wait();
    assert.equal(await notary.hasValidAccess(hash, recipient.address, 1), false);
    console.log("Document access grant, permission level and revocation passed.");
  }
}

main().catch((error) => {
  console.error(error.shortMessage || error.reason || error.message);
  process.exitCode = 1;
});
