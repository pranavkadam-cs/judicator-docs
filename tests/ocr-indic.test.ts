import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { createCanvas, GlobalFonts } from "@napi-rs/canvas";
import { TesseractProvider } from "../src/lib/ocr/tesseract-provider";

for (const [language, sample, expected] of [
  ["hin", "यह एक हिंदी दस्तावेज है", /हिंदी/],
  ["mar", "हा एक मराठी दस्तऐवज आहे", /मराठी/],
] as const) {
  test(`real ${language} OCR recognizes Devanagari text`, { skip: !existsSync(`${language}.traineddata`) || !existsSync("C:/Windows/Fonts/Nirmala.ttc") }, async () => {
    GlobalFonts.registerFromPath("C:/Windows/Fonts/Nirmala.ttc", "IndicTest");
    const canvas = createCanvas(1400, 220);
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "white"; ctx.fillRect(0, 0, 1400, 220);
    ctx.fillStyle = "black"; ctx.font = "64px IndicTest"; ctx.fillText(sample, 30, 140);
    const result = await new TesseractProvider().recognize(canvas.toBuffer("image/png"), language);
    assert.match(result.text, expected);
  });
}
