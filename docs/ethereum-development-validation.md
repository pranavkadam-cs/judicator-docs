# Ethereum development verification (NO website deployment)

## Current verified results
- Full signed **local** EVM development tests pass using disposable Hardhat accounts (chain ID **31337**).
- `DocumentNotary.sol` is compiled and deployed only into a short-lived in-memory test chain; no persistent network is deployed.
- The tests submit two signed transactions; verify mined receipts and `DocumentNotarized` logs; read the exact SHA-256, document metadata and signer back from contract; reject duplicate hashes; and prove modified file bytes do **not** verify against the original digest.
- Existing public Sepolia contracts at `0x8F8be67eBFC758d4423fd51c9281fc410493D348` and `0xd901f31DAd885610Ab4aBe0f2494B28d06E09Def` respond to read-only `getHashes`, `verify`, `owner`, and `totalNotarized` calls. Historic ledger entries have been independently read from both contracts.
- **Not yet verified:** a newly submitted Sepolia transaction by this application's wallet. Historical records and local EVM transactions do not count as a newly submitted Sepolia transaction.

## Run the development tests (free; no wallet required)

```sh
npm install
npm run test:blockchain
npm run test:blockchain:sepolia:read
```

The first command mines signed transactions on **local ephemeral Hardhat**, not Sepolia. Its transaction hashes cannot be searched on Etherscan. The second command queries Sepolia **read-only** using a public RPC and cannot spend funds.

## Complete a real Sepolia test manually — only if you choose to

1. Use a dedicated MetaMask **test wallet**. Select **Sepolia** (chain ID 11155111) and obtain a small amount of **Sepolia test ETH** from a reputable faucet. Never use real ETH or your primary wallet for this test.
2. Run Vigil.OS **locally** via `npm run dev` using your private `.env` (do not commit credentials). Set `VITE_ETH_NETWORK=sepolia`, `VITE_CHAIN_ID=11155111`, `VITE_CONTRACT_ADDRESS=0x8F8be67eBFC758d4423fd51c9281fc410493D348`.
3. Log into the local demonstration app and create/open **a synthetic document only**. The blockchain stores document ID and name **publicly forever**, so do not upload real case names, witness information, or evidence.
4. Open that document's Ethereum notarization section, **Connect MetaMask**, and use **Notarize via MetaMask**. Inspect and explicitly approve the transaction in MetaMask. A transaction costs a small amount of **test ETH**. Reject the request if the network, address, or fee is unexpected.
5. Wait for a **successful mined receipt**. Check the Etherscan transaction link; compare the on-chain document SHA-256 using **Check On-Chain**. Do not mark this complete based only on the wallet's broadcast transaction hash.

The application was hardened to require Sepolia specifically, reject malformed SHA-256 digests, and show success only when `receipt.status === "success"`. It does not submit transactions without a deliberate wallet action.

**Do not paste wallet seed phrases, private keys, MetaMask recovery words, or Supabase server credentials into ChatGPT or GitHub.** If needed for independent confirmation, share only a **public Sepolia Etherscan transaction URL**.

## CI and scope

See [Development Ethereum Actions](https://github.com/pranavkadam-cs/judicator-docs/actions/workflows/verify-ethereum-and-website.yml). The workflow checks historical Sepolia state and performs signed local EVM tests. It does **not** perform Vercel deployment or broadcast new Sepolia transactions. There are no standing token expenditures.
