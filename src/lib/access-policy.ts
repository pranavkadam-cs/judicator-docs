import {
  CLEARANCE,
  ROLE_PROFILE,
  type Actor,
  type CaseFile,
  type CaseDocument,
  type Registry,
} from "./dms-types";

export function caseMember(actor: Actor, file: CaseFile) {
  return (
    ROLE_PROFILE[actor.role].clearance >= CLEARANCE[file.classification] &&
    (actor.role === "ADMIN" ||
      file.leadId === actor.id ||
      file.assignedOfficerIds.includes(actor.id))
  );
}

export function documentAccess(
  reg: Registry,
  actor: Actor,
  doc: CaseDocument,
  mode: "view" | "download" | "edit" = "view",
) {
  if (ROLE_PROFILE[actor.role].clearance < CLEARANCE[doc.classification]) return false;
  const file = reg.cases.find((c) => c.id === doc.caseId);
  // A share or document creator must not bypass the parent case's classification.
  // Orphaned records fail closed until their case is restored.
  if (!file || ROLE_PROFILE[actor.role].clearance < CLEARANCE[file.classification]) return false;
  const member =
    actor.role === "ADMIN" || caseMember(actor, file);
  if (mode === "edit") return Boolean(member && ROLE_PROFILE[actor.role].canUpload);
  if (member || doc.sharedWith.includes(actor.role)) return true;
  return reg.shares.some(
    (s) =>
      s.documentId === doc.id &&
      s.sharedWithUserId === actor.id &&
      s.isActive &&
      (!s.expiresAt || Date.parse(s.expiresAt) > Date.now()) &&
      (s.permissions.includes("DOWNLOAD") || (mode === "view" && s.permissions.includes("VIEW"))),
  );
}
