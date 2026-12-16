/* ─────────────────────────────────────────────────────────────
 *  Vigil.OS — Supabase Client & Connection Engine
 *  Provides unified client access, environment detection,
 *  and real-time connection diagnostic checks.
 * ───────────────────────────────────────────────────────────── */

import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import fs from "node:fs";
import path from "node:path";

// ── Environment Auto-loader for Node / SSR Environments ──────
function loadEnv() {
  try {
    const envPath = path.resolve(process.cwd(), ".env");
    if (fs.existsSync(envPath)) {
      const content = fs.readFileSync(envPath, "utf-8");
      for (const line of content.split("\n")) {
        const trimmed = line.trim();
        if (!trimmed || trimmed.startsWith("#")) continue;
        const eqIdx = trimmed.indexOf("=");
        if (eqIdx > 0) {
          const key = trimmed.slice(0, eqIdx).trim();
          const val = trimmed.slice(eqIdx + 1).trim().replace(/^["']|["']$/g, "");
          if (!process.env[key]) {
            process.env[key] = val;
          }
        }
      }
    }
  } catch {
    // Ignore error
  }
}

loadEnv();

export interface SupabaseConfig {
  url: string;
  anonKey: string;
  serviceRoleKey?: string | undefined;
  bucket: string;
}

export function getSupabaseConfig(): SupabaseConfig | null {
  if (process.env.VIGIL_DEMO_MODE === "1") return null;
  loadEnv();
  const url = process.env["SUPABASE_URL"] || "";
  // Prefer current credentials. An old compatibility alias must NEVER
  // override a rotated server secret or silently select another project.
  const modernPublic = process.env["SUPABASE_PUBLISHABLE_KEY"]?.trim();
  const legacyPublic = process.env["SUPABASE_ANON_KEY"]?.trim();
  const modernSecret = process.env["SUPABASE_SECRET_KEY"]?.trim();
  const legacySecret = process.env["SUPABASE_SERVICE_ROLE_KEY"]?.trim();
  if (modernPublic && legacyPublic && modernPublic !== legacyPublic) {
    throw new Error("SUPABASE_PUBLISHABLE_KEY conflicts with SUPABASE_ANON_KEY. Remove the stale alias.");
  }
  if (modernSecret && legacySecret && modernSecret !== legacySecret) {
    throw new Error("SUPABASE_SECRET_KEY conflicts with SUPABASE_SERVICE_ROLE_KEY. Remove the stale alias.");
  }
  const anonKey = modernPublic || legacyPublic || "";
  const serviceRoleKey = modernSecret || legacySecret;
  const bucket = process.env["SUPABASE_STORAGE_BUCKET"] || "evidence-vault";

  if (!url || !anonKey || url.includes("your-project") || anonKey.includes("your-supabase")) {
    return null;
  }

  return {
    url,
    anonKey,
    serviceRoleKey: serviceRoleKey && !serviceRoleKey.includes("your-supabase") && !serviceRoleKey.startsWith("REPLACE_") ? serviceRoleKey : undefined,
    bucket,
  };
}

export function isSupabaseConfigured(): boolean {
  // Confidential registry data is accessible only through server-side secret credentials.
  return process.env.NODE_ENV !== "test" && Boolean(getSupabaseConfig()?.serviceRoleKey);
}

let cachedClient: SupabaseClient | null = null;
let cachedAdminClient: SupabaseClient | null = null;

/**
 * Returns a standard Supabase client for client-side or anon operations.
 */
export function getSupabaseClient(): SupabaseClient | null {
  const config = getSupabaseConfig();
  if (!config) return null;

  if (!cachedClient) {
    cachedClient = createClient(config.url, config.anonKey, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
      },
    });
  }
  return cachedClient;
}

/**
 * Returns a server-only Supabase administrative client.
 * NEVER fall back to a public key for privileged legal operations.
 */
export function getSupabaseAdminClient(): SupabaseClient | null {
  // Unit tests must never mutate a real registry even if .env is present.
  if (process.env.NODE_ENV === "test") return null;
  const config = getSupabaseConfig();
  if (!config) return null;

  if (config.serviceRoleKey) {
    if (!cachedAdminClient) {
      cachedAdminClient = createClient(config.url, config.serviceRoleKey, {
        auth: {
          persistSession: false,
          autoRefreshToken: false,
        },
      });
    }
    return cachedAdminClient;
  }

  // Do not silently fall back to public credentials for privileged operations.
  return null;
}

export interface SupabaseHealthCheckResult {
  configured: boolean;
  connected: boolean;
  // Infrastructure can be connected while no active cloud registry exists.
  // In that situation new document uploads are not yet cloud-ready.
  registryInitialized: boolean;
  latencyMs: number;
  url?: string;
  bucket?: string;
  database: {
    available: boolean;
    tablesFound: boolean;
    error?: string;
  };
  storage: {
    available: boolean;
    bucketFound: boolean;
    error?: string;
  };
  auth: {
    available: boolean;
    error?: string;
  };
  details: string;
}

/**
 * Executes a comprehensive live diagnostic check against Supabase services
 * (PostgreSQL Database, Storage Bucket, and Auth).
 */
export async function checkSupabaseConnection(): Promise<SupabaseHealthCheckResult> {
  const config = getSupabaseConfig();

  if (!config) {
    return {
      configured: false,
      connected: false,
      registryInitialized: false,
      latencyMs: 0,
      database: { available: false, tablesFound: false, error: "Credentials not provided in .env" },
      storage: { available: false, bucketFound: false, error: "Credentials not provided in .env" },
      auth: { available: false, error: "Credentials not provided in .env" },
      details: "SUPABASE_URL and SUPABASE_ANON_KEY are not configured in .env",
    };
  }

  const client = getSupabaseAdminClient();
  if (!client) {
    return {
      configured: false,
      connected: false,
      registryInitialized: false,
      latencyMs: 0,
      database: { available: false, tablesFound: false, error: "Server-only Supabase secret is missing" },
      storage: { available: false, bucketFound: false, error: "Server-only Supabase secret is missing" },
      auth: { available: false, error: "Server-only Supabase secret is missing" },
      details: "Set SUPABASE_SECRET_KEY in the private server environment.",
    };
  }

  const startTime = Date.now();
  const result: SupabaseHealthCheckResult = {
    configured: true,
    connected: false,
    registryInitialized: false,
    latencyMs: 0,
    url: config.url,
    bucket: config.bucket,
    database: { available: false, tablesFound: false },
    storage: { available: false, bucketFound: false },
    auth: { available: false },
    details: "",
  };

  try {
    // 1. Test Database
    const { data: activeSnapshot, error: dbError } = await client
      .from("vigil_registry_snapshot")
      .select("id, version, updated_at")
      .eq("id", "active")
      .maybeSingle();

    if (!dbError) {
      result.database.available = true;
      result.database.tablesFound = true;
      result.registryInitialized = Boolean(activeSnapshot);
    } else {
      // Table might not exist yet if schema hasn't been run, but DB itself is responding
      result.database.error = dbError.message;
      if (dbError.code === "PGRST204" || dbError.message.includes("does not exist")) {
        result.database.available = true;
        result.database.tablesFound = false;
      }
    }

    // 2. Test Storage Bucket
    const { data: buckets, error: storageError } = await client.storage.listBuckets();
    if (!storageError && buckets) {
      result.storage.available = true;
      result.storage.bucketFound = buckets.some((b) => b.name === config.bucket || b.id === config.bucket);
    } else if (storageError) {
      result.storage.error = storageError.message;
    }

    // 3. Test Auth Endpoint
    const { error: authError } = await client.auth.getSession();
    if (!authError) {
      result.auth.available = true;
    } else {
      result.auth.error = authError.message;
    }

    result.latencyMs = Date.now() - startTime;
    result.connected = result.database.tablesFound && result.storage.bucketFound;
    result.details = !result.connected
      ? "Incomplete Supabase integration: server DB and private bucket must both be accessible."
      : !result.registryInitialized
      ? "Supabase database and private bucket reachable, but no active registry exists. Run npm run cloud:init:demo for a new DEMO registry (never imports local evidence), then restart with VIGIL_REQUIRE_CLOUD=1."
      : `Cloud uploads ready: private Supabase database, active registry and evidence bucket verified (${result.latencyMs}ms).`;

    return result;
  } catch (err: any) {
    result.latencyMs = Date.now() - startTime;
    result.connected = false;
    result.details = `Connection attempt failed: ${err?.message || String(err)}`;
    return result;
  }
}
