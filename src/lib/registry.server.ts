/* ─────────────────────────────────────────────────────────────
 *  Vigil.OS — Registry persistence layer
 *  Supports: Supabase PostgreSQL → S3 → local JSON file → memory
 * ───────────────────────────────────────────────────────────── */

import type { Registry } from "./dms-types";
import { buildSeedRegistry } from "./seed-registry";
import { readJson, s3Configured, writeJson } from "./s3.server";
import { isSupabaseConfigured } from "./supabase";
import {
  loadRegistryFromSupabase,
  saveRegistryToSupabase,
} from "./supabase-db.server";
import { isGoogleCloudStorageConfigured } from "./google-cloud-storage.server";

export const REGISTRY_KEY = "vigil/registry.json";

/** In-memory fallback store. */
let memory: Registry | null = null;
/** Guard against accidentally replicating legacy local evidence into a new cloud project. */
let remoteRegistryLoaded = false;

/** Attempt to load from the local file system (Node.js environments). */
async function loadFromFile(): Promise<Registry | null> {
  try {
    const fs = await import("node:fs/promises");
    const path = await import("node:path");
    const dir = path.resolve(process.cwd(), ".data");
    const file = path.join(dir, "registry.json");
    const raw = await fs.readFile(file, "utf-8").catch(() => null);
    if (!raw) return null;
    const data = JSON.parse(raw) as Registry;
    if (data && Array.isArray(data.cases)) return data;
    return null;
  } catch {
    return null;
  }
}

/** Persist to the local file system (Node.js environments). */
async function saveToFile(reg: Registry): Promise<boolean> {
  try {
    const fs = await import("node:fs/promises");
    const path = await import("node:path");
    const dir = path.resolve(process.cwd(), ".data");
    await fs.mkdir(dir, { recursive: true });
    const file = path.join(dir, "registry.json");
    await fs.writeFile(file, JSON.stringify(reg, null, 2), "utf-8");
    return true;
  } catch {
    return false;
  }
}

export async function loadRegistry(): Promise<Registry> {
  if (process.env["VIGIL_REQUIRE_CLOUD"] === "1" && !isSupabaseConfigured()) {
    throw new Error("VIGIL_REQUIRE_CLOUD=1, but the private Supabase server credentials are not configured.");
  }
  // Priority 1: In-memory cache (fastest and guarantees local consistency)
  if (memory) return memory;

  // Priority 2: Supabase PostgreSQL (Cloud Database)
  if (isSupabaseConfigured()) {
    try {
      const supabaseReg = await loadRegistryFromSupabase();
      if (supabaseReg && Array.isArray(supabaseReg.cases)) {
        memory = supabaseReg;
        remoteRegistryLoaded = true;
        // Mirror to local file for offline resilience
        void saveToFile(supabaseReg);
        return supabaseReg;
      }
    } catch (err) {
      console.warn(`[Vigil.OS] Supabase load notice: ${err}`);
    }
  }

  // Fail closed in cloud-only mode rather than silently claiming that a local
  // demo registry is persisted to Supabase when the remote snapshot is absent.
  if (process.env["VIGIL_REQUIRE_CLOUD"] === "1" &&
      process.env["VIGIL_SEED_CLOUD_FROM_LOCAL"] !== "1") {
    throw new Error("Supabase has no accessible active registry. Cloud-only mode requires an existing registry or explicit operator-approved synthetic demo initialization.");
  }

  // Priority 3: S3
  if (s3Configured()) {
    const remote = await readJson<Registry>(REGISTRY_KEY);
    if (remote && Array.isArray(remote.cases)) {
      memory = remote;
      return remote;
    }
    const seeded = await buildSeedRegistry();
    await writeJson(REGISTRY_KEY, seeded);
    memory = seeded;
    return seeded;
  }

  // Priority 4: Local file
  const local = await loadFromFile();
  if (local) {
    memory = local;
    // Do not copy an existing local registry to the cloud without explicit operator opt-in.
    if (isSupabaseConfigured() && process.env["VIGIL_SEED_CLOUD_FROM_LOCAL"] === "1") {
      remoteRegistryLoaded = await saveRegistryToSupabase(local);
    }
    if (process.env["VIGIL_REQUIRE_CLOUD"] === "1" && !remoteRegistryLoaded) {
      throw new Error("Cloud-only mode could not initialize the Supabase registry. Existing local records were not silently accepted.");
    }
    return local;
  }

  // Priority 5: Seed fresh registry
  const seeded = await buildSeedRegistry();
  memory = seeded;
  await saveToFile(seeded);

  // Demo seed data remains local unless explicitly opted into cloud import.
  if (isSupabaseConfigured() && process.env["VIGIL_SEED_CLOUD_FROM_LOCAL"] === "1") {
    remoteRegistryLoaded = await saveRegistryToSupabase(seeded);
  }
  if (process.env["VIGIL_REQUIRE_CLOUD"] === "1" && !remoteRegistryLoaded) {
    throw new Error("Cloud-only mode could not initialize the Supabase registry from synthetic demo data.");
  }

  return seeded;
}

export async function saveRegistry(reg: Registry): Promise<void> {
  reg.version += 1;
  memory = reg;

  // Keep a checked local mirror for single-instance development recovery.
  const localWritten = await saveToFile(reg);

  // Once a cloud registry has been loaded, NEVER report a successful write
  // while quietly falling back to local files. This prevents cloud evidence
  // objects from becoming detached from their confidential metadata.
  if (isSupabaseConfigured() && remoteRegistryLoaded) {
    const ok = await saveRegistryToSupabase(reg);
    if (!ok) {
      throw new Error("Supabase registry persistence failed; document metadata was not safely committed to the cloud.");
    }
    return;
  }
  if (process.env["VIGIL_REQUIRE_CLOUD"] === "1") {
    throw new Error("Cloud-only mode refuses a local-only registry write.");
  }
  if (s3Configured()) {
    const ok = await writeJson(REGISTRY_KEY, reg);
    if (!ok) throw new Error("Could not persist the registry to the linked S3 bucket.");
    return;
  }
  if (!localWritten) throw new Error("Local registry persistence failed.");
}

export function storageMode(): "supabase" | "google-cloud" | "s3" | "local" {
  if (isSupabaseConfigured() && remoteRegistryLoaded) {
    return "supabase";
  }
  if (isGoogleCloudStorageConfigured()) {
    return "google-cloud";
  }
  return s3Configured() ? "s3" : "local";
}
