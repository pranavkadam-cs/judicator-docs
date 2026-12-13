/* ─────────────────────────────────────────────────────────────
 *  Vigil.OS — DMS server functions (TanStack Start)
 * ───────────────────────────────────────────────────────────── */

import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import {
  CLASSIFICATIONS,
  DOC_CATEGORIES,
  ROLES,
  CASE_STATUSES,
  CASE_PRIORITIES,
  DOC_STATUSES,
} from "./dms-types";

/** Authentication is derived from a same-site HttpOnly cookie, never from browser claims. */
async function requireServerActor() {
  const { getCookie } = await import("@tanstack/react-start/server");
  const { getCurrentUserFromSession } = await import("./auth.server");
  const actor = await getCurrentUserFromSession(getCookie("vigil_session"));
  if (!actor) throw new Error("Sign in to continue.");
  return actor;
}

/** Limit ledger events to records visible at the caller's real clearance. */
async function allowedDocumentIds(role: (typeof ROLES)[number]) {
  const { loadRegistry } = await import("./registry.server");
  const { canRead } = await import("./dms-types");
  const registry = await loadRegistry();
  const accessibleCases = new Set(
    registry.cases.filter(c => canRead(role, c.classification)).map(c => c.id),
  );
  return new Set(registry.documents
    .filter(d => accessibleCases.has(d.caseId) && canRead(role, d.classification))
    .map(d => d.id));
}

const actorSchema = z.object({
  id: z.string(),
  name: z.string().min(1),
  badge: z.string().min(1),
  role: z.enum(ROLES),
});

const classificationSchema = z.enum(CLASSIFICATIONS);
const caseStatusSchema = z.enum(CASE_STATUSES);
const casePrioritySchema = z.enum(CASE_PRIORITIES);
const docStatusSchema = z.enum(DOC_STATUSES);

const assetStatusSchema = z.enum([
  "IN_SERVICE",
  "ISSUED",
  "MAINTENANCE",
  "RETURNED",
  "RETIRED",
  "IMPOUNDED",
]);
const assetCategorySchema = z.enum([
  "WEAPON",
  "VEHICLE",
  "DEVICE",
  "RADIO",
  "FORENSIC KIT",
]);

export const fetchSnapshot = createServerFn({ method: "GET" })
  .inputValidator((input) => z.object({ actorId: z.string().optional() }).parse(input))
  .handler(async ({ data }) => {
    let authenticated;
    try {
      authenticated = await requireServerActor();
    } catch (error) {
      console.error("[Vigil.OS] fetchSnapshot auth check failed:", error instanceof Error ? error.message : "unknown");
      throw error;
    }
    const claimed = (data as { actor?: { id?: string } }).actor;
    if (claimed) {
      if (claimed.id !== authenticated.id) throw new Error("Actor identity mismatch.");
      Object.assign(claimed, authenticated);
    }
    const { getSnapshot } = await import("./dms.server");
    const { canRead } = await import("./dms-types");
    let snapshot;
    try {
      snapshot = await getSnapshot(authenticated.id);
    } catch (error) {
      console.error("[Vigil.OS] fetchSnapshot registry retrieval failed:", error instanceof Error ? error.message : "unknown");
      throw error;
    }
    const cases = snapshot.cases.filter(c => canRead(authenticated.role, c.classification));
    const caseIds = new Set(cases.map(c => c.id));
    const documents = snapshot.documents.filter(d =>
      canRead(authenticated.role, d.classification) && caseIds.has(d.caseId));
    const documentIds = new Set(documents.map(d => d.id));
    if (process.env["VIGIL_DEBUG_AUTH"] === "1") {
      console.info("[Vigil.OS] snapshot result counts:", {
        casesTotal: snapshot.cases.length,
        casesVisible: cases.length,
        docsTotal: snapshot.documents.length,
        docsVisible: documents.length,
      });
    }
    return {
      ...snapshot,
      cases,
      documents,
      shares: snapshot.shares.filter(s => documentIds.has(s.documentId)),
      audit: snapshot.audit.filter(e =>
        e.actorId === authenticated.id ||
        (e.targetId != null && (caseIds.has(e.targetId) || documentIds.has(e.targetId)))),
      assets: authenticated.role === "VIEWER" ? [] : snapshot.assets,
    };
  });

export const openCase = createServerFn({ method: "POST" })
  .inputValidator((input) =>
    z
      .object({
        actor: actorSchema,
        title: z.string().min(3),
        caseNumber: z.string().min(3),
        summary: z.string().default(""),
        jurisdiction: z.string().min(1),
        statute: z.string().default(""),
        classification: classificationSchema,
        priority: casePrioritySchema,
        assignedOfficerIds: z.array(z.string()).default([]),
      })
      .parse(input),
  )
  .handler(async ({ data }) => {
    const authenticated = await requireServerActor();
    const claimed = (data as { actor?: { id?: string } }).actor;
    if (claimed) {
      if (claimed.id !== authenticated.id) throw new Error("Actor identity mismatch.");
      Object.assign(claimed, authenticated);
    }
    const { createCase } = await import("./dms.server");
    return createCase(data);
  });

export const updateCaseFn = createServerFn({ method: "POST" })
  .inputValidator((input) =>
    z
      .object({
        actor: actorSchema,
        caseId: z.string().min(1),
        status: caseStatusSchema.optional(),
        priority: casePrioritySchema.optional(),
        assignedOfficerIds: z.array(z.string()).optional(),
        summary: z.string().optional(),
      })
      .parse(input),
  )
  .handler(async ({ data }) => {
    const authenticated = await requireServerActor();
    const claimed = (data as { actor?: { id?: string } }).actor;
    if (claimed) {
      if (claimed.id !== authenticated.id) throw new Error("Actor identity mismatch.");
      Object.assign(claimed, authenticated);
    }
    const { updateCase } = await import("./dms.server");
    return updateCase(data);
  });

export const fileDocument = createServerFn({ method: "POST" })
  .inputValidator((input) =>
    z
      .object({
        actor: actorSchema,
        caseId: z.string().min(1),
        name: z.string().min(1),
        category: z.enum(DOC_CATEGORIES),
        classification: classificationSchema,
        hash: z.string().default(""),
        size: z.number().nonnegative().default(0),
        note: z.string().default(""),
        tags: z.array(z.string()).default([]),
        documentId: z.string().optional(),
        fileBase64: z.string().optional(),
        mimeType: z.string().optional(),
        originalFileName: z.string().optional(),
        ocrLanguage: z.string().optional(),
      })
      .parse(input),
  )
  .handler(async ({ data }) => {
    const authenticated = await requireServerActor();
    const claimed = (data as { actor?: { id?: string } }).actor;
    if (claimed) {
      if (claimed.id !== authenticated.id) throw new Error("Actor identity mismatch.");
      Object.assign(claimed, authenticated);
    }
    const { registerDocument } = await import("./dms.server");
    return registerDocument(data);
  });

export const advanceWorkflowFn = createServerFn({ method: "POST" })
  .inputValidator((input) =>
    z
      .object({
        actor: actorSchema,
        documentId: z.string().min(1),
        newStatus: docStatusSchema,
        comment: z.string().default(""),
      })
      .parse(input),
  )
  .handler(async ({ data }) => {
    const authenticated = await requireServerActor();
    const claimed = (data as { actor?: { id?: string } }).actor;
    if (claimed) {
      if (claimed.id !== authenticated.id) throw new Error("Actor identity mismatch.");
      Object.assign(claimed, authenticated);
    }
    const { advanceWorkflow } = await import("./dms.server");
    return advanceWorkflow(data);
  });

export const requestDownload = createServerFn({ method: "POST" })
  .inputValidator((input) =>
    z
      .object({
        actor: actorSchema,
        documentId: z.string().min(1),
        version: z.string().optional(),
      })
      .parse(input),
  )
  .handler(async ({ data }) => {
    const authenticated = await requireServerActor();
    const claimed = (data as { actor?: { id?: string } }).actor;
    if (claimed) {
      if (claimed.id !== authenticated.id) throw new Error("Actor identity mismatch.");
      Object.assign(claimed, authenticated);
    }
    const { downloadDocumentWithIntegrity } = await import("./dms.server");
    return downloadDocumentWithIntegrity(data);
  });

export const checkIntegrity = createServerFn({ method: "POST" })
  .inputValidator((input) =>
    z
      .object({
        actor: actorSchema,
        documentId: z.string().min(1),
        computedHash: z.string().optional(),
        version: z.string().optional(),
      })
      .parse(input),
  )
  .handler(async ({ data }) => {
    const authenticated = await requireServerActor();
    const claimed = (data as { actor?: { id?: string } }).actor;
    if (claimed) {
      if (claimed.id !== authenticated.id) throw new Error("Actor identity mismatch.");
      Object.assign(claimed, authenticated);
    }
    const { verifyStoredDocumentIntegrity } = await import("./dms.server");
    return verifyStoredDocumentIntegrity({
      actor: data.actor,
      documentId: data.documentId,
      version: data.version,
    });
  });

export const simulateTamperFn = createServerFn({ method: "POST" })
  .inputValidator((input) =>
    z
      .object({
        actor: actorSchema,
        documentId: z.string().min(1),
        version: z.string().optional(),
      })
      .parse(input),
  )
  .handler(async ({ data }) => {
    const authenticated = await requireServerActor();
    const claimed = (data as { actor?: { id?: string } }).actor;
    if (claimed) {
      if (claimed.id !== authenticated.id) throw new Error("Actor identity mismatch.");
      Object.assign(claimed, authenticated);
    }
    const { simulateTamperDocument } = await import("./dms.server");
    return simulateTamperDocument(data);
  });

export const restoreDocumentFn = createServerFn({ method: "POST" })
  .inputValidator((input) =>
    z
      .object({
        actor: actorSchema,
        documentId: z.string().min(1),
        version: z.string().optional(),
      })
      .parse(input),
  )
  .handler(async ({ data }) => {
    const authenticated = await requireServerActor();
    const claimed = (data as { actor?: { id?: string } }).actor;
    if (claimed) {
      if (claimed.id !== authenticated.id) throw new Error("Actor identity mismatch.");
      Object.assign(claimed, authenticated);
    }
    const { restoreDocumentFile } = await import("./dms.server");
    return restoreDocumentFile(data);
  });

export const applySignature = createServerFn({ method: "POST" })
  .inputValidator((input) =>
    z.object({ actor: actorSchema, documentId: z.string().min(1) }).parse(input),
  )
  .handler(async ({ data }) => {
    const authenticated = await requireServerActor();
    const claimed = (data as { actor?: { id?: string } }).actor;
    if (claimed) {
      if (claimed.id !== authenticated.id) throw new Error("Actor identity mismatch.");
      Object.assign(claimed, authenticated);
    }
    const { signDocument } = await import("./dms.server");
    return signDocument(data);
  });

export const verifySignatureFn = createServerFn({ method: "POST" })
  .inputValidator((input) =>
    z
      .object({
        actor: actorSchema,
        documentId: z.string().min(1),
        version: z.string().optional(),
      })
      .parse(input),
  )
  .handler(async ({ data }) => {
    const authenticated = await requireServerActor();
    const claimed = (data as { actor?: { id?: string } }).actor;
    if (claimed) {
      if (claimed.id !== authenticated.id) throw new Error("Actor identity mismatch.");
      Object.assign(claimed, authenticated);
    }
    const { verifyDocumentSignature } = await import("./dms.server");
    return verifyDocumentSignature(data);
  });

export const reclassifyDocument = createServerFn({ method: "POST" })
  .inputValidator((input) =>
    z
      .object({
        actor: actorSchema,
        documentId: z.string().min(1),
        classification: classificationSchema,
      })
      .parse(input),
  )
  .handler(async ({ data }) => {
    const authenticated = await requireServerActor();
    const claimed = (data as { actor?: { id?: string } }).actor;
    if (claimed) {
      if (claimed.id !== authenticated.id) throw new Error("Actor identity mismatch.");
      Object.assign(claimed, authenticated);
    }
    const { setClassification } = await import("./dms.server");
    return setClassification(data);
  });

export const shareDocumentFn = createServerFn({ method: "POST" })
  .inputValidator((input) =>
    z
      .object({
        actor: actorSchema,
        documentId: z.string().min(1),
        sharedWithUserId: z.string().min(1),
        permissions: z.array(z.enum(["VIEW", "DOWNLOAD"])).default(["VIEW"]),
        expiresAt: z.string().nullable().default(null),
      })
      .parse(input),
  )
  .handler(async ({ data }) => {
    const authenticated = await requireServerActor();
    const claimed = (data as { actor?: { id?: string } }).actor;
    if (claimed) {
      if (claimed.id !== authenticated.id) throw new Error("Actor identity mismatch.");
      Object.assign(claimed, authenticated);
    }
    const { shareDocument } = await import("./dms.server");
    return shareDocument(data);
  });

export const revokeShareFn = createServerFn({ method: "POST" })
  .inputValidator((input) =>
    z
      .object({
        actor: actorSchema,
        shareId: z.string().min(1),
      })
      .parse(input),
  )
  .handler(async ({ data }) => {
    const authenticated = await requireServerActor();
    const claimed = (data as { actor?: { id?: string } }).actor;
    if (claimed) {
      if (claimed.id !== authenticated.id) throw new Error("Actor identity mismatch.");
      Object.assign(claimed, authenticated);
    }
    const { revokeShare } = await import("./dms.server");
    return revokeShare(data);
  });

export const toggleShare = createServerFn({ method: "POST" })
  .inputValidator((input) =>
    z
      .object({
        actor: actorSchema,
        documentId: z.string().min(1),
        role: z.enum(ROLES),
      })
      .parse(input),
  )
  .handler(async ({ data }) => {
    const authenticated = await requireServerActor();
    const claimed = (data as { actor?: { id?: string } }).actor;
    if (claimed) {
      if (claimed.id !== authenticated.id) throw new Error("Actor identity mismatch.");
      Object.assign(claimed, authenticated);
    }
    const { shareDocumentWithRole } = await import("./dms.server");
    return shareDocumentWithRole(data);
  });

export const markNotificationReadFn = createServerFn({ method: "POST" })
  .inputValidator((input) =>
    z
      .object({
        userId: z.string(),
        notificationId: z.string(),
      })
      .parse(input),
  )
  .handler(async ({ data }) => {
    const authenticated = await requireServerActor();
    const claimed = (data as { actor?: { id?: string } }).actor;
    if (claimed) {
      if (claimed.id !== authenticated.id) throw new Error("Actor identity mismatch.");
      Object.assign(claimed, authenticated);
    }
    const { markNotificationRead } = await import("./dms.server");
    if (data.userId !== authenticated.id) throw new Error("Access denied.");
    return markNotificationRead(data);
  });

export const markAllNotificationsReadFn = createServerFn({ method: "POST" })
  .inputValidator((input) => z.object({ userId: z.string() }).parse(input))
  .handler(async ({ data }) => {
    const authenticated = await requireServerActor();
    const claimed = (data as { actor?: { id?: string } }).actor;
    if (claimed) {
      if (claimed.id !== authenticated.id) throw new Error("Actor identity mismatch.");
      Object.assign(claimed, authenticated);
    }
    const { markAllNotificationsRead } = await import("./dms.server");
    if (data.userId !== authenticated.id) throw new Error("Access denied.");
    return markAllNotificationsRead(data.userId);
  });

export const inductAsset = createServerFn({ method: "POST" })
  .inputValidator((input) =>
    z
      .object({
        actor: actorSchema,
        name: z.string().min(2),
        tag: z.string().min(2),
        serial: z.string().min(2),
        category: assetCategorySchema,
        station: z.string().min(2),
      })
      .parse(input),
  )
  .handler(async ({ data }) => {
    const authenticated = await requireServerActor();
    const claimed = (data as { actor?: { id?: string } }).actor;
    if (claimed) {
      if (claimed.id !== authenticated.id) throw new Error("Actor identity mismatch.");
      Object.assign(claimed, authenticated);
    }
    const { createAsset } = await import("./dms.server");
    return createAsset(data);
  });

export const moveAssetStage = createServerFn({ method: "POST" })
  .inputValidator((input) =>
    z
      .object({
        actor: actorSchema,
        assetId: z.string().min(1),
        status: assetStatusSchema,
        assignedTo: z.string().optional(),
        note: z.string().default(""),
      })
      .parse(input),
  )
  .handler(async ({ data }) => {
    const authenticated = await requireServerActor();
    const claimed = (data as { actor?: { id?: string } }).actor;
    if (claimed) {
      if (claimed.id !== authenticated.id) throw new Error("Actor identity mismatch.");
      Object.assign(claimed, authenticated);
    }
    const { advanceAsset } = await import("./dms.server");
    return advanceAsset(data);
  });

export const triggerOCR = createServerFn({ method: "POST" })
  .inputValidator((input) =>
    z
      .object({
        actor: actorSchema,
        documentId: z.string().min(1),
        version: z.string().optional(),
        language: z.string().optional(),
      })
      .parse(input),
  )
  .handler(async ({ data }) => {
    const authenticated = await requireServerActor();
    const claimed = (data as { actor?: { id?: string } }).actor;
    if (claimed) {
      if (claimed.id !== authenticated.id) throw new Error("Actor identity mismatch.");
      Object.assign(claimed, authenticated);
    }
    const { processDocumentOCRFn } = await import("./dms.server");
    return processDocumentOCRFn(data);
  });

export const getExtractedText = createServerFn({ method: "POST" })
  .inputValidator((input) =>
    z
      .object({
        actor: actorSchema,
        documentId: z.string().min(1),
      })
      .parse(input),
  )
  .handler(async ({ data }) => {
    const authenticated = await requireServerActor();
    const claimed = (data as { actor?: { id?: string } }).actor;
    if (claimed) {
      if (claimed.id !== authenticated.id) throw new Error("Actor identity mismatch.");
      Object.assign(claimed, authenticated);
    }
    const { getDocumentExtractedText } = await import("./dms.server");
    return getDocumentExtractedText(data);
  });

export const getOCRStatus = createServerFn({ method: "POST" })
  .inputValidator((input) =>
    z
      .object({
        actor: actorSchema,
        documentId: z.string().min(1),
      })
      .parse(input),
  )
  .handler(async ({ data }) => {
    const authenticated = await requireServerActor();
    const claimed = (data as { actor?: { id?: string } }).actor;
    if (claimed) {
      if (claimed.id !== authenticated.id) throw new Error("Actor identity mismatch.");
      Object.assign(claimed, authenticated);
    }
    const { getDocumentOCRStatus } = await import("./dms.server");
    return getDocumentOCRStatus(data);
  });

// ── Blockchain Ledger Functions ──────────────────────────────

export const getBlockchainLedgerFn = createServerFn({ method: "GET" })
  .inputValidator((input) =>
    z.object({ documentId: z.string().optional() }).parse(input ?? {}),
  )
  .handler(async ({ data }) => {
    const authenticated = await requireServerActor();
    const claimed = (data as { actor?: { id?: string } }).actor;
    if (claimed) {
      if (claimed.id !== authenticated.id) throw new Error("Actor identity mismatch.");
      Object.assign(claimed, authenticated);
    }
    const { getBlockchainLedger, verifyFullChain } = await import("./blockchain.server");
    const allowed = await allowedDocumentIds(authenticated.role);
    const full = await getBlockchainLedger();
    const ledger = {
      ...full,
      transactions: full.transactions.filter(event =>
        allowed.has(event.documentId) &&
        (!data.documentId || event.documentId === data.documentId)),
    };
    const chainStatus = await verifyFullChain();
    return { ledger, chainStatus };
  });

export const verifyBlockchainEntryFn = createServerFn({ method: "POST" })
  .inputValidator((input) =>
    z.object({ txId: z.string().min(1) }).parse(input),
  )
  .handler(async ({ data }) => {
    const authenticated = await requireServerActor();
    const claimed = (data as { actor?: { id?: string } }).actor;
    if (claimed) {
      if (claimed.id !== authenticated.id) throw new Error("Actor identity mismatch.");
      Object.assign(claimed, authenticated);
    }
    const { verifyLedgerEntry } = await import("./blockchain.server");
    const result = await verifyLedgerEntry(data.txId);
    const allowed = await allowedDocumentIds(authenticated.role);
    if (!result || !allowed.has(result.transaction.documentId)) throw new Error("Transaction unavailable.");
    return result;
  });

// ── Supabase Diagnostic Function ──────────────────────────────

export const fetchSupabaseStatus = createServerFn({ method: "GET" })
  .handler(async () => {
    await requireServerActor();
    const { checkSupabaseConnection, isSupabaseConfigured, getSupabaseConfig } = await import("./supabase");
    const configured = isSupabaseConfigured();
    const config = getSupabaseConfig();
    const health = await checkSupabaseConnection();
    return {
      configured,
      url: config?.url ? `${config.url.slice(0, 18)}...` : null,
      bucket: config?.bucket || "evidence-vault",
      health,
    };
  });

export const updateContractAddressFn = createServerFn({ method: "POST" })
  .inputValidator((input) =>
    z.object({ address: z.string().regex(/^0x[a-fA-F0-9]{40}$/, "Invalid Ethereum contract address") }).parse(input),
  )
  .handler(async ({ data }) => {
    const authenticated = await requireServerActor();
    const claimed = (data as { actor?: { id?: string } }).actor;
    if (claimed) {
      if (claimed.id !== authenticated.id) throw new Error("Actor identity mismatch.");
      Object.assign(claimed, authenticated);
    }
    const { readFile, writeFile } = await import("node:fs/promises");
    const { existsSync } = await import("node:fs");
    const { join } = await import("node:path");

    if (authenticated.role !== "ADMIN") throw new Error("Administrator role required.");
    const envPath = join(process.cwd(), ".env");
    if (existsSync(envPath)) {
      let content = await readFile(envPath, "utf8");
      if (/^VITE_CONTRACT_ADDRESS=.*$/m.test(content)) {
        content = content.replace(/^VITE_CONTRACT_ADDRESS=.*$/m, `VITE_CONTRACT_ADDRESS=${data.address}`);
      } else {
        content += `\nVITE_CONTRACT_ADDRESS=${data.address}\n`;
      }
      await writeFile(envPath, content, "utf8");
    }
    return { success: true, address: data.address };
  });

// ── Bulk Integrity Verification ────────────────────────────────

export const bulkVerifyIntegrityFn = createServerFn({ method: "POST" })
  .inputValidator((input) =>
    z
      .object({
        actor: actorSchema,
      })
      .parse(input),
  )
  .handler(async ({ data }) => {
    const authenticated = await requireServerActor();
    const claimed = (data as { actor?: { id?: string } }).actor;
    if (claimed) {
      if (claimed.id !== authenticated.id) throw new Error("Actor identity mismatch.");
      Object.assign(claimed, authenticated);
    }
    const { bulkVerifyIntegrity } = await import("./dms.server");
    return bulkVerifyIntegrity(data);
  });

// ── Full-Text Document Search ─────────────────────────────────

export const searchDocumentsFn = createServerFn({ method: "POST" })
  .inputValidator((input) =>
    z
      .object({
        actor: actorSchema,
        query: z.string().min(1),
        limit: z.number().optional(),
      })
      .parse(input),
  )
  .handler(async ({ data }) => {
    const authenticated = await requireServerActor();
    const claimed = (data as { actor?: { id?: string } }).actor;
    if (claimed) {
      if (claimed.id !== authenticated.id) throw new Error("Actor identity mismatch.");
      Object.assign(claimed, authenticated);
    }
    const { searchDocuments } = await import("./dms.server");
    const { actor, query, limit } = data;
    return searchDocuments({ actor, query, ...(limit !== undefined ? { limit } : {}) });
  });

// ── Live Ethereum Sepolia Blockchain Verification & Notarization ────

export const verifyOnSepoliaFn = createServerFn({ method: "POST" })
  .inputValidator((input) =>
    z
      .object({
        sha256Hash: z.string().min(10),
      })
      .parse(input)
  )
  .handler(async ({ data }) => {
    const authenticated = await requireServerActor();
    const claimed = (data as { actor?: { id?: string } }).actor;
    if (claimed) {
      if (claimed.id !== authenticated.id) throw new Error("Actor identity mismatch.");
      Object.assign(claimed, authenticated);
    }
    const { verifyDocumentOnChainServer } = await import("./ethereum/ethereum.server");
    return verifyDocumentOnChainServer(data.sha256Hash);
  });

export const notarizeOnSepoliaFn = createServerFn({ method: "POST" })
  .inputValidator((input) =>
    z
      .object({
        sha256Hash: z.string().min(10),
        documentId: z.string().min(1),
        documentName: z.string().min(1),
      })
      .parse(input)
  )
  .handler(async ({ data }) => {
    const authenticated = await requireServerActor();
    const claimed = (data as { actor?: { id?: string } }).actor;
    if (claimed) {
      if (claimed.id !== authenticated.id) throw new Error("Actor identity mismatch.");
      Object.assign(claimed, authenticated);
    }
    if (process.env["VIGIL_ENABLE_SEPOLIA_RELAY"] !== "1") {
      throw new Error("Server-relayed notarization is disabled for development. Connect MetaMask and approve transactions in your wallet.");
    }
    const { notarizeDocumentOnChainServer } = await import("./ethereum/ethereum.server");
    if (authenticated.role !== "ADMIN" && authenticated.role !== "INVESTIGATOR") {
      throw new Error("Notarization requires authorized investigator or administrator.");
    }
    const { loadRegistry } = await import("./registry.server");
    const { canRead } = await import("./dms-types");
    const registry = await loadRegistry();
    const doc = registry.documents.find(d => d.id === data.documentId);
    const dossier = registry.cases.find(c => c.id === doc?.caseId);
    if (!doc || !dossier ||
        !canRead(authenticated.role, doc.classification) ||
        !canRead(authenticated.role, dossier.classification)) throw new Error("Document not available.");
    if (doc.status === "TAMPER_ALERT") throw new Error("Cannot notarize tampered evidence.");
    const currentVersion = doc.versions.find(v => v.version === doc.currentVersion);
    const expectedHash = currentVersion?.hash;
    const claimedHash = data.sha256Hash.replace(/^0x/, "");
    if (!expectedHash || expectedHash.toLowerCase() !== claimedHash.toLowerCase()) {
      throw new Error("Document SHA-256 does not match the verified stored record.");
    }
    return notarizeDocumentOnChainServer({
      sha256Hash: claimedHash,
      documentId: doc.id,
      documentName: doc.name,
    });
  });

export const getSepoliaStatusFn = createServerFn({ method: "GET" })
  .handler(async () => {
    await requireServerActor();
    const { getSepoliaChainStatusServer } = await import("./ethereum/ethereum.server");
    return getSepoliaChainStatusServer();
  });
