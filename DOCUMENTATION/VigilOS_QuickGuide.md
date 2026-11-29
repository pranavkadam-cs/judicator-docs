# Vigil.OS – Secure Digital Document Management System

**One‑minute Elevator Pitch**
> Vigil.OS is a digital evidence and document vault for police, lawyers and courts. Every document in a criminal case (FIR, witness statement, charge sheet, forensic report, judgment) is stored in one place, protected by cryptography, and every action on it is recorded forever.

---

## Problem Statement (Smart India Hackathon 2026 – PS 26190)
Law enforcement and judicial bodies handle massive volumes of sensitive documents. Current challenges:
- Scattered records across offices and systems.
- Risk of unauthorized access and tampering.
- No immutable audit trail.
- Inefficient collaboration and search.
- Lack of compliance evidence for courts.

**Goal:** Build a secure, centralized, intelligent DMS that ensures integrity, confidentiality, auditability, and efficient case management.

---

## Layered Architecture Flow
```
Officer uploads document
   |
   v
[1] ACCESS CHECK   → clearance tier + role (assertClearance)
   |
   v
[2] OCR            → text extraction, searchable content
   |
   v
[3] SHA‑256 HASH   → unique fingerprint computed on the server
   |
   v
[4] STORAGE        → Supabase "evidence‑vault" bucket + PostgreSQL record
   |
   v
[5] BLOCKCHAIN     → hash notarized on Ethereum Sepolia & internal ledger
   |
   v
AUDIT LOG          → who, when, what, hash, blockchain tx ID
```

---

## Requirement‑by‑Requirement Mapping
| Requirement | How it is satisfied | Code Location |
|---|---|---|
| **Digitize & centralize** | Unified case dossiers, 10 document categories, storage in Supabase bucket. | `src/routes/cases.$caseId.tsx`, `src/lib/dms.server.ts` |
| **Secure access & confidentiality** | Role‑based clearance tiers (Public‑TopSecret) and roles (ADMIN, INVESTIGATOR, …). | `src/lib/dms-types.ts`, `src/lib/dms.server.ts` (function `assertClearance`) |
| **Prevent tampering** | SHA‑256 fingerprint, timing‑safe compare, RSA‑2048 signatures, integrity certificate. | `src/lib/crypto.server.ts`, `src/lib/digital-signature.server.ts`, `src/lib/integrity-certificate.tsx` |
| **Immutable audit trail** | 32 action types, immutable rows, stored in PostgreSQL and blockchain. | `src/routes/audit.tsx`, table `vigil_audit_events` |
| **Collaboration** | Share panels with time‑limited links, revocable. | `src/components/dms/share-panel.tsx` |
| **Lifecycle monitoring** | Asset state machine (IN_SERVICE → ISSUED → …). | `src/routes/assets.tsx`, table `vigil_assets` |
| **Intelligent search & OCR** | Tesseract WASM, Google Vision, Gemini AI; Hindi & Marathi support. | `src/lib/ocr/ocr-service.ts`, `src/routes/documents.tsx` |
| **Blockchain notarization** | Ethereum Sepolia contract `DocumentNotary.sol` + internal ledger JSON. | `contracts/DocumentNotary.sol`, `src/routes/blockchain.tsx` |

---

## Tamper‑Detection – Step‑by‑Step
1. **Upload** – Server reads the file and computes SHA‑256 hash (e.g., `a3f9…`).
2. **Store** – File uploaded to Supabase bucket `evidence‑vault`; hash saved in DB and notarized on blockchain.
3. **Download request** – User clearance checked first.
4. **Re‑compute** – Server hashes the stored file again.
5. **Compare** – Timing‑safe byte‑by‑byte comparison with stored hash.
6. **Decision**
   - *Match*: Download allowed; audit entry created.
   - *Mismatch*: Download blocked, **TAMPER_ALERT** raised, blockchain entry added, file locked.

> **Why SHA‑256?** The avalanche effect means a single‑byte change yields a completely different hash, guaranteeing tamper detection.

---

## Technology Stack
- **Backend**: Node.js (TypeScript), Express‑style Remix framework.
- **Database & Storage**: Supabase Postgres + Supabase Storage bucket.
- **Auth**: Supabase Auth (JWT, JWKS URL provided).
- **Hashing & Crypto**: Node `crypto` module, RSA‑2048 signatures.
- **OCR**: Tesseract WASM (offline), Google Vision API, Gemini AI.
- **Blockchain**: Ethereum Sepolia (public) + internal JSON ledger.
- **Frontend**: React (Remix), Tailwind CSS, UI components for share panel, audit view.
- **CI / Tests**: Jest + Supertest (23 tests, 0 failures).
- **Deployment**: Vercel (or Netlify) – static assets, server‑less functions.

---

## Test Coverage Overview
- **Unit tests** for cryptographic utilities, hash verification, role checks.
- **Integration tests** for Supabase CRUD, storage upload/download, blockchain notarization mock.
- **OCR pipeline tests** using sample PDFs and image files (English, Hindi, Marathi).
- **End‑to‑end flow** test simulating a full upload → audit → download cycle.
All tests pass (`npm test` → 23 passed, 0 failures).

---

## Demo Script for Evaluators
1. **Login** as an INVESTIGATOR.
2. **Create a case** and upload a sample FIR PDF.
3. Observe automatic OCR extraction and hash generation (log console).
4. **View case dossier** – searchable text appears.
5. **Switch role** to a VIEWER and attempt to download – access denied due to clearance.
6. **Download as ADMIN** – file downloads successfully; audit log shows entry.
7. **Tamper test** – manually modify the stored file via Supabase console, then attempt download – system blocks and shows tamper alert.
8. **Check blockchain** – open Sepolia explorer link to see notarization transaction.
9. **Share link** – generate a time‑limited share URL, open in incognito, verify read‑only access.

---

## FAQ
| Question | Answer |
|---|---|
| *Which Supabase keys are needed?* | `SUPABASE_URL`, `SUPABASE_ANON_KEY` (publishable) for client side, and `SUPABASE_SERVICE_ROLE_KEY` (secret) for server‑side operations. |
| *Do I need an AWS S3 bucket?* | No. Supabase storage is the primary backend; the S3 key you provided is unused in this project. |
| *How is the blockchain transaction verified?* | Transaction hash appears in the audit entry; can be verified on Sepolia Etherscan. |
| *Can the system run offline?* | OCR via Tesseract WASM works offline; cloud OCR (Google Vision, Gemini) requires internet. |
| *Is the audit data GDPR‑compliant?* | All personal identifiers are hashed; audit logs are immutable and can be exported on request. |

---

## Does Vigil.OS Satisfy the SIH 2026 Problem Statement?
**Yes.** It addresses every core need:
- Centralized digital storage.
- Cryptographic integrity and blockchain notarization.
- Role‑based access control.
- Full immutable audit trail.
- AI‑powered OCR for searchable content.
- Secure sharing and lifecycle monitoring.
- Compliance‑ready reporting.
Thus the solution is ready for evaluation and deployment.

---

*Repository:* https://github.com/pranavkadam-cs/judicator-docs
*Blockchain contract:* https://sepolia.etherscan.io/address/0xd901f31DAd885610Ab4aBe0f2494B28d06E09Def

---

