import { test } from "node:test";
import assert from "node:assert/strict";
import { createCanvas } from "@napi-rs/canvas";
import { processDocumentOCR } from "../src/lib/ocr/ocr-service";
import type { OCRProvider } from "../src/lib/ocr/ocr-types";
import { copyFileSync } from "node:fs";
import { TesseractProvider } from "../src/lib/ocr/tesseract-provider";

// A real two-page PDF: selectable text followed by a raster image.
function mixedPdf(): Buffer {
  const canvas = createCanvas(600, 160);
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "white"; ctx.fillRect(0, 0, 600, 160);
  ctx.fillStyle = "black"; ctx.font = "36px Arial"; ctx.fillText("SCANNED EVIDENCE 123", 20, 90);
  const jpeg = canvas.toBuffer("image/jpeg");
  const stream = (bytes: Buffer) => Buffer.concat([Buffer.from(`<< /Length ${bytes.length} >>\nstream\n`), bytes, Buffer.from("\nendstream")]);
  const objects = [
    Buffer.from("<< /Type /Catalog /Pages 2 0 R >>"),
    Buffer.from("<< /Type /Pages /Kids [3 0 R 6 0 R] /Count 2 >>"),
    Buffer.from("<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>"),
    Buffer.from("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>"),
    stream(Buffer.from("BT /F1 18 Tf 40 700 Td (Digital evidence page) Tj ET")),
    Buffer.from("<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /XObject << /Im1 7 0 R >> >> /Contents 8 0 R >>"),
    Buffer.concat([Buffer.from(`<< /Type /XObject /Subtype /Image /Width 600 /Height 160 /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpeg.length} >>\nstream\n`), jpeg, Buffer.from("\nendstream")]),
    stream(Buffer.from("q 600 0 0 160 6 500 cm /Im1 Do Q")),
  ];
  const parts = [Buffer.from("%PDF-1.4\n")];
  const offsets = [0];
  for (const [index, object] of objects.entries()) {
    offsets.push(parts.reduce((n, part) => n + part.length, 0));
    parts.push(Buffer.from(`${index + 1} 0 obj\n`), object, Buffer.from("\nendobj\n"));
  }
  const xref = parts.reduce((n, part) => n + part.length, 0);
  parts.push(Buffer.from(`xref\n0 ${offsets.length}\n0000000000 65535 f \n${offsets.slice(1).map(n => `${String(n).padStart(10, "0")} 00000 n \n`).join("")}trailer\n<< /Size ${offsets.length} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`));
  return Buffer.concat(parts);
}

test("mixed PDF preserves page order and renders the scanned page for OCR", async () => {
  let calls = 0;
  const provider: OCRProvider = { name: "Test OCR", recognize: async (image, language) => {
    calls++; assert.equal(language, "hin");
    assert.deepEqual([...image.subarray(0, 8)], [137, 80, 78, 71, 13, 10, 26, 10]);
    return { text: "Scanned evidence" };
  } };
  const result = await processDocumentOCR({ fileBuffer: mixedPdf(), mimeType: "application/pdf", filename: "mixed.pdf", language: "hin" }, provider);
  assert.equal(result.status, "COMPLETED");
  assert.equal(result.pageCount, 2);
  assert.match(result.text, /Page 1[\s\S]*Digital evidence page[\s\S]*Page 2[\s\S]*Scanned evidence/);
  assert.equal(calls, 1);
});

test("a failed scanned page is not reported as a complete document", async () => {
  const provider: OCRProvider = { name: "Failed OCR", recognize: async () => { throw new Error("failed"); } };
  const result = await processDocumentOCR({ fileBuffer: mixedPdf(), mimeType: "application/pdf", filename: "mixed.pdf" }, provider);
  assert.equal(result.status, "FAILED");
  assert.match(result.error ?? "", /2/);
  assert.match(result.text, /Digital evidence page/);
});

test("local English OCR reads an actual image using the bundled model", async () => {
  copyFileSync(new URL("../eng.traineddata", import.meta.url), "eng.traineddata");
  const canvas = createCanvas(900, 180);
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "white"; ctx.fillRect(0, 0, 900, 180);
  ctx.fillStyle = "black"; ctx.font = "60px Arial"; ctx.fillText("EVIDENCE DOCUMENT 12345", 20, 110);
  const result = await processDocumentOCR({ fileBuffer: canvas.toBuffer("image/png"), mimeType: "image/png", filename: "scan.png" }, new TesseractProvider());
  assert.equal(result.status, "COMPLETED");
  assert.match(result.text, /EVIDENCE DOCUMENT 12345/i);
  const pdf = await processDocumentOCR({ fileBuffer: mixedPdf(), mimeType: "application/pdf", filename: "mixed.pdf" }, new TesseractProvider());
  assert.equal(pdf.status, "COMPLETED");
  assert.match(pdf.text, /Digital evidence page[\s\S]*SCANNED EVIDENCE 123/i);
});
