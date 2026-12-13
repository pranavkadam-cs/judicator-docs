# Vigil.OS — Local Final-Year Project Readiness Checklist

**Scope:** application development and testing only. **No website deployment.**
The GitHub repository is a testable full-stack application; a passing CI build does not mean your own Windows PC or wallet is already connected.

## Start on Windows (Node.js 22+)

1. Download or `git clone https://github.com/pranavkadam-cs/judicator-docs.git`.
2. Open the **inner folder that contains `package.json`**, not an outer ZIP extraction wrapper.
3. Copy `.env.project2.example` to `.env` within that same folder.
4. Fill only the Supabase Project **2** public key and **rotated server secret** privately. The project URL is `https://ilkmkypizmvuxsivzada.supabase.co`. The *other* URL previously supplied (`vthtoklesedyclfsdnoo`) identifies a different project and its secret does **not** belong to Project 2.
5. Run `npm install`, then `npm run doctor:env`, then `npm run dev`. Open `http://localhost:8080/login`.
6. Alternatively, use `Start-Project2-Windows.cmd` inside the downloaded repository: it operates from its own directory, validates private settings, installs dependencies and starts the development server.

If PowerShell reports `ENOENT: package.json`, you are in the wrong directory. Find it without exposing secrets:

```powershell
Get-ChildItem -Path D:\judicator-docs-main -Filter package.json -File -Recurse | Select-Object FullName
```

Change directory to the printed folder, then run the commands from step 5.

### Security: private credentials were posted previously

The Sepolia wallet private key and an old Supabase server key were disclosed in a previous chat. **Do not use them for any further testing.** Transfer any remaining test funds to a new dedicated test wallet, rotate the exposed Supabase key and any exposed third-party API tokens, and remove `SEPOLIA_PRIVATE_KEY`, `SUPABASE_SERVICE_ROLE_KEY` aliases, and embedded Alchemy keys from your local `.env`. MetaMask browser signing does not require placing your wallet's private key in the app environment.

Do not paste new keys, tokens or seed phrases into chat, GitHub issues, screenshots or CI logs.

## What the automated tests do verify

- Authentication, authorization and browser navigation in an ephemeral Node application.
- OCR/integrity and AI document intelligence test suites.
- Private Supabase **Project 2** read/write and private evidence-vault upload/download with digest checking (synthetic temporary records; test files removed afterward).
- Two signed notarization transactions on a disposable Hardhat local EVM; duplicate hashes and tampering are rejected.
- Read-only queries to previously deployed Sepolia contracts and their historical on-chain records.

## What still requires an operator

**MetaMask approval** for a *new* Sepolia testnet transaction. Open the local app, sign in, upload a *synthetic* document, connect a **new** dedicated wallet with Sepolia test ETH, and approve the transaction. Confirm the resulting successful mined receipt and on-chain hash. The local Ethereum tests are not the same as a new Sepolia transaction.

**Cloud data initialization:** database connectivity does not import historical local legal records automatically. `VIGIL_SEED_CLOUD_FROM_LOCAL=0` is intentional. Until an `active` registry snapshot exists in the specified Supabase project, the app's demo registry stays local. To explicitly initialize the cloud from **verified synthetic-only** local demo data, an operator may set `VIGIL_SEED_CLOUD_FROM_LOCAL=1` and start the app, then revert it to `0`. Never enable this if local files might contain real case evidence. Optional `VIGIL_REQUIRE_CLOUD=1` makes the application reject missing/unavailable cloud storage rather than silently falling back to local data.

**Important:** The demo users have publicly documented sample passwords and the app uses in-memory sessions. Do not expose the application to the public internet or use real legal evidence without replacing demo authentication and completing a security review.

## Convenient validation

```bash
npm run doctor:env
npm test
npx tsx --test tests/document-intelligence.test.ts
npm run test:blockchain
npm run test:blockchain:sepolia:read
npm run dev
```

GitHub Actions test reports are under [Actions](https://github.com/pranavkadam-cs/judicator-docs/actions). No Vercel steps are included in these development workflows.
