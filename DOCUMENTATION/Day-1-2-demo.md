# Day 1–2 demonstration guide

This is a single-machine final-year project demonstration, not a production certification. Use sample documents only; do not use real confidential evidence.

## Setup

Use Node 24.11.1, install the locked dependencies with `npm ci`, then run `npm test` and `npm run build`. For a local development demonstration run `npm run dev` and open the displayed local address. The development seed includes demo accounts listed in the README. Keep the app on localhost and do not expose demo accounts to a network.

For the packaged Windows release, follow [Windows release instructions](Windows-release.md). Its first launch displays a generated administrator password; save it before closing the launcher.

The bundled English, Hindi, and Marathi models enable local Tesseract OCR without downloading language data. Select `OCR_PROVIDER=tesseract` for a local demo. Run `npm run test:ocr:indic` on Windows to check Hindi and Marathi recognition. Cloud OCR requires configured credentials and sends document contents to the chosen provider; use only authorized sample data.

The Hindi and Marathi models are from [Tesseract tessdata_fast](https://github.com/tesseract-ocr/tessdata_fast), distributed under Apache License 2.0.

## Demonstration sequence

1. Sign in, create a case, and upload a small sample document.
2. Show its SHA-256 value and download it with integrity verification.
3. Upload a clear English scan or a mixed PDF and show extracted text and page boundaries. OCR can make mistakes; compare the output with the original.
4. Show failure status using an unreadable or blank document, and demonstrate that the original remains available.
5. Show that an account without the required clearance cannot access a restricted document.

Run through these steps on the actual presentation machine before the presentation. Keep sample files and a backup presentation available. Automated tests cover integrity, sessions, access checks, mixed PDF rendering, failure reporting, and local English OCR; they do not establish OCR accuracy for all document types or validate cloud services.

Local registry and session storage are intended for one machine. Multi-server consistency, backup and recovery, production security review, and live provider integration remain future work. The Indic tests use clean synthetic samples and do not guarantee accuracy on real documents.
