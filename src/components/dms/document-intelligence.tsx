import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useActor } from "@/components/dms/actor";
import { analyzeDocumentFn } from "@/lib/document-intelligence.functions";
import type { Evidence } from "@/lib/document-intelligence";

export function DocumentIntelligence({ documentId }: { documentId: string }) {
  const { sessionId } = useActor();
  const analyze = useServerFn(analyzeDocumentFn);
  const [result, setResult] = useState<Awaited<ReturnType<typeof analyze>> | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function run() {
    if (!sessionId) return;
    setBusy(true); setError(""); setResult(null);
    try { setResult(await analyze({ data: { sessionId, documentId } })); }
    catch (e) { setError(e instanceof Error ? e.message : "Analysis failed."); }
    finally { setBusy(false); }
  }
  function excerpts(title: string, values: Evidence[]) {
    return <section><h4 className="font-semibold">{title}</h4>{values.length ? <ul className="list-disc pl-5 space-y-1">{values.map(v => <li key={v.start}>{v.text} <span className="text-muted-foreground">[OCR chars {v.start}–{v.end}]</span></li>)}</ul> : <p className="text-muted-foreground">None detected.</p>}</section>;
  }
  return <section className="space-y-3 rounded-sm border border-border bg-background p-4 text-xs" aria-label="Document intelligence">
    <div className="flex flex-wrap items-center justify-between gap-2"><h3 className="font-bold text-sm">Document intelligence</h3><button type="button" className="rounded-sm bg-primary px-3 py-2 text-primary-foreground disabled:opacity-50" disabled={!sessionId || busy} onClick={() => void run()}>{busy ? "Analyzing…" : "Analyze document"}</button></div>
    <p className="text-muted-foreground">Local extractive NLP selects source passages and detects dates, legal references and labelled parties. No external AI request is made. Verify results against the original; this is not legal advice.</p>
    {error && <p role="alert" className="text-destructive">{error}</p>}
    {result && <div data-testid="document-analysis-result" className="space-y-3" aria-live="polite">
      {result.truncated && <p role="status">Only the first {result.analyzedCharacters.toLocaleString()} OCR characters were analyzed.</p>}
      {excerpts("Extractive summary", result.summary)}
      <section><h4 className="font-semibold">Keywords</h4><p>{result.keywords.join(" · ") || "None detected."}</p></section>
      {excerpts("Detected dates (not validated)", result.dates)}
      {excerpts("Legal and case references", result.references)}
      {excerpts("Labelled parties (not verified identities)", result.parties)}
      <p className="break-all text-muted-foreground">Source version SHA-256: {result.sha256 || "Unavailable"} · OCR processed: {result.processedAt}</p>
    </div>}
  </section>;
}
