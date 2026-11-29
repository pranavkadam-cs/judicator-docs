import { getCookie, setResponseHeader } from "@tanstack/react-start/server";
import { getCurrentUserFromSession } from "./auth.server";
import { loadRegistry } from "./registry.server";
import { caseMember, documentAccess } from "./access-policy";
import type { Actor } from "./dms-types";

export async function requestActor() {
  setResponseHeader("Cache-Control", "private, no-store");
  const actor = await getCurrentUserFromSession(getCookie("vigil_session"));
  if (!actor) throw new Error("Please sign in again.");
  return actor;
}

export async function authorize(
  actor: Actor,
  input: {
    caseId?: string | undefined;
    documentId?: string | undefined;
    shareId?: string | undefined;
  },
  mode: "view" | "download" | "edit",
) {
  const reg = await loadRegistry();
  async function deny(targetId: string, message: string): Promise<never> {
    const { recordAccessDenied } = await import("./dms.server");
    await recordAccessDenied(actor, targetId, message);
    throw new Error(message);
  }
  if (input.caseId && !reg.cases.some((c) => c.id === input.caseId && caseMember(actor, c)))
    return deny(input.caseId, "Case access denied.");
  const documentId = input.shareId
    ? reg.shares.find((s) => s.id === input.shareId)?.documentId
    : input.documentId;
  if (input.shareId || input.documentId) {
    const doc = reg.documents.find((d) => d.id === documentId);
    if (
      !doc ||
      (input.caseId && input.caseId !== doc.caseId) ||
      !documentAccess(reg, actor, doc, mode)
    )
      return deny(documentId ?? input.shareId ?? "", "Document access denied.");
  }
}
