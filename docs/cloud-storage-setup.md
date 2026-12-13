# Fix: PDFs upload locally but not to Supabase Project 2

## Root cause found (December 2026)

Project 2 has the seven expected tables and a private `evidence-vault` bucket,
but has **no** persistent row `vigil_registry_snapshot.id = 'active'`.
The app intentionally avoids copying previously stored local case data into
the cloud without explicit operator permission. Without an active remote
registry, `storageMode()` resolves to `local`, so a normal-looking PDF
upload saves only in `.data/storage`; it never invokes the Supabase
evidence-vault upload function. Changing an example file in GitHub **does
not** update the actual private `.env` used by the running computer.

The fix provides an explicit first-run demo registry initializer and a
fail-closed setting, plus upload UI warnings when a file was stored locally.

## Activate cloud-backed PDF uploads on YOUR local computer (Windows)

1. **Do not use a previously shared Supabase secret key.** Rotate it in
   Supabase Project 2's dashboard and retain the replacement privately.
   Do not paste it into chat, Github code, issue trackers, screenshots or
   `VITE_*` variables.
2. Pull the latest code with `git pull origin main`. From the folder with
   `package.json`, run `npm install` if necessary.
3. Create your PRIVATE `.env` if missing by copying `.env.project2.example`.
   Insert the **rotated Project 2 secret** as `SUPABASE_SECRET_KEY`; make
   sure all Supabase keys and the URL belong to the **same** Project 2.
   Keep these settings:

   ```dotenv
   SUPABASE_URL=https://ilkmkypizmvuxsivzada.supabase.co
   SUPABASE_PUBLISHABLE_KEY=<PROJECT2_PUBLIC_PUBLISHABLE_KEY>
   SUPABASE_SECRET_KEY=<YOUR_NEW_ROTATED_SERVER_ONLY_KEY>
   SUPABASE_STORAGE_BUCKET=evidence-vault
   VIGIL_SEED_CLOUD_FROM_LOCAL=0
   VIGIL_REQUIRE_CLOUD=1
   OCR_PROVIDER=tesseract
   ```

4. **One-time demo-only initialization** on an empty Project 2 registry:

   ```powershell
   npm run cloud:init:demo
   ```

   This checks the right project and private bucket and initializes
   synthetic demo users/cases **without copying any previous local documents,
   audit events or evidence to Supabase**. It never replaces an existing
   active cloud registry. Default demo passwords must NOT be used in production.

5. Stop the existing server and restart it:
   ```powershell
   npm run doctor:env
   npm run dev
   ```

6. Log in, navigate to a case and upload a **new, nonsensitive test PDF**.
   The intake UI should say **Supabase upload confirmed**, and the document
   card should say **Supabase private vault**.
7. Verify in your own Supabase dashboard:
   - **Storage → evidence-vault → vigil/cases/** for the PDF object.
   - **Table Editor → vigil_documents** for its metadata row.
   - **Table Editor → vigil_registry_snapshot → active** for the canonical
     registry snapshot.

**The private evidence-vault is not a public bucket.** A successful upload
does not produce a public URL, and a blank `cloud_uri` column does not mean
a missing file. Check the object key and `storage = 'supabase'` instead.

### Existing PDFs from before this fix

Previously uploaded documents and their bytes may still exist **only on
your original PC** under `.data`. This initialization does **not** move
them to the cloud. Do not delete `.data`. If those are synthetic demo
files, re-upload them individually from the local UI after cloud mode is
active. Migrating real legal evidence requires separate explicit
authorization, access controls and audit review.

### If upload fails

- Run `npm run doctor:env` and fix any errors. This command does not print
  your secret. The **active Supabase registry** check must say PASS.
- If `VIGIL_REQUIRE_CLOUD=1` is set, a failed cloud write should raise an
  error instead of reporting a local-only success.
- If the UI still warns **Local-only**, check that you edited the private
  `.env` in the exact folder from which you ran `npm run dev`; restart it.
- Do not set `VIGIL_SEED_CLOUD_FROM_LOCAL=1` merely to bypass this message:
  doing so could copy preexisting local case data without approval.
- Never upload real witness statements or other sensitive case information
  while using public demo accounts and test credentials.

## For buyers / production

Each buyer must have their own Supabase project, server-side keys and secure
user accounts. The demo initializer intentionally supports only **Project 2**
and must not be used as a general production/multi-tenant provisioning tool.
