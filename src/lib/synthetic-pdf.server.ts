/**
 * Create a small valid, explicitly synthetic PDF for the fresh demo registry
 * and test fixtures. Never use this to replace a missing uploaded original.
 */
export function createSyntheticPdf(lines: string[]): Buffer {
  const escape = (value: string) => value.normalize("NFKD")
    .replace(/[^\x20-\x7e]/g, "-")
    .replace(/([\\()])/g, "\\$1");
  const text = lines.flatMap(line => line.match(/.{1,86}/g) ?? [""]);
  const stream = [
    "BT /F1 12 Tf 48 748 Td 16 TL",
    ...text.map((line, i) => `${i ? "T* " : ""}(${escape(line)}) Tj`),
    "ET",
    "",
  ].join("\n");
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 5 0 R >> >> /Contents 4 0 R >>",
    `<< /Length ${Buffer.byteLength(stream)} >>\nstream\n${stream}endstream`,
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
  ];
  let pdf = "%PDF-1.4\n";
  const offsets = [0];
  for (let i = 0; i < objects.length; i++) {
    offsets.push(Buffer.byteLength(pdf));
    pdf += `${i + 1} 0 obj\n${objects[i]}\nendobj\n`;
  }
  const xref = Buffer.byteLength(pdf);
  pdf += `xref\n0 ${offsets.length}\n0000000000 65535 f \n`;
  pdf += offsets.slice(1).map(offset => `${String(offset).padStart(10, "0")} 00000 n \n`).join("");
  pdf += `trailer\n<< /Size ${offsets.length} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return Buffer.from(pdf);
}
