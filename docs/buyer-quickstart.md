# Vigil.OS — first-run and buyer handoff (local demo)

Vigil.OS supports a **wallet-free local demonstration**. MetaMask is **not**
required to log in, navigate cases, upload and process demo documents, run OCR,
check SHA-256 integrity, view the local cryptographic audit ledger, or query
existing Sepolia notarizations **read-only**.

## First launch on Windows (no wallet, no deployment)

1. Install **Node.js 22 LTS** (includes npm) from https://nodejs.org/.
2. Download and extract the **complete repository ZIP** into an ordinary folder.
3. Double-click **`START-VIGIL.cmd`** in the folder containing `package.json`.
   The launcher installs missing npm dependencies and starts the local server.
4. Open **http://localhost:8080/login** in Brave, Chrome, or Edge.
5. For a **fresh, isolated academic demo only**, the registry seeds an admin
   account (`admin@vigil.os` / `admin123`). Do **not** reuse these credentials
   in any production or customer environment.
6. Open **Cases → Documents → Blockchain** to try the core workflow. **You do
   not need to click Connect MetaMask to use these features.**

**Alternative:** Open a terminal in the folder containing `package.json`,
run `npm install` once and then `npm run dev`.

**No .env file is necessary for the local fallback/demo scenario.** Cloud
Supabase, third-party OCR credentials and wallet-based Ethereum writes are
optional integrations. Each must be configured separately if a buyer requires
them. Do not copy somebody else's real `.env` or database keys.

## What needs a wallet?

| Capability | MetaMask required? |
| --- | --- |
| Sign in and browse locally seeded demo cases | No |
| Upload sample PDFs and extract OCR text | No (local provider) |
| Verify file hashes and local audit ledger | No |
| Read existing Sepolia contract records | No |
| Anchor a **new** SHA-256 digest permanently on Sepolia | **Yes** — user's wallet + Sepolia test ETH + explicit confirmation |

When a buyer chooses to publish a new notarization, guide them to:
- Install MetaMask in **their own** normal browser (embedded previews may not
  support browser wallet extensions).
- Create **their own** wallet and connect it to Sepolia (chain ID 11155111).
- Fund with test ETH from a Sepolia faucet if required.
- Open a document and select **Notarize via MetaMask**.
- Explicitly approve the transaction and verify that its receipt is **mined**.
- Review the independent public proof at https://sepolia.etherscan.io/.

The existing shared **demo** contract is
`0x8F8be67eBFC758d4423fd51c9281fc410493D348` on Sepolia; a second
reported contract also exists. **Do not deploy another contract just because
a browser lacks MetaMask.** A buyer who requires an independently owned
production or test deployment should set up their own contract and infrastructure.

**Do not request, upload, embed, sell, or distribute anyone's wallet private
key or recovery phrase.** MetaMask confirmations cannot be bypassed by
front-end code. A managed signing service is a **different, higher-risk
architecture** requiring enterprise key management, permissions, billing,
security review and operational monitoring; it is not enabled here.

## Security boundary for commercial deliveries

This is a **local development/demo handoff**, not evidence of a fully audited,
multi-tenant, regulated production service.

Before selling a production deployment:
- Replace default/demo authentication and test users; ensure secure
  account provisioning, role checks, session configuration and account recovery.
- Keep **each buyer's** data, storage bucket, secrets, and billing isolated.
  Provide securely rotated **server-only** Supabase credentials through the
  buyer's own server environment; never commit credentials to GitHub.
- Use real HTTPS, backups and restore tests, audit logging, rate limits,
  monitoring, vulnerability review and legal/privacy review for actual case data.
- Decide whether to use a buyer-owned blockchain contract and who pays gas.
  Shared Sepolia is a public **test network**, not a private legal records vault.
- Avoid uploading real witness names or other confidential metadata to any
  public chain. Only privacy-safe SHA-256 fingerprints should be anchored.

The default local onboarding path deliberately does not deploy to Vercel,
Cloudflare or any other hosting service.

## Troubleshooting

- **`npm ENOENT package.json`:** Run the launcher in the folder containing
  `package.json`, not one directory above it.
- **`node` not recognized:** Install Node.js 22 and reopen the terminal.
- **MetaMask not detected:** The core demo still works. Only install MetaMask
  if you want to sign new public blockchain transactions.
- **Brave shows a different wallet:** Prefer MetaMask extension over Brave Wallet
  for the Sepolia signing flow.
- **GitHub pages / in-app preview:** They do not run the local Node app or share
  the wallet extension from a different browser profile.
- **Supabase setup errors:** For a local demo do not import someone else's
  cloud credentials. For actual cloud persistence, configure a *new*, correctly
  isolated Supabase project and run `npm run doctor:env` privately.
