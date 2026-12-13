# Vigil.OS / Judicator Docs — Supabase Project 2

Integration branch: `feature/supabase-project2-vigil-integration`  
Target: **pranavkadam-cs's Project**, ref `ilkmkypizmvuxsivzada`  
Endpoint: `https://ilkmkypizmvuxsivzada.supabase.co`

## Supabase setup already completed

- Seven `public.vigil_*` tables are created and have RLS enabled.
- `evidence-vault` is a **private** storage bucket (50 MB file limit).
- `anon` and `authenticated` have no direct permissions to read confidential registry tables; the server's secret role may access them.
- The empty cloud registry is **not** populated with real records or copied from an older local installation.
- These cloud resources were verified from the connected Supabase project, independently of the web application's runtime.

## Connect the Node application

From the repository checkout:

```bash
git fetch origin
git switch feature/supabase-project2-vigil-integration
cp .env.project2.example .env
npm install
npm test
npx tsx --test tests/document-intelligence.test.ts
npm run dev
```

On Windows PowerShell, use `Copy-Item .env.project2.example .env` instead of `cp` if needed. The development server listens on **http://localhost:8080/login**.

Before starting, populate `SUPABASE_SECRET_KEY` in your **local** `.env`. Obtain it from [Project 2 → Settings → API Keys](https://supabase.com/dashboard/project/ilkmkypizmvuxsivzada/settings/api-keys). The publishable key and URL are included in the template. Do **not** share or commit `.env` or copy the server secret into browser-visible `VITE_*` fields.

If the secret key is absent, the app deliberately runs with local storage rather than exposing legal documents through public Supabase credentials. If the cloud snapshot is empty and you want a synthetic demonstration registry, start with a **new empty local `.data` folder**, explicitly set `VIGIL_SEED_CLOUD_FROM_LOCAL=1` and log in with the demo account once; then set the flag back to `0`. Do not enable this on a machine containing real or historical legal documents.

## Container demonstration

With the same local `.env`:

```bash
docker compose up --build
```

Open [http://localhost:8080/login](http://localhost:8080/login). Compose binds port 8080 to **127.0.0.1 only**. Do not deploy this academic demonstration publicly without an independent security and infrastructure assessment.

## OCR and document intelligence

The document viewer now offers **Analyze document** after successful OCR. It produces source-referenced extractive summaries, keywords, dates, case/section references and labelled parties without contacting an external LLM. It does not establish authenticity or legal conclusions. Analysis requires a valid login cookie and document clearance.

## Ethereum Sepolia

`node scripts/verify-sepolia-contracts.mjs` checks **both previously documented contract addresses** read-only against public Sepolia RPC. These addresses conflict in historical project documentation. Do not use either until the script confirms a deployed, callable contract; independently review bytecode and the intended owner. Put the selected address in `VITE_CONTRACT_ADDRESS` and use the app's MetaMask wallet flow for actual transactions. Test ETH (not real ETH) and a connected Sepolia wallet are needed for notarizing. Never send a wallet private key to ChatGPT or commit one to GitHub.

## Important limitations

- GitHub branch integration is not a live web deployment. CI status is visible under the GitHub Actions tab.
- The in-memory session store requires a **single running Node server instance**; server restarts invalidate sessions.
- The prototype contains publicly documented demo credentials and may contain earlier committed synthetic `.data` files. Never upload confidential evidence until independent security testing, credential rotation, and data-retention review are complete.
- The existing `package-lock.json` has a transitive dependency mismatch. The integration workflow installs with `npm install` while the lockfile is reconciled and verified.
