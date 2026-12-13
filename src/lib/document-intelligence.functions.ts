import { createServerFn } from "@tanstack/react-start";
import { getCookie } from "@tanstack/react-start/server";
import { z } from "zod";

/** Analyze text only after confirming the active cookie session and document clearance. */
export const analyzeDocumentFn = createServerFn({ method: "POST" })
  .inputValidator((input) => z.object({
    sessionId: z.string().min(1),
    documentId: z.string().min(1),
  }).parse(input))
  .handler(async ({ data }) => {
    if (getCookie("vigil_session") !== data.sessionId) {
      throw new Error("Invalid session. Sign in again.");
    }
    const { getCurrentUserFromSession } = await import("./auth.server");
    const { getDocumentExtractedText } = await import("./dms.server");
    const { loadRegistry } = await import("./registry.server");
    const { canRead } = await import("./dms-types");
    const { analyzeDocument } = await import("./document-intelligence");
    const actor = await getCurrentUserFromSession(data.sessionId);
    if (!actor) throw new Error("Session expired. Sign in again.");
    const registry = await loadRegistry();
    const doc = registry.documents.find(d => d.id === data.documentId);
    const dossier = registry.cases.find(c => c.id === doc?.caseId);
    if (!doc || !dossier ||
        !canRead(actor.role, doc.classification) ||
        !canRead(actor.role, dossier.classification)) {
      throw new Error("Document unavailable or access denied.");
    }
    const version = doc.versions.find(v => v.version === doc.currentVersion);
    if (doc.status === "TAMPER_ALERT" || version?.integrity_status === "TAMPER_ALERT") {
      throw new Error("Analysis blocked for tampered documents.");
    }
    const source = await getDocumentExtractedText({ actor, documentId: doc.id });
    if (source.ocrStatus !== "COMPLETED") {
      throw new Error("Complete OCR before analyzing this document.");
    }
    return {
      ...analyzeDocument(source.ocrText),
      sha256: source.sha256,
      processedAt: source.ocrProcessedAt,
    };
  });
