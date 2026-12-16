/* ─────────────────────────────────────────────────────────────
 *  Vigil.OS — Registry persistence layer
 *  Supports: Supabase PostgreSQL → S3 → local JSON file → memory
 * ───────────────────────────────────────────────────────────── */

import type { Registry } from "./dms-types";
import { buildSeedRegistry } from "./seed-registry";
import { readJson, s3Configured, writeJson } from "./s3.server";
import { getSupabaseConfig, isSupabaseConfigured } from "./supabase";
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

/** Every normal server launch requires Supabase, even when Vite or the
 * production server is started directly instead of using our launcher.
 * Only an explicitly selected offline demo or an isolated test may use disk.
 */
export function requiresCloudRegistry(env: NodeJS.ProcessEnv = process.env): boolean {
  return env.NODE_ENV !== "test" && env.VIGIL_DEMO_MODE !== "1";
}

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
async function saveToFile(reg: Registry, cloudMirror = false): Promise<boolean> {
  try {
    const fs = await import("node:fs/promises");
    const path = await import("node:path");
    const dir = path.resolve(process.cwd(), ".data");
    await fs.mkdir(dir, { recursive: true });
    const file = path.join(dir, cloudMirror ? "registry.cloud-mirror.json" : "registry.json");
    await fs.writeFile(file, JSON.stringify(reg, null, 2), "utf-8");
    return true;
  } catch {
    return false;
  }
}

export async function loadRegistry(): Promise<Registry> {
  const required = requiresCloudRegistry();
  if (required && !isSupabaseConfigured()) {
    throw new Error("Supabase Storage is required. Configure the Project 2 server key in your private .env and run START-VIGIL.cmd or npm run dev. No local uploads are accepted.");
  }
  if (required && getSupabaseConfig()?.url.trim().replace(/\/$/, "") !== "https://ilkmkypizmvuxsivzada.supabase.co") {
    throw new Error("Cloud storage must use the configured Project 2 Supabase URL. Check your .env.");
  }
  if (required && getSupabaseConfig()?.bucket !== "evidence-vault") {
    throw new Error("Cloud-required mode must use the private evidence-vault bucket.");
  }
  // Never return a previously loaded local registry in cloud-required mode.
  if (memory && (!required || remoteRegistryLoaded)) return memory;

  // Priority 2: Supabase PostgreSQL (Cloud Database)
  if (isSupabaseConfigured()) {
    try {
      const supabaseReg = await loadRegistryFromSupabase();
      if (supabaseReg && Array.isArray(supabaseReg.cases)) {
        memory = supabaseReg;
        remoteRegistryLoaded = true;
        // Mirror to local file for offline resilience
        void saveToFile(supabaseReg, true);
        return supabaseReg;
      }
    } catch (err) {
      console.warn(`[Vigil.OS] Supabase load notice: ${err}`);
    }
  }

  // Fail closed in cloud-only mode rather than silently claiming that a local
  // demo registry is persisted to Supabase when the remote snapshot is absent.
  if (required) {
    throw new Error("Supabase has no accessible active registry. Run cloud:init:demo for a fresh synthetic registry; local fallback and local data import are disabled in cloud-required mode.");
  }

  // Priority 3: S3
  if (process.env.VIGIL_DEMO_MODE !== "1" && s3Configured()) {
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
    if (requiresCloudRegistry() && !remoteRegistryLoaded) {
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
  if (requiresCloudRegistry() && !remoteRegistryLoaded) {
    throw new Error("Cloud-only mode could not initialize the Supabase registry from synthetic demo data.");
  }

  return seeded;
}

export async function saveRegistry(reg: Registry): Promise<void> {
  reg.version += 1;
  memory = reg;

  // Once a cloud registry has been loaded, NEVER report a successful write
  // while quietly falling back to local files. This prevents cloud evidence
  // objects from becoming detached from their confidential metadata.
  if (isSupabaseConfigured() && remoteRegistryLoaded) {
    const ok = await saveRegistryToSupabase(reg);
    if (!ok) {
      memory = null;
      remoteRegistryLoaded = false;
      throw new Error("Supabase registry persistence failed; document metadata was not safely committed to the cloud.");
    }
    // Keep the cloud mirror separate from historical local demo data.
    await saveToFile(reg, true);
    return;
  }
  if (requiresCloudRegistry()) {
    throw new Error("Cloud-required mode refuses a local-only registry write.");
  }
  const localWritten = await saveToFile(reg);
  if (process.env.VIGIL_DEMO_MODE !== "1" && s3Configured()) {
    const ok = await writeJson(REGISTRY_KEY, reg);
    if (!ok) throw new Error("Could not persist the registry to the linked S3 bucket.");
    return;
  }
  if (!localWritten) throw new Error("Local registry persistence failed.");
}

export function storageMode(): "supabase" | "google-cloud" | "s3" | "local" {
  if (process.env.VIGIL_DEMO_MODE === "1") return "local";
  if (isSupabaseConfigured() && remoteRegistryLoaded) {
    return "supabase";
  }
  if (isGoogleCloudStorageConfigured()) {
    return "google-cloud";
  }
  return s3Configured() ? "s3" : "local";
}
