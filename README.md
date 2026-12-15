# Vigil.OS | Judicator Docs

Vigil.OS is an academic document management system for legal and investigative teams. It brings case dossiers, digital documents, physical evidence and custody records into one workspace. The project addresses Smart India Hackathon problem statement 26190.

## What you can do

- Create case dossiers, manage document versions and transfer cases between departments with a recorded custody history.
- Register physical evidence and track its lifecycle alongside digital case files.
- Control access through roles and classification levels. Sessions persist across server restarts and are invalidated on logout.
- Extract text from PDFs and scanned images. Digital PDFs use direct text extraction where possible. Scans use the configured OCR provider, with Tesseract available for local OCR. Document intelligence uses extracted text to surface grounded summaries, dates and case references.
- Compute SHA-256 hashes for uploaded versions and verify file bytes before download. The system blocks downloads when integrity checks fail.
- Sign supported documents with RSA-SHA256, verify signatures and inspect the local hash-chained audit ledger.
- Optionally anchor document hashes on Ethereum Sepolia and verify them against the deployed contract.

## Run the local demo

Install **Node.js 22 LTS or newer** with npm, then run:

```bash
git clone https://github.com/pranavkadam-cs/judicator-docs.git
cd judicator-docs
npm ci
npm run dev
```

On Windows you can also launch `START-VIGIL.cmd`. Open [http://localhost:8080/login](http://localhost:8080/login). The local demo uses a JSON registry and file storage under `.data/`. You can try it without a Supabase account or wallet.

| Local demo role | Email | Password |
| --- | --- | --- |
| Admin | `admin@vigil.os` | `admin123` |
| Investigator | `investigator@vigil.os` | `invest123` |
| Viewer | `viewer@vigil.os` | `viewer123` |

These are public credentials for synthetic demo data. Set up private accounts before using the system with sensitive records. See the [demo handoff guide](docs/buyer-quickstart.md).

## Store new PDFs in Supabase Project 2

Supabase mode keeps the registry in PostgreSQL and document bytes in the private `evidence-vault` bucket.

1. Copy [`.env.project2.example`](.env.project2.example) to a private server-side `.env` in the repository root. Configure the Project 2 URL, publishable key and `SUPABASE_SECRET_KEY` for the same project. Keep the server secret out of Git and all `VITE_*` variables.
2. Set `SUPABASE_STORAGE_BUCKET=evidence-vault`, `VIGIL_REQUIRE_CLOUD=1` and `VIGIL_SEED_CLOUD_FROM_LOCAL=0`. Cloud-required mode reports an error if it cannot persist the upload to Supabase.
3. For an empty **demo** registry only, run `npm run cloud:init:demo` once. This seeds synthetic data and preserves an existing active registry. Then run `npm run doctor:env` and start the app with `npm run dev`. Once configured, Windows users can launch it with `Start-Project2-Windows.cmd`.
4. Upload a new synthetic PDF to a dossier. Look for **Supabase upload confirmed** in the app, then verify the object in **Storage → evidence-vault → vigil/cases/** and its metadata in **Table Editor → vigil_documents**. The active registry snapshot is in `vigil_registry_snapshot`.

Existing local PDFs remain under `.data/` until explicitly migrated or re-uploaded. See the [cloud storage setup and troubleshooting guide](docs/cloud-storage-setup.md) and [Supabase schema](supabase/schema.sql).

## Sepolia notarization

For manual notarization, connect MetaMask on Sepolia and approve the transaction with test ETH. The app supplies a default Sepolia contract address, and `VITE_CONTRACT_ADDRESS` can override it. Public transactions contain the digest and privacy-safe metadata. PDF bytes stay in the configured storage backend.

For the synthetic cloud demo, an optional server relay can notarize verified Supabase uploads using a dedicated Sepolia test wallet. Enable it with `VIGIL_ENABLE_SEPOLIA_RELAY=1` and configure `VIGIL_SEPOLIA_RELAY_PRIVATE_KEY` in the private server environment. Remove the retired `SEPOLIA_PRIVATE_KEY` from the app environment. See the [relay setup and retry behavior](docs/one-time-sepolia-relay.md) and [Ethereum validation guide](docs/ethereum-development-validation.md).

## Build and test

| Command | Purpose |
| --- | --- |
| `npm run build` | Build the production bundle |
| `npm test` | Run automated checks for integrity, OCR, document intelligence, auth persistence, custody workflows and configuration |
| `npm run test:integrity` | Run the file integrity suite |
| `npm run test:ocr` | Run the OCR suite |
| `npm run doctor:env` | Check Project 2 configuration and live dependencies |
| `npm run test:blockchain` | Test notarization against a local Hardhat network |

The updated application passed **44 automated tests** and the production build. Use the Project 2 upload check above and the Sepolia validation guide to verify live services in your environment.

## Project layout

| Location | Contents |
| --- | --- |
| [`src/routes/`](src/routes/) | Login, case, document, asset and audit screens |
| [`src/lib/`](src/lib/) | Authentication, document workflows, OCR, persistence and Ethereum integration |
| [`supabase/`](supabase/) | Database schema |
| [`contracts/`](contracts/) | Solidity contracts |
| [`tests/`](tests/) and [`e2e/`](e2e/) | Automated and browser test suites |
| [`docs/`](docs/) | Setup and validation guides |

The app uses React, TanStack Start, TypeScript, Vite and Tailwind CSS. See [file integrity](SHA256_INTEGRITY.md), [OCR architecture](OCR_ARCHITECTURE.md) and [blockchain architecture](BLOCKCHAIN_ARCHITECTURE.md) for implementation details.
