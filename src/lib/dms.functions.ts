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
    const { requestActor } = await import("./access.server");
    const actor = await requestActor();
    const { getSnapshot } = await import("./dms.server");
    return getSnapshot(actor);
  });

export const logDocumentView = createServerFn({ method: "POST" })
  .inputValidator((input) => z.object({ documentId: z.string().min(1) }).parse(input))
  .handler(async ({ data }) => {
    const { requestActor } = await import("./access.server");
    const { recordDocumentView } = await import("./dms.server");
    await recordDocumentView(await requestActor(), data.documentId);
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
    const { requestActor } = await import("./access.server");
    const actor = await requestActor();
    data.actor = actor;
    if (actor.role === "VIEWER") throw new Error("Filing permission required.");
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
    const { requestActor, authorize } = await import("./access.server");
    const actor = await requestActor();
    data.actor = actor;
    if (actor.role === "VIEWER") throw new Error("Filing permission required.");
    await authorize(actor, data, "edit");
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
        fileBase64: z.string().min(1).max(69905068),
        mimeType: z.string().optional(),
        originalFileName: z.string().optional(),
        ocrLanguage: z.string().optional(),
      })
      .parse(input),
  )
  .handler(async ({ data }) => {
    const { requestActor, authorize } = await import("./access.server");
    const actor = await requestActor();
    data.actor = actor;
    if (actor.role === "VIEWER") throw new Error("Filing permission required.");
    await authorize(actor, data, "edit");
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
    const { requestActor, authorize } = await import("./access.server");
    const actor = await requestActor();
    data.actor = actor;
    await authorize(actor, data, "edit");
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
    const { requestActor, authorize } = await import("./access.server");
    const actor = await requestActor();
    data.actor = actor;
    await authorize(actor, data, "download");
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
    const { requestActor, authorize } = await import("./access.server");
    const actor = await requestActor();
    data.actor = actor;
    await authorize(actor, data, "view");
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
    const { requestActor, authorize } = await import("./access.server");
    const actor = await requestActor();
    data.actor = actor;
    if (actor.role !== "ADMIN") throw new Error("Administrator access required.");
    if (process.env["NODE_ENV"] === "production") throw new Error("Simulation is disabled.");
    await authorize(actor, data, "edit");
    const { simulateTamperDocument } = await import("./dms.server");
    return simulateTamperDocument(data);
  });

export const restoreDocumentFn = createServerFn({ method: "POST" })
  .inputValidator((input) =>
    z
      .object({
        actor: actorSchema,
        documentId: z.string().min(1),
        recoveryBase64: z.string().min(1).max(69905068).optional(),
        version: z.string().optional(),
      })
      .parse(input),
  )
  .handler(async ({ data }) => {
    const { requestActor, authorize } = await import("./access.server");
    const actor = await requestActor();
    data.actor = actor;
    if (actor.role !== "ADMIN") throw new Error("Administrator access required.");
    await authorize(actor, data, "edit");
    const { restoreDocumentFile } = await import("./dms.server");
    return restoreDocumentFile(data);
  });

export const applySignature = createServerFn({ method: "POST" })
  .inputValidator((input) =>
    z.object({ actor: actorSchema, documentId: z.string().min(1) }).parse(input),
  )
  .handler(async ({ data }) => {
    const { requestActor, authorize } = await import("./access.server");
    const actor = await requestActor();
    data.actor = actor;
    await authorize(actor, data, "edit");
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
    const { requestActor, authorize } = await import("./access.server");
    const actor = await requestActor();
    data.actor = actor;
    await authorize(actor, data, "view");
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
    const { requestActor, authorize } = await import("./access.server");
    const actor = await requestActor();
    data.actor = actor;
    await authorize(actor, data, "edit");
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
    const { requestActor, authorize } = await import("./access.server");
    const actor = await requestActor();
    data.actor = actor;
    await authorize(actor, data, "edit");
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
    const { requestActor, authorize } = await import("./access.server");
    const actor = await requestActor();
    data.actor = actor;
    await authorize(actor, data, "edit");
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
    const { requestActor, authorize } = await import("./access.server");
    const actor = await requestActor();
    data.actor = actor;
    await authorize(actor, data, "edit");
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
    const { requestActor } = await import("./access.server");
    const actor = await requestActor();
    const { markNotificationRead } = await import("./dms.server");
    return markNotificationRead({ ...data, userId: actor.id });
  });

export const markAllNotificationsReadFn = createServerFn({ method: "POST" })
  .inputValidator((input) => z.object({ userId: z.string() }).parse(input))
  .handler(async ({ data }) => {
    const { requestActor } = await import("./access.server");
    const actor = await requestActor();
    const { markAllNotificationsRead } = await import("./dms.server");
    return markAllNotificationsRead(actor.id);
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
    const { requestActor } = await import("./access.server");
    const actor = await requestActor();
    data.actor = actor;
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
    const { requestActor } = await import("./access.server");
    const actor = await requestActor();
    data.actor = actor;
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
    const { requestActor, authorize } = await import("./access.server");
    const actor = await requestActor();
    data.actor = actor;
    await authorize(actor, data, "edit");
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
    const { requestActor, authorize } = await import("./access.server");
    const actor = await requestActor();
    data.actor = actor;
    await authorize(actor, data, "view");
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
    const { requestActor, authorize } = await import("./access.server");
    const actor = await requestActor();
    data.actor = actor;
    await authorize(actor, data, "view");
    const { getDocumentOCRStatus } = await import("./dms.server");
    return getDocumentOCRStatus(data);
  });

// ── Blockchain Ledger Functions ──────────────────────────────

export const getBlockchainLedgerFn = createServerFn({ method: "GET" })
  .inputValidator((input) =>
    z.object({ documentId: z.string().optional() }).parse(input ?? {}),
  )
  .handler(async ({ data }) => {
    const { requestActor } = await import("./access.server");
    const actor = await requestActor();
    const { getBlockchainLedger, getTransactionsForDocument, verifyFullChain } =
      await import("./blockchain.server");
    const ledger = data.documentId
      ? { ...(await getBlockchainLedger()), transactions: await getTransactionsForDocument(data.documentId) }
      : { ...(await getBlockchainLedger()) };
    const { loadRegistry } = await import("./registry.server");
    const { documentAccess } = await import("./access-policy");
    const reg = await loadRegistry();
    const visible = new Set(reg.documents.filter(d => documentAccess(reg, actor, d)).map(d => d.id));
    ledger.transactions = ledger.transactions.filter(tx => visible.has(tx.documentId));
    const chainStatus = await verifyFullChain();
    return { ledger, chainStatus };
  });

export const verifyBlockchainEntryFn = createServerFn({ method: "POST" })
  .inputValidator((input) =>
    z.object({ txId: z.string().min(1) }).parse(input),
  )
  .handler(async ({ data }) => {
    const { requestActor } = await import("./access.server");
    const actor = await requestActor();
    const { verifyLedgerEntry } = await import("./blockchain.server");
    const result = await verifyLedgerEntry(data.txId);
    if (!result) throw new Error("Transaction not found in the ledger.");
    const { authorize } = await import("./access.server");
    await authorize(actor, { documentId: result.transaction.documentId }, "view");
    return result;
  });

// ── Supabase Diagnostic Function ──────────────────────────────

export const fetchSupabaseStatus = createServerFn({ method: "GET" })
  .handler(async () => {
    const { requestActor } = await import("./access.server");
    const actor = await requestActor();
    if (actor.role !== "ADMIN") throw new Error("Administrator access required.");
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
    const { requestActor } = await import("./access.server");
    const actor = await requestActor();
    if (actor.role !== "ADMIN") throw new Error("Administrator access required.");
    const { readFile, writeFile } = await import("node:fs/promises");
    const { existsSync } = await import("node:fs");
    const { join } = await import("node:path");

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
    const { requestActor } = await import("./access.server");
    const actor = await requestActor();
    data.actor = actor;
    if (actor.role !== "ADMIN") throw new Error("Administrator access required.");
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
    const { requestActor } = await import("./access.server");
    const actor = await requestActor();
    data.actor = actor;
    const { searchDocuments } = await import("./dms.server");
    const { query, limit } = data;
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
    const { requestActor } = await import("./access.server");
    const actor = await requestActor();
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
    const { requestActor, authorize } = await import("./access.server");
    const actor = await requestActor();
    if (actor.role !== "ADMIN") throw new Error("Administrator access required.");
    await authorize(actor, data, "edit");
    const { notarizeDocumentOnChainServer } = await import("./ethereum/ethereum.server");
    return notarizeDocumentOnChainServer(data);
  });

export const getSepoliaStatusFn = createServerFn({ method: "GET" })
  .handler(async () => {
    const { requestActor } = await import("./access.server");
    const actor = await requestActor();
    const { getSepoliaChainStatusServer } = await import("./ethereum/ethereum.server");
    return getSepoliaChainStatusServer();
  });
