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

/** Attempt to load from the local file system (Node.js environments). */
async function loadFromFile(): Promise<Registry | null> {
  try {
    const fs = await import("node:fs/promises");
    const path = await import("node:path");
    const dir = path.resolve(process.cwd(), ".data");
    const file = path.join(dir, "registry.json");
    const raw = await fs.readFile(file, "utf-8");
    const data = JSON.parse(raw) as Registry;
    if (data && Array.isArray(data.cases)) return data;
    throw new Error("Invalid registry file.");
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return null;
    throw error;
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
    const temporary = file + "." + crypto.randomUUID() + ".tmp";
    await fs.writeFile(temporary, JSON.stringify(reg), { mode: 0o600 });
    await fs.rename(temporary, file);
    return true;
  } catch {
    return false;
  }
}

let loading: Promise<Registry> | undefined;
export function loadRegistry(): Promise<Registry> {
  if (memory) return Promise.resolve(memory);
  loading ??= initializeRegistry().finally(() => { loading = undefined; });
  return loading;
}

async function initializeRegistry(): Promise<Registry> {
  // Priority 1: In-memory cache (fastest and guarantees local consistency)
  if (memory) return memory;

  // Priority 2: Supabase PostgreSQL (Cloud Database)
  if (isSupabaseConfigured()) {
    const remote = await loadRegistryFromSupabase();
    if (remote) {
      memory = remote;
      return remote;
    }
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
    // If Supabase is configured but was empty, seed Supabase from local file
    if (isSupabaseConfigured()) {
      if (!await saveRegistryToSupabase(local)) throw new Error("Registry synchronization failed.");
    }
    memory = local;
    return local;
  }

  // Priority 5: Seed fresh registry
  const seeded = await buildSeedRegistry();
  if (!await saveToFile(seeded)) throw new Error("Could not initialize registry file.");

  if (isSupabaseConfigured()) {
    if (!await saveRegistryToSupabase(seeded)) throw new Error("Registry initialization failed.");
  }

  memory = seeded;
  return seeded;
}

let writing = Promise.resolve();

export function saveRegistry(reg: Registry): Promise<void> {
  reg.version += 1;
  const snapshot = structuredClone(reg);
  const pending = writing.then(async () => {
    if (isSupabaseConfigured()) {
      if (!await saveRegistryToSupabase(snapshot)) throw new Error("Registry synchronization failed.");
    } else if (s3Configured() && !await writeJson(REGISTRY_KEY, snapshot)) {
      throw new Error("Registry upload failed.");
    }
    if (!await saveToFile(snapshot)) throw new Error("Registry file could not be saved.");
  });
  writing = pending.catch(() => {});
  return pending;
}

export function storageMode(): "supabase" | "google-cloud" | "s3" | "local" {
  if (isSupabaseConfigured()) {
    return "supabase";
  }
  if (isGoogleCloudStorageConfigured()) {
    return "google-cloud";
  }
  return s3Configured() ? "s3" : "local";
}
