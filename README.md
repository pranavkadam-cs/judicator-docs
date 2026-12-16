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

## System architecture

```mermaid
flowchart TD
    UI["React browser UI"] --> API["TanStack Start server functions"]
    API --> AUTH["Session, role and clearance checks"]
    AUTH --> DMS["Case and document services"]
    DMS --> REG["Registry persistence"]
    DMS --> FILES["Document byte storage"]
    DMS --> OCR["PDF text extraction and OCR"]
    DMS --> AUDIT["Integrity checks, signatures and local audit ledger"]
    REG --> DB["Supabase PostgreSQL or local JSON"]
    FILES --> BUCKET["Private Supabase bucket or local filesystem"]
    DMS --> RELAY["Optional server relay"]
    RELAY --> SEP["Ethereum Sepolia"]
    UI --> WALLET["Optional MetaMask signing"]
    WALLET --> SEP
```

The browser calls TanStack Start server functions for case and document operations. The server checks the session and clearance before granting access. In Project 2, PostgreSQL stores the case registry and metadata, while the private `evidence-vault` bucket stores the uploaded bytes. The diagram shows the local demo and Project 2 storage paths.

### Document upload and verification

1. A user opens a dossier and submits a document. The server checks access and computes a SHA-256 digest for the new version.
2. The selected storage backend saves the original bytes. The registry records the file's storage location, version and digest. In cloud-required mode, an unavailable Supabase backend causes the operation to report an error.
3. The OCR pipeline extracts a digital PDF's text or sends supported scans to the configured OCR provider. Authorized users can inspect the extracted text and the document intelligence results.
4. Use **Documents → Download** (or **Detail → Download & Verify File** for a specific revision). The server checks dossier and document access, retrieves cloud evidence directly from the private vault, and recalculates SHA-256. Only the original verified bytes are delivered to the browser using the original filename. A missing object or digest mismatch blocks delivery; no replacement evidence is generated.
5. Where enabled, the server relay can notarize the hash of a verified cloud upload. Users can also initiate manual notarization with MetaMask. Sepolia records the digest and privacy-safe metadata while the document bytes stay in storage.

## Run the local demo

Install **Node.js 22 LTS or newer** with npm, then run:

```bash
git clone https://github.com/pranavkadam-cs/judicator-docs.git
cd judicator-docs
npm ci
npm run dev
```

For the cloud-connected project, launch `START-VIGIL.cmd` on Windows (or run `npm run dev` after configuring your private `.env`). Startup checks the private bucket and active registry before accepting any uploads. Open [http://localhost:8080/login](http://localhost:8080/login). For a one-click offline UI preview on Windows, double-click `PREVIEW-VIGIL.cmd`. It checks Node.js, installs missing dependencies, finds an available local port, and opens the browser when the login page responds. Keep the terminal open. On other platforms, use `npm run dev:demo`. Preview files remain in `.data/storage` and are **not** uploaded to Supabase; use synthetic data only.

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

Existing local PDFs remain under `.data/` until explicitly migrated or re-uploaded. Fresh local demo registries contain valid, explicitly synthetic PDFs. An existing sealed file is never silently replaced; old damaged or missing originals require recovery from a trusted backup or a new revision. See the [cloud storage setup and troubleshooting guide](docs/cloud-storage-setup.md) and [Supabase schema](supabase/schema.sql).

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

## Source file map

| Area | Files to open | What to look for |
| --- | --- | --- |
| Browser entry and routing | [`src/router.tsx`](src/router.tsx), [`src/routes/__root.tsx`](src/routes/__root.tsx) | Root layout and application routing |
| Screens | [`login.tsx`](src/routes/login.tsx), [`cases.$caseId.tsx`](src/routes/cases.$caseId.tsx), [`documents.$docId.tsx`](src/routes/documents.$docId.tsx), [`assets.tsx`](src/routes/assets.tsx) | Sign-in, dossier details, document details and asset management |
| Authentication | [`auth.functions.ts`](src/lib/auth.functions.ts), [`auth.server.ts`](src/lib/auth.server.ts) | Server function entry points, session persistence and access checks |
| Case and document workflows | [`dms.functions.ts`](src/lib/dms.functions.ts), [`dms.server.ts`](src/lib/dms.server.ts), [`dms-types.ts`](src/lib/dms-types.ts) | Case transfers, asset custody, uploads, versions, verified downloads and data types |
| Registry and metadata | [`registry.server.ts`](src/lib/registry.server.ts), [`supabase-db.server.ts`](src/lib/supabase-db.server.ts), [`schema.sql`](supabase/schema.sql) | Persistence rules, snapshot synchronization and database schema |
| Document bytes | [`storage.server.ts`](src/lib/storage.server.ts), [`supabase-storage.server.ts`](src/lib/supabase-storage.server.ts) | Local file storage and private Supabase object operations |
| OCR and document intelligence | [`pdf-extractor.ts`](src/lib/ocr/pdf-extractor.ts), [`ocr-service.ts`](src/lib/ocr/ocr-service.ts), [`document-intelligence.ts`](src/lib/document-intelligence.ts) | PDF text extraction, OCR provider selection and analysis of extracted text |
| Integrity and signatures | [`crypto.server.ts`](src/lib/crypto.server.ts), [`digital-signature.server.ts`](src/lib/digital-signature.server.ts), [`blockchain.server.ts`](src/lib/blockchain.server.ts) | Hashing, RSA signatures and the local hash-chained ledger |
| Sepolia integration | [`NotarizeButton.tsx`](src/lib/ethereum/NotarizeButton.tsx), [`ethereum.server.ts`](src/lib/ethereum/ethereum.server.ts), [`DocumentNotary.sol`](contracts/DocumentNotary.sol) | Manual notarization UI, server relay and on-chain contract |
| Launch and verification | [`package.json`](package.json), [`start-project2.ps1`](scripts/start-project2.ps1), [`workflows.test.ts`](tests/workflows.test.ts), [`auth-and-document-clearance.spec.ts`](e2e/auth-and-document-clearance.spec.ts) | Commands, Windows cloud startup, workflow tests and browser checks |

The app uses React, TanStack Start, TypeScript, Vite and Tailwind CSS. See [file integrity](SHA256_INTEGRITY.md), [OCR architecture](OCR_ARCHITECTURE.md) and [blockchain architecture](BLOCKCHAIN_ARCHITECTURE.md) for implementation details.

### Finding original files in Supabase Storage

The actual uploaded bytes live in the private `evidence-vault` bucket, under `vigil/cases/<case-id>/`. New objects retain their original file extension (for example `.pdf`), with a unique identifier to prevent collisions. The document detail page and successful upload receipt display the exact object key and SHA-256. Existing objects keep their previous keys and remain accessible. All ordinary server launches require cloud storage; only the explicit `npm run dev:demo` and isolated tests operate locally.
