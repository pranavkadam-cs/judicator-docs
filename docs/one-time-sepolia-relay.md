# One-time Sepolia automatic notarization (synthetic academic demo only)

MetaMask cannot grant blanket permission for ordinary future contract calls. This application supports a separate, opt-in server signing wallet instead. Do not export your everyday MetaMask account, use a mainnet wallet, reuse a disclosed key, or share secrets in chat or GitHub.

1. Create a brand-new dedicated Sepolia test wallet locally; fund it with a small amount of test ETH only.
2. In the server's private ignored `.env`, set `VIGIL_ENABLE_SEPOLIA_RELAY=1` and `VIGIL_SEPOLIA_RELAY_PRIVATE_KEY` to the new dedicated wallet key. Remove any legacy `SEPOLIA_PRIVATE_KEY`.
3. Keep `VIGIL_REQUIRE_CLOUD=1`, and run `npm run doctor:env` then restart `npm run dev`.
4. Upload a synthetic PDF as ADMIN or INVESTIGATOR. The backend commits to Supabase first, verifies the cloud file SHA-256, checks chain 11155111 and duplicates, signs with the dedicated wallet, caps each transaction at 0.003 test ETH, and checks the receipt and contract. The document version records separate real Sepolia status/hash/block fields; local simulated ledger IDs are not live transaction hashes.
5. If unavailable, the document remains stored in Supabase. Use the authorized retry button on the document page; a pending hash is checked rather than blindly rebroadcast. Manual MetaMask remains optional. Set the flag to 0 and restart to disable.

No real legal evidence, personal data or valuable wallet funds should be used with this demo. Blockchain digests are public and permanent. This single-instance relay serializes signing in-process; a production deployment requires a secure key vault, durable queue, multi-instance locking, explicit per-user permissions, spend monitoring, and reconciliation of pending transactions.
