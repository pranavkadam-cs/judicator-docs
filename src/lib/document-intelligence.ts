/** Local extractive NLP; original source spans remain verifiable. */
export type Evidence = { text: string; start: number; end: number };
export type DocumentAnalysis = {
  method: "extractive-nlp";
  summary: Evidence[];
  keywords: string[];
  dates: Evidence[];
  references: Evidence[];
  parties: Evidence[];
  sourceCharacters: number;
  analyzedCharacters: number;
  truncated: boolean;
};
const LIMIT = 200_000;
const STOP = new Set(`the a an and or of to in on for by is was were are be been with from at as that this it its has have had will shall may not but into upon under which their they them he she his her there here then than about before after also page document record very being can could would should without between तथा और में के की का को से पर है हैं था थी एक यह वह भी नहीं या ने लिए किया करने गया आहे आणि च्या मध्ये ला हे या ते त्या नाही एक करण्यात आले व किंवा वर पासून`.split(/\s+/u));
const terms = (s: string) => (s.toLowerCase().match(/\p{L}[\p{L}\p{M}\p{N}]{1,}/gu) ?? []).filter(w => !STOP.has(w));
function evidence(source: string, start: number, end: number): Evidence {
  const raw = source.slice(start, end);
  const trimmed = raw.trim();
  const offset = raw.indexOf(trimmed);
  return { text: trimmed, start: start + offset, end: start + offset + trimmed.length };
}
function matches(source: string, regex: RegExp): Evidence[] {
  const found: Evidence[] = [];
  const seen = new Set<string>();
  for (const match of source.matchAll(regex)) {
    const value = evidence(source, match.index!, match.index! + match[0].length);
    const key = value.text.toLowerCase();
    if (!seen.has(key)) { seen.add(key); found.push(value); }
    if (found.length >= 20) break;
  }
  return found;
}
export function analyzeDocument(input: string, maxSentences = 4): DocumentAnalysis {
  if (!input.trim() || /^\s*\[Empty or Non-Extractable Scanned Document Content\]\s*$/i.test(input)) {
    throw new Error("No readable OCR text. Run OCR on a readable document first.");
  }
  const source = input.slice(0, LIMIT);
  const candidates = [...source.matchAll(/[^.!?।॥\n]+(?:[.!?।॥]+|(?=\n|$))/gu)]
    .map(m => evidence(source, m.index!, m.index! + m[0].length))
    .filter(e => !/^---\s*Page\s+\d+\s*---$/i.test(e.text) && terms(e.text).length > 0);
  const frequency = new Map<string, number>();
  for (const c of candidates) for (const w of new Set(terms(c.text))) frequency.set(w, (frequency.get(w) ?? 0) + 1);
  const keywords = [...frequency].sort((a,b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, 10).map(([w]) => w);
  const ranked = candidates.map((item, index) => {
    const words = terms(item.text);
    const relevance = [...new Set(words)].reduce((total,w) => total + Math.log1p(frequency.get(w) ?? 0), 0) / Math.sqrt(Math.max(1, words.length));
    const legal = /\b(?:court|order|fir|evidence|hearing|section|judgment|witness|accused|petitioner|respondent|investigation)\b|न्यायालय|पुरावा|साक्षी|आरोपी|आदेश|अदालत|धारा|साक्ष्य/iu.test(item.text) ? 1.5 : 0;
    return { item, index, score: relevance + legal + (index === 0 ? 0.5 : 0) };
  }).sort((a,b) => b.score - a.score || a.index - b.index);
  const selected: typeof ranked = [];
  const seen = new Set<string>();
  const count = Number.isFinite(maxSentences) ? Math.max(1, Math.min(8, Math.floor(maxSentences))) : 4;
  for (const candidate of ranked) {
    const key = candidate.item.text.toLowerCase().replace(/\s+/g, " ");
    if (seen.has(key)) continue;
    seen.add(key);
    selected.push(candidate);
    if (selected.length >= count) break;
  }
  return {
    method: "extractive-nlp",
    summary: selected.sort((a,b) => a.index - b.index).map(c => c.item),
    keywords,
    dates: matches(source, /\b(?:\d{4}-\d{1,2}-\d{1,2}|\d{1,2}[/.\-]\d{1,2}[/.\-]\d{2,4}|\d{1,2}\s+(?:January|February|March|April|May|June|July|August|September|October|November|December)\s+\d{4})\b|[०-९]{1,2}[/.\-][०-९]{1,2}[/.\-][०-९]{2,4}/giu),
    references: matches(source, /\b(?:FIR|Case|Docket|Crime)\s*(?:No\.?|Number|#|:)\s*[A-Z0-9][A-Z0-9/\-]*|\b(?:Section|Sec\.?|Article)\s+\d+[A-Z]?(?:\([a-z0-9]+\))?|(?:कलम|धारा|अनुच्छेद)\s*[0-9०-९]+/giu),
    parties: matches(source, /(?:^|\n)\s*(?:Petitioner|Respondent|Complainant|Accused|Witness|Applicant|Plaintiff|Defendant|याचिकाकर्ता|प्रतिवादी|आरोपी|तक्रारदार|साक्षीदार|शिकायतकर्ता)\s*:\s*[^\n]{1,160}/gimu),
    sourceCharacters: input.length, analyzedCharacters: source.length, truncated: input.length > source.length,
  };
}
