/* ─────────────────────────────────────────────────────────────
 *  Vigil.OS — Supabase Database (PostgreSQL) Persistence Layer
 *  Provides atomic snapshot persistence and relational table sync
 *  for cases, documents, assets, and forensic audit trails.
 * ───────────────────────────────────────────────────────────── */

import type { Registry } from "./dms-types";
import {
  getSupabaseAdminClient,
  isSupabaseConfigured,
} from "./supabase";

export function isSupabaseDbConfigured(): boolean {
  return isSupabaseConfigured();
}

/**
 * Loads the complete case registry state from Supabase PostgreSQL.
 */
export async function loadRegistryFromSupabase(): Promise<Registry | null> {
  if (!isSupabaseConfigured()) return null;

  const client = getSupabaseAdminClient();
  if (!client) throw new Error("Supabase requires a server-side service key.");

  const { data, error } = await client.from("vigil_registry_snapshot")
    .select("data, version").eq("id", "active").maybeSingle();
  if (error) throw new Error("Could not read the central registry.", { cause: error });
  if (!data) return null;
  if (!Array.isArray(data.data?.cases)) throw new Error("Invalid central registry.");
  const reg = data.data as Registry;
  reg.version = data.version;
  return reg;
}

/**
 * Asynchronously syncs individual relational tables in Supabase for SQL reporting.
 */
async function syncRelationalTables(client: any, reg: Registry): Promise<void> {
  try {
    // 0. Sync Users
    if (reg.users && reg.users.length > 0) {
      const userRows = reg.users.map((u) => ({
        id: u.id,
        name: u.name,
        email: u.email,
        badge: u.badge,
        role: u.role,
        password_hash: u.passwordHash,
        is_active: u.isActive,
        created_at: u.createdAt,
        last_login_at: u.lastLoginAt || null,
      }));
      try {
        await client.from("vigil_users").upsert(userRows, { onConflict: "id" });
      } catch {
        // Continue
      }
    }

    // 1. Sync Cases
    if (reg.cases && reg.cases.length > 0) {
      const caseRows = reg.cases.map((c) => ({
        id: c.id,
        case_number: c.caseNumber,
        title: c.title,
        summary: c.summary || "",
        status: c.status,
        priority: c.priority,
        classification: c.classification,
        jurisdiction: c.jurisdiction,
        lead: c.lead,
        lead_id: c.leadId,
        assigned_officer_ids: c.assignedOfficerIds || [],
        statute: c.statute || "",
        tags: c.tags || [],
        opened_at: c.openedAt,
        closed_at: c.closedAt,
      }));
      try {
        await client.from("vigil_cases").upsert(caseRows, { onConflict: "id" });
      } catch {
        // Continue
      }
    }

    // 2. Sync Documents
    if (reg.documents && reg.documents.length > 0) {
      const docRows = reg.documents.map((d) => ({
        id: d.id,
        case_id: d.caseId,
        ref_id: d.refId,
        name: d.name,
        category: d.category,
        classification: d.classification,
        status: d.status,
        current_version: d.currentVersion,
        versions: d.versions || [],
        tags: d.tags || [],
        shared_with: d.sharedWith || [],
        storage: d.storage || "supabase",
        cloud_uri: d.cloud_uri || null,
        ocr_status: d.ocr_status || null,
        ocr_text: d.ocr_text || null,
        ocr_engine: d.ocr_engine || null,
        created_by_id: d.createdById,
        created_at: d.createdAt,
        updated_at: d.updatedAt,
      }));
      try {
        await client.from("vigil_documents").upsert(docRows, { onConflict: "id" });
      } catch {
        // Continue
      }
    }

  } catch (err) {
    // Non-blocking sync error
    console.warn(`[Vigil.OS] Relational table sync notice: ${err}`);
  }
}

/**
 * Persists the complete case registry atomically to Supabase PostgreSQL.
 */
export async function saveRegistryToSupabase(reg: Registry): Promise<boolean> {
  if (!isSupabaseConfigured()) return false;

  const client = getSupabaseAdminClient();
  if (!client) return false;

  try {
    const payload = {
      id: "active",
      version: reg.version,
      data: reg,
      updated_at: new Date().toISOString(),
    };

    const { error } = await client
      .from("vigil_registry_snapshot")
      .upsert(payload, { onConflict: "id" });

    if (error) {
      console.error(`[Vigil.OS] Supabase save error: ${error.message}`);
      return false;
    }

    // Asynchronously update relational tables without blocking response
    void syncRelationalTables(client, reg);

    return true;
  } catch (err: any) {
    console.error(`[Vigil.OS] Supabase DB write exception: ${err?.message || err}`);
    return false;
  }
}
