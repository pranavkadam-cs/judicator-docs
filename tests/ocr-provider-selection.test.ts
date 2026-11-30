process.env["NODE_ENV"] = "test";
process.env["OCR_PROVIDER"] = "auto";
process.env["GEMINI_API_KEY"] = "test-key";

import assert from "node:assert/strict";
import { test } from "node:test";
import type { OCRProvider } from "../src/lib/ocr/ocr-types";

test("an explicit OCR provider is never bypassed when Gemini credentials exist", async () => {
  let geminiRequestCount = 0;
  const originalFetch = globalThis.fetch;

  globalThis.fetch = (async () => {
    geminiRequestCount++;
    return {
      ok: true,
      json: async () => ({
        candidates: [{ content: { parts: [{ text: "Gemini must not be used" }] } }],
      }),
    } as Response;
  }) as typeof fetch;

  try {
    const { processDocumentOCR } = await import("../src/lib/ocr/ocr-service");
    const localProvider: OCRProvider = {
      name: "Approved Local OCR",
      recognize: async () => ({ text: "Local OCR result", confidence: 100 }),
    };

    const result = await processDocumentOCR(
      {
        fileBuffer: Buffer.from("image bytes"),
        mimeType: "image/png",
        filename: "evidence.png",
      },
      localProvider,
    );

    assert.equal(result.text, "Local OCR result");
    assert.equal(result.engine, "Approved Local OCR");
    assert.equal(geminiRequestCount, 0, "An explicit provider must keep the document local");
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("an unreadable PDF is not reported as successfully extracted text", async () => {
  const { processDocumentOCR } = await import("../src/lib/ocr/ocr-service");
  const localProvider: OCRProvider = {
    name: "Local OCR",
    recognize: async () => ({ text: "" }),
  };
  const result = await processDocumentOCR(
    { fileBuffer: Buffer.from("not a valid PDF"), mimeType: "application/pdf", filename: "broken.pdf" },
    localProvider,
  );
  assert.equal(result.status, "FAILED");
  assert.equal(result.text, "");
  assert.match(result.error || "", /No text could be extracted/);
});

test("empty image OCR and empty plaintext are reported as failures", async () => {
  const { processDocumentOCR } = await import("../src/lib/ocr/ocr-service");
  const provider: OCRProvider = { name: "Empty OCR", recognize: async () => ({ text: "  " }) };
  const image = await processDocumentOCR({ fileBuffer: Buffer.from("image"), mimeType: "image/png", filename: "scan.png" }, provider);
  const text = await processDocumentOCR({ fileBuffer: Buffer.from("  "), mimeType: "text/plain", filename: "empty.txt" }, provider);
  assert.equal(image.status, "FAILED");
  assert.equal(text.status, "FAILED");
});
