import { createHash } from "node:crypto";
import { mkdirSync } from "node:fs";
import { resolve } from "node:path";
import { DatabaseSync } from "node:sqlite";
import type { Role } from "./dms-types";

let connection: DatabaseSync | undefined;
function db() {
  if (connection) return connection;
  const dir = resolve(".data");
  mkdirSync(dir, { recursive: true, mode: 0o700 });
  const database = new DatabaseSync(resolve(dir, "sessions.sqlite"));
  database.exec(`
    CREATE TABLE IF NOT EXISTS sessions (
      digest TEXT PRIMARY KEY, userId TEXT NOT NULL, role TEXT NOT NULL, expiresAt INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS sessions_user ON sessions(userId);
    CREATE INDEX IF NOT EXISTS sessions_expiry ON sessions(expiresAt);
  `);
  connection = database;
  return database;
}

const digest = (token: string) => createHash("sha256").update(token).digest("hex");
export function storeSession(token: string, userId: string, role: Role, expiry: number) {
  db().prepare("DELETE FROM sessions WHERE expiresAt <= ?").run(Date.now());
  db().prepare("INSERT INTO sessions VALUES (?, ?, ?, ?)").run(digest(token), userId, role, expiry);
}
export function readSession(token: string) {
  if (!/^[a-f0-9]{64}$/.test(token)) return null;
  const row = db().prepare("SELECT userId, role FROM sessions WHERE digest = ? AND expiresAt > ?")
    .get(digest(token), Date.now());
  return row ? { sessionId: token, userId: String(row["userId"]), role: row["role"] as Role } : null;
}
export function removeSession(token: string) {
  db().prepare("DELETE FROM sessions WHERE digest = ?").run(digest(token));
}
export function revokeUserSessions(userId: string) {
  db().prepare("DELETE FROM sessions WHERE userId = ?").run(userId);
}
